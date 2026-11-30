import { createHmac } from 'node:crypto';
import {
  MINES_CELLS,
  type CatalogInfo,
  type InventoryEntry,
  type MinesMove,
  type OpenResult,
  type UpgradeResult,
} from '@stellz/shared';
import { desc, eq } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { baselinePrices } from '../src/catalog';
import { loadConfig } from '../src/config';
import { createCryptoPay } from '../src/cryptopay';
import { createDb, type Db } from '../src/db';
import { hashSeed, pick, roll } from '../src/fairness';
import { createMarket, type Market } from '../src/market';
import { minePositions } from '../src/mines';
import { inventory, minesGames, promoCodes, users } from '../src/schema';
import { ensureUser } from '../src/users';

const cryptoToken = '1:crypto-test';
const cryptoPay = createCryptoPay(cryptoToken, { testnet: true, starsPerUsd: 65 });
const crypto = { ...cryptoPay, createInvoice: async (id: number) => ({ id: `inv-${id}`, url: 'https://t.me/send' }) };

let db: Db;
let market: Market;
let app: Awaited<ReturnType<typeof buildApp>>;

beforeAll(async () => {
  ({ db } = await createDb());
  market = createMarket({ db, log: { info() {}, warn() {}, error() {} } });
  await market.load();
  app = await buildApp({ db, config: loadConfig({}), market, crypto });
  await db.insert(promoCodes).values({ code: 'HELLO', amount: 40, maxUses: 1 });
});

async function call<T = any>(method: 'GET' | 'POST', url: string, userId?: number, body?: object) {
  const res = await app.inject({
    method,
    url,
    headers: userId ? { 'x-dev-user': String(userId) } : {},
    payload: body,
  });
  return { status: res.statusCode, body: res.json() as T };
}

describe('cases', () => {
  it('requires a user', async () => {
    expect((await call('GET', '/api/me')).status).toBe(401);
  });

  it('charges for a case, stores the drop and lets it be sold once', async () => {
    const broke = await call('POST', '/api/cases/stardust/open', 1);
    expect(broke).toEqual({ status: 402, body: { error: 'insufficient_funds' } });
    // A rejected opening must not consume a nonce.
    expect((await call('GET', '/api/fairness', 1)).body.nonce).toBe(0);

    await call('POST', '/api/topup/dev', 1, { amount: 100 });
    const opened = await call<OpenResult>('POST', '/api/cases/stardust/open', 1);
    expect(opened.status).toBe(200);
    expect(opened.body.balance).toBe(75);

    const owned = await call('GET', '/api/inventory', 1);
    expect(owned.body).toHaveLength(1);
    expect(owned.body[0].id).toBe(opened.body.inventoryId);

    const sold = await call('POST', `/api/inventory/${opened.body.inventoryId}/sell`, 1);
    expect(sold.body.balance).toBe(75 + opened.body.item.value);
    expect((await call('POST', `/api/inventory/${opened.body.inventoryId}/sell`, 1)).status).toBe(404);
    expect((await call('GET', '/api/me', 1)).body.balance).toBe(75 + opened.body.item.value);
  });

  it('gives the free case once per day', async () => {
    expect((await call('POST', '/api/cases/daily/open', 2)).status).toBe(200);
    expect(await call('POST', '/api/cases/daily/open', 2)).toEqual({
      status: 429,
      body: { error: 'free_case_cooldown' },
    });
    expect((await call('GET', '/api/me', 2)).body.freeCaseAt).toEqual(expect.any(String));
  });

  it('produces rolls a player can verify after rotating the seed', async () => {
    const { body: opened } = await call<OpenResult>('POST', '/api/cases/daily/open', 3);
    const { body: rotated } = await call('POST', '/api/fairness/rotate', 3, { clientSeed: 'my seed' });
    const { serverSeed, clientSeed } = rotated.revealed;

    expect(hashSeed(serverSeed)).toBe(opened.proof.serverSeedHash);
    const r = roll(serverSeed, clientSeed, opened.proof.nonce);
    expect(r).toBe(opened.proof.roll);
    expect(pick(market.catalog().caseById.get('daily')!.drops, r).item.id).toBe(opened.item.id);
    expect(rotated.current).toMatchObject({ clientSeed: 'my seed', nonce: 0 });
    expect(rotated.current.serverSeedHash).not.toBe(opened.proof.serverSeedHash);
  });
});

