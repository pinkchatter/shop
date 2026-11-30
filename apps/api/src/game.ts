import { FREE_CASE_COOLDOWN_MS, type OpenResult } from '@stellz/shared';
import { eq } from 'drizzle-orm';
import type { Catalog } from './catalog';
import type { Db } from './db';
import { AppError } from './errors';
import { hashSeed, pick, roll } from './fairness';
import { inventory, openings, users } from './schema';
import type { UserRow } from './users';
import { applyTx } from './wallet';

export function freeCaseAt(user: Pick<UserRow, 'lastFreeAt'>, now = Date.now()): string | null {
  if (!user.lastFreeAt) return null;
  const at = user.lastFreeAt.getTime() + FREE_CASE_COOLDOWN_MS;
  return at > now ? new Date(at).toISOString() : null;
}

export async function openCase(db: Db, catalog: Catalog, userId: number, caseId: string): Promise<OpenResult> {
  const def = catalog.caseById.get(caseId);
  if (!def) throw new AppError(404, 'case_not_found');
  if (!def.available) throw new AppError(503, 'case_unavailable');

  return db.transaction(async (tx) => {
    // The row lock serialises a user's openings so each one consumes its own nonce.
    const [user] = await tx.select().from(users).where(eq(users.id, userId)).for('update');
    if (!user) throw new AppError(401, 'unauthorized');
    const now = new Date();
    if (def.free && freeCaseAt(user, now.getTime())) throw new AppError(429, 'free_case_cooldown');

    const r = roll(user.serverSeed, user.clientSeed, user.nonce);
    const { item } = pick(def.drops, r);

    const freeUsed = def.free ? { lastFreeAt: now } : {};
    await tx
      .update(users)
      .set({ nonce: user.nonce + 1, ...freeUsed })
      .where(eq(users.id, userId));
    const balance = def.free ? user.balance : await applyTx(tx, userId, -def.price, 'case_open');

    const proof = {
      serverSeedHash: hashSeed(user.serverSeed),
      clientSeed: user.clientSeed,
      nonce: user.nonce,
      roll: r,
    };
    const [opening] = await tx
      .insert(openings)
      .values({
        userId,
        caseId,
        itemId: item.id,
        price: def.price,
        value: item.value,
        catalogVersion: catalog.version,
        ...proof,
      })
      .returning({ id: openings.id });
    const [owned] = await tx
      .insert(inventory)
      .values({ userId, itemId: item.id, value: item.value, openingId: opening.id })
      .returning({ id: inventory.id });

    return {
      openingId: opening.id,
      inventoryId: owned.id,
      item,
      balance,
      freeCaseAt: freeCaseAt(def.free ? { lastFreeAt: now } : user),
      proof,
      oddsVersion: catalog.version,
    };
  });
}
