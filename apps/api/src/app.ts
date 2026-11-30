import fs from 'node:fs';
import path from 'node:path';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import {
  MINES_CELLS,
  MINES_MAX,
  MINES_MAX_BET,
  MINES_MIN,
  MINES_MIN_BET,
  TOPUP_MAX,
  TOPUP_MIN,
  UPGRADE_MAX_ITEMS,
  type CatalogInfo,
  type Fairness,
  type FeedEntry,
  type HistoryEntry,
  type InventoryEntry,
  type Me,
  type RevealedSeed,
  type TxType,
} from '@stellz/shared';
import { and, count, desc, eq, lt, sql } from 'drizzle-orm';
import Fastify, { type FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { StarsGateway } from './bot';
import type { Config } from './config';
import type { CryptoGateway } from './cryptopay';
import type { Db } from './db';
import { AppError } from './errors';
import { hashSeed, newSeed } from './fairness';
import { freeCaseAt, openCase } from './game';
import type { Market } from './market';
import { cashOut, currentMines, openCell, startMines } from './mines';
import { catalogVersions, inventory, minesGames, openings, payments, promoCodes, promoRedemptions, seedHistory, transactions, users } from './schema';
import { parseInitData } from './telegram';
import { upgradeItems } from './upgrade';
import { ensureUser, type UserRow } from './users';
import { applyTx, creditPayment } from './wallet';

declare module 'fastify' {
  interface FastifyRequest {
    user: UserRow;
    rawBody?: string;
  }
}

export interface Deps {
  db: Db;
  config: Config;
  market: Market;
  stars?: StarsGateway;
  crypto?: CryptoGateway;
  /** Built mini-app to serve next to the API, if present. */
  webDist?: string;
}

const topupBody = z.object({ amount: z.number().int().min(TOPUP_MIN).max(TOPUP_MAX) });
const promoBody = z.object({ code: z.string().trim().min(1).max(32) });
const rotateBody = z.object({ clientSeed: z.string().trim().min(1).max(64).optional() });
const openBody = z.object({ version: z.string().max(32).optional() });
const upgradeBody = z.object({
  inventoryIds: z
    .array(z.number().int().positive())
    .min(1)
    .max(UPGRADE_MAX_ITEMS)
    .refine((ids) => new Set(ids).size === ids.length),
  targetId: z.string().min(1).max(64),
  version: z.string().max(32).optional(),
});
const minesStartBody = z.object({
  bet: z.number().int().min(MINES_MIN_BET).max(MINES_MAX_BET),
  mines: z.number().int().min(MINES_MIN).max(MINES_MAX),
});
const minesCellBody = z.object({ cell: z.number().int().min(0).max(MINES_CELLS - 1) });
const idParam = z.object({ id: z.coerce.number().int().positive() });

export async function buildApp({ db, config, market, stars, crypto, webDist }: Deps) {
  const app = Fastify({ logger: process.env.NODE_ENV !== 'test', trustProxy: true });

  // The Crypto Pay webhook signature covers the exact bytes received, so keep them.
  app.addContentTypeParser('application/json', { parseAs: 'string' }, (req, body, done) => {
    req.rawBody = body as string;
    try {
      done(null, body ? JSON.parse(body as string) : {});
    } catch {
      done(new AppError(400, 'bad_request'));
    }
  });

  app.setErrorHandler((err, req, reply) => {
    if (err instanceof AppError) return reply.code(err.status).send({ error: err.code });
    if (err instanceof z.ZodError) return reply.code(400).send({ error: 'bad_request' });
    const status = (err as { statusCode?: number }).statusCode;
    if (status === 429) return reply.code(429).send({ error: 'rate_limited' });
    if (status && status < 500) return reply.code(status).send({ error: 'bad_request' });
    req.log.error(err);
    return reply.code(500).send({ error: 'internal' });
  });

  await app.register(rateLimit, { max: 300, timeWindow: '1 minute' });

  async function authenticate(req: FastifyRequest): Promise<UserRow> {
    const auth = req.headers.authorization;
    if (config.botToken && auth?.startsWith('tma ')) {
      const parsed = parseInitData(auth.slice(4), config.botToken);
      if (parsed) return ensureUser(db, parsed.user, parsed.startParam);
    }
    const devId = Number(req.headers['x-dev-user']);
    if (config.devMode && Number.isSafeInteger(devId) && devId > 0) {
      return ensureUser(db, { id: devId, first_name: 'Demo Pilot' });
    }
    throw new AppError(401, 'unauthorized');
  }

  async function toMe(user: UserRow): Promise<Me> {
    const [referrals] = await db.select({ n: count() }).from(users).where(eq(users.referrerId, user.id));
    return {
      id: user.id,
      name: user.name,
      username: user.username,
      photoUrl: user.photoUrl,
      balance: user.balance,
      freeCaseAt: freeCaseAt(user),
      referrals: referrals.n,
      botUsername: config.botUsername,
      devMode: config.devMode,
      payments: { stars: Boolean(stars), crypto: Boolean(crypto), starsPerUsd: config.starsPerUsd },
    };
  }

  const fairnessOf = (user: UserRow): Fairness => ({
    serverSeedHash: hashSeed(user.serverSeed),
    clientSeed: user.clientSeed,
    nonce: user.nonce,
  });

  await app.register(
    async (api) => {
      api.addHook('preHandler', async (req) => {
        req.user = await authenticate(req);
      });

      api.get('/me', (req) => toMe(req.user));
      api.get('/cases', (): CatalogInfo => {
        const catalog = market.catalog();
        return {
          version: catalog.version,
          pricesAt: market.pricesAt().toISOString(),
          cases: catalog.publicCases,
          items: [...catalog.items].sort((a, b) => a.value - b.value),
        };
      });

      api.post('/cases/:id/open', (req) => {
        const { version } = openBody.parse(req.body ?? {});
        const catalog = market.catalog();
        // The player agreed to the odds on screen; if they changed since, show the new ones first.
        if (version && version !== catalog.version) throw new AppError(409, 'prices_changed');
        return openCase(db, catalog, req.user.id, (req.params as { id: string }).id);
      });

      /** The odds a past opening was drawn from, for anyone re-checking a roll. */
      api.get('/odds/:version', async (req) => {
        const { version } = req.params as { version: string };
        const [row] = await db.select().from(catalogVersions).where(eq(catalogVersions.version, version)).limit(1);
        if (!row) throw new AppError(404, 'not_found');
        return { version: row.version, createdAt: row.createdAt.toISOString(), cases: row.cases };
      });

      api.get('/inventory', async (req): Promise<InventoryEntry[]> => {
        const rows = await db
          .select()
          .from(inventory)
          .where(and(eq(inventory.userId, req.user.id), eq(inventory.status, 'owned')))
          .orderBy(desc(inventory.id))
          .limit(200);
        return rows.flatMap((row) => {
          const item = market.catalog().itemById.get(row.itemId);
          return item ? [{ id: row.id, item: { ...item, value: row.value }, createdAt: row.createdAt.toISOString() }] : [];
        });
      });

      api.post('/inventory/:id/sell', async (req) => {
        const { id } = idParam.parse(req.params);
        return db.transaction(async (tx) => {
          const [sold] = await tx
            .update(inventory)
            .set({ status: 'sold' })
            .where(and(eq(inventory.id, id), eq(inventory.userId, req.user.id), eq(inventory.status, 'owned')))
            .returning({ value: inventory.value });
          if (!sold) throw new AppError(404, 'item_not_found');
          return { balance: await applyTx(tx, req.user.id, sold.value, 'item_sell') };
        });
      });

      api.post('/inventory/sell-all', async (req) =>
        db.transaction(async (tx) => {
          const sold = await tx
            .update(inventory)
            .set({ status: 'sold' })
            .where(and(eq(inventory.userId, req.user.id), eq(inventory.status, 'owned')))
            .returning({ value: inventory.value });
          const total = sold.reduce((sum, row) => sum + row.value, 0);
          if (!total) return { balance: req.user.balance, sold: 0 };
          return { balance: await applyTx(tx, req.user.id, total, 'item_sell'), sold: sold.length };
        }),
      );

      api.post('/upgrade', (req) => {
        const { inventoryIds, targetId, version } = upgradeBody.parse(req.body);
        const catalog = market.catalog();
        // The chance on screen was computed from these prices; if they changed, show the new ones first.
        if (version && version !== catalog.version) throw new AppError(409, 'prices_changed');
        return upgradeItems(db, catalog, req.user.id, inventoryIds, targetId);
      });

      api.get('/mines', async (req) => ({ game: await currentMines(db, req.user.id) }));
      api.post('/mines/start', (req) => {
        const { bet, mines } = minesStartBody.parse(req.body);
        return startMines(db, req.user.id, bet, mines);
      });
      api.post('/mines/open', (req) => openCell(db, req.user.id, minesCellBody.parse(req.body).cell));
      api.post('/mines/cashout', (req) => cashOut(db, req.user.id));

      api.get('/feed', async (): Promise<FeedEntry[]> => {
        const rows = await db
          .select({
            id: openings.id,
            user: users.name,
            photoUrl: users.photoUrl,
            caseId: openings.caseId,
            itemId: openings.itemId,
            value: openings.value,
          })
          .from(openings)
          .innerJoin(users, eq(users.id, openings.userId))
          .orderBy(desc(openings.id))
          .limit(24);
        return rows.flatMap(({ itemId, value, ...row }) => {
          const item = market.catalog().itemById.get(itemId);
          // Show what the drop was worth when it was won, not what the gift costs now.
          return item ? [{ ...row, item: { ...item, value } }] : [];
        });
      });

      api.get('/history', async (req): Promise<HistoryEntry[]> => {
        const rows = await db
          .select()
          .from(transactions)
          .where(eq(transactions.userId, req.user.id))
          .orderBy(desc(transactions.id))
          .limit(30);
        return rows.map((row) => ({
          id: row.id,
          type: row.type as TxType,
          amount: row.amount,
          createdAt: row.createdAt.toISOString(),
        }));
      });

      api.get('/fairness', (req) => fairnessOf(req.user));

      // Rotating reveals the old server seed, which is what lets a player check every roll made with it.
      api.post('/fairness/rotate', async (req): Promise<{ revealed: RevealedSeed; current: Fairness }> => {
        const { clientSeed } = rotateBody.parse(req.body ?? {});
        return db.transaction(async (tx) => {
          const [user] = await tx.select().from(users).where(eq(users.id, req.user.id)).for('update');
          // The mines of a running game come from this seed, so revealing it now would give them away.
          const [playing] = await tx
            .select({ id: minesGames.id })
            .from(minesGames)
            .where(and(eq(minesGames.userId, user.id), eq(minesGames.status, 'active')))
            .limit(1);
          if (playing) throw new AppError(409, 'game_in_progress');
          const revealed = { serverSeed: user.serverSeed, ...fairnessOf(user) };
          await tx.insert(seedHistory).values({ userId: user.id, ...revealed });
          const [next] = await tx
            .update(users)
            .set({ serverSeed: newSeed(), clientSeed: clientSeed ?? user.clientSeed, nonce: 0 })
            .where(eq(users.id, user.id))
            .returning();
          return { revealed, current: fairnessOf(next) };
        });
      });

      api.post('/topup/stars', async (req) => {
        if (!stars) throw new AppError(503, 'payments_unavailable');
        const { amount } = topupBody.parse(req.body);
        const [payment] = await db
          .insert(payments)
          .values({ userId: req.user.id, provider: 'stars', amount })
          .returning({ id: payments.id });
        return { url: await stars.createLink(payment.id, amount) };
      });

      api.post('/topup/crypto', async (req) => {
        if (!crypto) throw new AppError(503, 'payments_unavailable');
        const { amount } = topupBody.parse(req.body);
        const [payment] = await db
          .insert(payments)
          .values({ userId: req.user.id, provider: 'crypto', amount })
          .returning({ id: payments.id });
        const invoice = await crypto.createInvoice(payment.id, amount);
        await db.update(payments).set({ externalId: invoice.id }).where(eq(payments.id, payment.id));
        return { url: invoice.url };
      });

      api.post('/topup/dev', async (req) => {
        if (!config.devMode) throw new AppError(404, 'not_found');
        const { amount } = topupBody.parse(req.body);
        return { balance: await db.transaction((tx) => applyTx(tx, req.user.id, amount, 'topup_dev')) };
      });

      api.post('/promo', async (req) => {
        const code = promoBody.parse(req.body).code.toUpperCase();
        return db.transaction(async (tx) => {
          const [promo] = await tx
            .update(promoCodes)
            .set({ uses: sql`${promoCodes.uses} + 1` })
            .where(and(eq(promoCodes.code, code), lt(promoCodes.uses, promoCodes.maxUses)))
            .returning({ amount: promoCodes.amount });
          if (!promo) throw new AppError(404, 'promo_invalid');
          const redeemed = await tx
            .insert(promoRedemptions)
            .values({ code, userId: req.user.id })
            .onConflictDoNothing()
            .returning({ code: promoRedemptions.code });
          // Throwing rolls the use counter back as well.
          if (!redeemed.length) throw new AppError(409, 'promo_already_used');
          return { amount: promo.amount, balance: await applyTx(tx, req.user.id, promo.amount, 'promo') };
        });
      });
    },
    { prefix: '/api' },
  );

  app.post('/api/webhooks/cryptopay', async (req, reply) => {
    const signature = req.headers['crypto-pay-api-signature'];
    if (!crypto || typeof signature !== 'string' || !req.rawBody || !crypto.verify(req.rawBody, signature)) {
      return reply.code(401).send({ error: 'unauthorized' });
    }
    const update = req.body as {
      update_type?: string;
      payload?: { invoice_id?: number; status?: string; payload?: string };
    };
    const match = /^topup:(\d+)$/.exec(update.payload?.payload ?? '');
    if (update.update_type === 'invoice_paid' && update.payload?.status === 'paid' && match) {
      await creditPayment(db, Number(match[1]), 'crypto', { invoiceId: String(update.payload.invoice_id) });
    }
    return { ok: true };
  });

  const hasWeb = Boolean(webDist && fs.existsSync(path.join(webDist, 'index.html')));
  if (hasWeb) await app.register(fastifyStatic, { root: webDist! });
  app.setNotFoundHandler((req, reply) =>
    hasWeb && req.method === 'GET' && !req.url.startsWith('/api/')
      ? reply.sendFile('index.html')
      : reply.code(404).send({ error: 'not_found' }),
  );

  return app;
}