describe('market prices', () => {
  it('reprices cases when the market moves and refuses openings made against the old odds', async () => {
    const { body: before } = await call<CatalogInfo>('GET', '/api/cases', 20);
    const pepe = (catalog: CatalogInfo) =>
      catalog.cases.find((c) => c.id === 'supernova')!.drops.find((d) => d.item.id === 'plush-pepe')!;

    const floor = baselinePrices.floors.plushpepe * 2;
    await market.apply({ ton: [], primary: { plushpepe: floor }, secondary: { plushpepe: floor } });

    const { body: after } = await call<CatalogInfo>('GET', '/api/cases', 20);
    expect(after.version).not.toBe(before.version);
    expect(pepe(after).item.value).toBe(pepe(before).item.value * 2);
    expect(pepe(after).chance).toBeLessThan(pepe(before).chance);

    expect(await call('POST', '/api/cases/daily/open', 20, { version: before.version })).toEqual({
      status: 409,
      body: { error: 'prices_changed' },
    });
    const opened = await call<OpenResult>('POST', '/api/cases/daily/open', 20, { version: after.version });
    expect(opened.status).toBe(200);
    expect(opened.body.oddsVersion).toBe(after.version);
  });

  it('keeps the odds of every version so a past roll can still be checked', async () => {
    const { body: opened } = await call<OpenResult>('POST', '/api/cases/daily/open', 21);
    await market.apply({ ton: [], primary: { lolpop: 4 }, secondary: { lolpop: 4.2 } });
    expect(market.catalog().version).not.toBe(opened.oddsVersion);

    const { status, body: odds } = await call('GET', `/api/odds/${opened.oddsVersion}`, 21);
    expect(status).toBe(200);
    const daily = odds.cases.find((c: { id: string }) => c.id === 'daily');
    expect(pick<{ itemId: string; weight: number }>(daily.drops, opened.proof.roll).itemId).toBe(opened.item.id);
    expect((await call('GET', '/api/odds/unknown', 21)).status).toBe(404);
  });

  it('carries the last prices over a restart', async () => {
    const restarted = createMarket({ db, log: { info() {}, warn() {}, error() {} } });
    await restarted.load();
    expect(restarted.catalog().version).toBe(market.catalog().version);
  });
});

