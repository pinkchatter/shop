import { upgradeChance, type UpgradeResult } from '@stellz/shared';
import { and, eq, inArray } from 'drizzle-orm';
import type { Catalog } from './catalog';
import type { Db } from './db';
import { AppError } from './errors';
import { hashSeed, roll } from './fairness';
import { inventory, upgrades, users } from './schema';

/**
 * Stakes owned items on a dearer prize. The items are spent whatever the outcome; the prize is
 * won when the provably fair roll lands under the chance.
 */
export async function upgradeItems(
  db: Db,
  catalog: Catalog,
  userId: number,
  inventoryIds: number[],
  targetId: string,
): Promise<UpgradeResult> {
  // Looked up among current prizes only, so ids of retired prizes cannot be won.
  const target = catalog.items.find((item) => item.id === targetId);
  if (!target) throw new AppError(400, 'upgrade_invalid');

  return db.transaction(async (tx) => {
    // The row lock serialises a user's rolls so each one consumes its own nonce.
    const [user] = await tx.select().from(users).where(eq(users.id, userId)).for('update');
    if (!user) throw new AppError(401, 'unauthorized');

    // Any error below rolls this back, so a refused upgrade never costs the player an item.
    const staked = await tx
      .update(inventory)
      .set({ status: 'upgraded' })
      .where(and(inArray(inventory.id, inventoryIds), eq(inventory.userId, userId), eq(inventory.status, 'owned')))
      .returning({ value: inventory.value });
    if (staked.length !== inventoryIds.length) throw new AppError(404, 'item_not_found');

    const stake = staked.reduce((sum, row) => sum + row.value, 0);
    const chance = upgradeChance(stake, target.value);
    if (chance === null) throw new AppError(400, 'upgrade_invalid');

    const r = roll(user.serverSeed, user.clientSeed, user.nonce);
    const won = r < chance;
    await tx
      .update(users)
      .set({ nonce: user.nonce + 1 })
      .where(eq(users.id, userId));

    const proof = {
      serverSeedHash: hashSeed(user.serverSeed),
      clientSeed: user.clientSeed,
      nonce: user.nonce,
      roll: r,
    };
    const [upgrade] = await tx
      .insert(upgrades)
      .values({
        userId,
        inventoryIds,
        stake,
        targetItemId: target.id,
        targetValue: target.value,
        chance,
        won,
        catalogVersion: catalog.version,
        ...proof,
      })
      .returning({ id: upgrades.id });
    const [prize] = won
      ? await tx
          .insert(inventory)
          .values({ userId, itemId: target.id, value: target.value, upgradeId: upgrade.id })
          .returning({ id: inventory.id })
      : [];

    return { won, chance, stake, target, inventoryId: prize?.id ?? null, proof, oddsVersion: catalog.version };
  });
}
