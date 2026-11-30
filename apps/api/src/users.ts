import { eq } from 'drizzle-orm';
import type { Db } from './db';
import { newSeed } from './fairness';
import { users } from './schema';
import type { TgUser } from './telegram';

export type UserRow = typeof users.$inferSelect;

/** Loads the user, creating it on first contact. A `ref_<id>` start parameter binds the referrer once, at creation. */
export async function ensureUser(db: Db, tg: TgUser, startParam?: string): Promise<UserRow> {
  const profile = {
    name: [tg.first_name, tg.last_name].filter(Boolean).join(' ').slice(0, 64) || 'Player',
    username: tg.username ?? null,
    photoUrl: tg.photo_url ?? null,
  };
  const [existing] = await db.select().from(users).where(eq(users.id, tg.id));
  if (existing) {
    // The bot never sees photo URLs, so it must not erase one the mini-app provided.
    const photoUrl = profile.photoUrl ?? existing.photoUrl;
    const changed =
      existing.name !== profile.name || existing.username !== profile.username || existing.photoUrl !== photoUrl;
    if (!changed) return existing;
    const [updated] = await db
      .update(users)
      .set({ ...profile, photoUrl })
      .where(eq(users.id, tg.id))
      .returning();
    return updated;
  }

  let referrerId: number | null = null;
  const ref = /^ref_(\d{1,15})$/.exec(startParam ?? '');
  if (ref && Number(ref[1]) !== tg.id) {
    const [referrer] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, Number(ref[1])));
    referrerId = referrer?.id ?? null;
  }
  const [created] = await db
    .insert(users)
    .values({ id: tg.id, ...profile, referrerId, serverSeed: newSeed(), clientSeed: newSeed().slice(0, 16) })
    .onConflictDoUpdate({ target: users.id, set: { name: profile.name } })
    .returning();
  return created;
}