describe('upgrade', () => {
  /** Gives the player one item worth `value` and seeds whose next roll falls below or above `at`. */
  async function prepare(userId: number, value: number, want: 'below' | 'above', at: number) {
    await call('GET', '/api/me', userId);
    let clientSeed = '';
    for (let i = 0; ; i++) {
      clientSeed = `seed-${i}`;
      const r = roll('server', clientSeed, 0);
      if (want === 'below' ? r < at : r >= at) break;
    }
    await db.update(users).set({ serverSeed: 'server', clientSeed, nonce: 0 }).where(eq(users.id, userId));
    const [row] = await db.insert(inventory).values({ userId, itemId: 'trophy', value }).returning({ id: inventory.id });
    return row.id;
  }
  const upgrade = (userId: number, inventoryIds: number[], targetId: string, version?: string) =>
    call<UpgradeResult>('POST', '/api/upgrade', userId, { inventoryIds, targetId, version });
  const owned = async (userId: number) => (await call<InventoryEntry[]>('GET', '/api/inventory', userId)).body;

  // A 50-star stake on the 100-star Gem has a 45% chance.
  it('wins when the roll lands under the chance and hands over the target', async () => {
    const id = await prepare(30, 50, 'below', 0.45);
    const { status, body } = await upgrade(30, [id], 'gem');
    expect(status).toBe(200);
    expect(body).toMatchObject({ won: true, stake: 50, target: { id: 'gem', value: 100 } });
    expect(body.chance).toBeCloseTo(0.45);
    expect(body.proof.roll).toBe(roll('server', body.proof.clientSeed, 0));
    expect(body.proof.roll).toBeLessThan(body.chance);
    expect(await owned(30)).toMatchObject([{ id: body.inventoryId, item: { id: 'gem', value: 100 } }]);
  });

  it('takes the staked items when the roll lands above the chance', async () => {
    const id = await prepare(31, 50, 'above', 0.45);
    const { body } = await upgrade(31, [id], 'gem');
    expect(body).toMatchObject({ won: false, inventoryId: null });
    expect(body.proof.roll).toBeGreaterThanOrEqual(body.chance);
    expect(await owned(31)).toEqual([]);
    expect(await upgrade(31, [id], 'gem')).toEqual({ status: 404, body: { error: 'item_not_found' } });
  });

  it('adds up several items and uses a fresh roll each time', async () => {
    const first = await prepare(32, 20, 'below', 0.45);
    const [second] = await db.insert(inventory).values({ userId: 32, itemId: 'gem', value: 30 }).returning({ id: inventory.id });
    const { body } = await upgrade(32, [first, second.id], 'gem');
    expect(body).toMatchObject({ won: true, stake: 50 });
    expect((await call('GET', '/api/fairness', 32)).body.nonce).toBe(1);
  });

  it('refuses an upgrade without costing the player anything', async () => {
    const id = await prepare(33, 100, 'below', 1);
    const refused = { status: 400, body: { error: 'upgrade_invalid' } };
    // Not worth more than the stake, far too unlikely, not a prize.
    expect(await upgrade(33, [id], 'gem')).toEqual(refused);
    expect(await upgrade(33, [id], 'unknown')).toEqual(refused);
    const cheap = await prepare(33, 3, 'below', 1);
    expect(await upgrade(33, [cheap], 'plush-pepe')).toEqual(refused);

    expect(await upgrade(33, [id, id], 'eternal-rose')).toEqual({ status: 400, body: { error: 'bad_request' } });
    expect(await upgrade(33, [id], 'eternal-rose', 'stale')).toEqual({ status: 409, body: { error: 'prices_changed' } });
    // Somebody else's item.
    await call('GET', '/api/me', 34);
    expect(await upgrade(34, [id], 'eternal-rose')).toEqual({ status: 404, body: { error: 'item_not_found' } });

    expect((await owned(33)).map((entry) => entry.id).sort()).toEqual([id, cheap].sort());
    expect((await call('GET', '/api/fairness', 33)).body.nonce).toBe(0);
  });
});

describe('mines', () => {
  const fund = (userId: number) => call('POST', '/api/topup/dev', userId, { amount: 1000 });
  const start = (userId: number, bet: number, mines: number) =>
    call<MinesMove>('POST', '/api/mines/start', userId, { bet, mines });
  const open = (userId: number, cell: number) => call<MinesMove>('POST', '/api/mines/open', userId, { cell });
  const cashOut = (userId: number) => call<MinesMove>('POST', '/api/mines/cashout', userId, {});
  const current = async (userId: number) => (await call('GET', '/api/mines', userId)).body.game;
  /** Where the server put the mines; a player is never told this while the game runs. */
  async function layout(userId: number) {
    const [row] = await db.select().from(minesGames).where(eq(minesGames.userId, userId)).orderBy(desc(minesGames.id)).limit(1);
    const safe = Array.from({ length: MINES_CELLS }, (_, cell) => cell).filter((cell) => !row.minesAt.includes(cell));
    return { mines: row.minesAt, safe };
  }

  it('takes the bet, hides the mines and pays the multiplier on cash-out', async () => {
    await fund(40);
    const started = await start(40, 100, 5);
    expect(started).toMatchObject({
      status: 200,
      body: { balance: 900, game: { status: 'active', minesAt: null, revealed: [], payout: 0 } },
    });
    expect(await start(40, 100, 5)).toEqual({ status: 409, body: { error: 'game_in_progress' } });
    expect(await cashOut(40)).toEqual({ status: 400, body: { error: 'nothing_to_cash_out' } });

    const { safe, mines } = await layout(40);
    await open(40, safe[0]);
    const { body: second } = await open(40, safe[1]);
    // Two safe cells with 5 mines: 25/20 × 24/19 × 0.9 = ×1.42.
    expect(second).toMatchObject({ balance: 900, game: { status: 'active', revealed: [safe[0], safe[1]], minesAt: null, payout: 142 } });
    expect((await open(40, safe[1])).status).toBe(400);
    expect(await current(40)).toEqual(second.game);

    const { body: paid } = await cashOut(40);
    expect(paid).toMatchObject({ balance: 1042, game: { status: 'won', payout: 142, minesAt: mines, hit: null } });
    expect(await cashOut(40)).toEqual({ status: 409, body: { error: 'no_active_game' } });
    expect(await current(40)).toBeNull();
    expect((await call('GET', '/api/me', 40)).body.balance).toBe(1042);
  });

  it('loses the bet on a mine and shows where they all were', async () => {
    await fund(41);
    await start(41, 50, 3);
    const { safe, mines } = await layout(41);
    await open(41, safe[0]);
    const { body } = await open(41, mines[1]);
    expect(body).toMatchObject({ balance: 950, game: { status: 'lost', payout: 0, hit: mines[1], minesAt: mines } });
    expect(await open(41, safe[1])).toEqual({ status: 409, body: { error: 'no_active_game' } });
    expect((await call('GET', '/api/me', 41)).body.balance).toBe(950);
  });

  it('pays out by itself when the last safe cell is opened', async () => {
    await fund(42);
    await start(42, 10, 24);
    const { safe } = await layout(42);
    // One safe cell among 24 mines pays 25 × 0.9 = ×22.5.
    expect((await open(42, safe[0])).body).toMatchObject({ balance: 990 + 225, game: { status: 'won', payout: 225 } });
    expect(await current(42)).toBeNull();
  });

  it('keeps the seed secret while a game runs and proves the layout afterwards', async () => {
    await fund(43);
    const { body: started } = await start(43, 20, 10);
    expect(await call('POST', '/api/fairness/rotate', 43, {})).toEqual({ status: 409, body: { error: 'game_in_progress' } });
    const { safe, mines } = await layout(43);
    await open(43, safe[0]);
    await cashOut(43);

    const { status, body: rotated } = await call('POST', '/api/fairness/rotate', 43, {});
    expect(status).toBe(200);
    const { serverSeed, clientSeed } = rotated.revealed;
    expect(hashSeed(serverSeed)).toBe(started.game.proof.serverSeedHash);
    expect(minePositions(serverSeed, clientSeed, started.game.proof.nonce, 10)).toEqual(mines);
  });

  it('rejects bets and fields outside the limits, and bets the player cannot cover', async () => {
    await fund(44);
    for (const [bet, mines] of [[4, 3], [1001, 3], [10, 2], [10, 25], [10.5, 3]]) {
      expect((await start(44, bet, mines)).status, `bet ${bet}, ${mines} mines`).toBe(400);
    }
    expect((await start(44, 1000, 3)).body.balance).toBe(0);
    expect((await open(44, 25)).status).toBe(400);

    expect(await start(45, 10, 3)).toEqual({ status: 402, body: { error: 'insufficient_funds' } });
    expect(await current(45)).toBeNull();
  });
});

describe('promo codes', () => {
  it('redeems once per user and respects the use limit', async () => {
    expect((await call('POST', '/api/promo', 4, { code: 'hello' })).body).toEqual({ amount: 40, balance: 40 });
    expect((await call('POST', '/api/promo', 4, { code: 'HELLO' })).status).toBe(404);
    expect((await call('POST', '/api/promo', 5, { code: 'HELLO' })).body).toEqual({ error: 'promo_invalid' });
    expect((await call('POST', '/api/promo', 5, { code: 'NOPE' })).status).toBe(404);

    await db.insert(promoCodes).values({ code: 'MANY', amount: 10, maxUses: 5 });
    expect((await call('POST', '/api/promo', 5, { code: 'MANY' })).body.balance).toBe(10);
    expect(await call('POST', '/api/promo', 5, { code: 'MANY' })).toEqual({
      status: 409,
      body: { error: 'promo_already_used' },
    });
    expect((await call('POST', '/api/promo', 4, { code: 'MANY' })).body.balance).toBe(50);
  });
});

describe('crypto top-up', () => {
  const webhook = (body: object, signature?: string) => {
    const payload = JSON.stringify(body);
    return app.inject({
      method: 'POST',
      url: '/api/webhooks/cryptopay',
      headers: {
        'content-type': 'application/json',
        'crypto-pay-api-signature':
          signature ?? createHmac('sha256', hashBytes(cryptoToken)).update(payload).digest('hex'),
      },
      payload,
    });
  };
  const hashBytes = (token: string) => Buffer.from(hashSeed(token), 'hex');

  it('credits a paid invoice once and pays the referrer 5%', async () => {
    await ensureUser(db, { id: 501, first_name: 'Referrer' });
    await ensureUser(db, { id: 502, first_name: 'Friend' }, 'ref_501');
    expect((await call('POST', '/api/topup/crypto', 502, { amount: 1000 })).body.url).toBe('https://t.me/send');

    const paid = {
      update_type: 'invoice_paid',
      payload: { invoice_id: 'inv-1', status: 'paid', payload: 'topup:1' },
    };
    expect((await webhook(paid, 'deadbeef')).statusCode).toBe(401);
    expect((await call('GET', '/api/me', 502)).body.balance).toBe(0);

    expect((await webhook(paid)).statusCode).toBe(200);
    expect((await webhook(paid)).statusCode).toBe(200);
    expect((await call('GET', '/api/me', 502)).body.balance).toBe(1000);
    expect((await call('GET', '/api/me', 501)).body).toMatchObject({ balance: 50, referrals: 1 });
  });
});

describe('production mode', () => {
  it('accepts only signed Telegram init data', async () => {
    const token = '99:prod';
    const prod = await buildApp({ db, market, config: loadConfig({ BOT_TOKEN: token, NODE_ENV: 'production' }) });
    const fields: Record<string, string> = {
      auth_date: String(Math.floor(Date.now() / 1000)),
      user: JSON.stringify({ id: 900, first_name: 'Real', username: 'real_user' }),
    };
    const checkString = Object.keys(fields)
      .sort()
      .map((k) => `${k}=${fields[k]}`)
      .join('\n');
    const secret = createHmac('sha256', 'WebAppData').update(token).digest();
    const hash = createHmac('sha256', secret).update(checkString).digest('hex');
    const initData = new URLSearchParams({ ...fields, hash }).toString();

    const me = (headers: Record<string, string>) => prod.inject({ method: 'GET', url: '/api/me', headers });
    expect((await me({ 'x-dev-user': '1' })).statusCode).toBe(401);
    expect((await me({ authorization: `tma ${initData.replace('Real', 'Fake')}` })).statusCode).toBe(401);
    const ok = await me({ authorization: `tma ${initData}` });
    expect(ok.json()).toMatchObject({ id: 900, name: 'Real', username: 'real_user', devMode: false });
    expect((await prod.inject({ method: 'POST', url: '/api/topup/dev', headers: { authorization: `tma ${initData}` }, payload: { amount: 100 } })).statusCode).toBe(404);
  });
});
