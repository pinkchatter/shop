import { createHmac } from 'node:crypto';
import { MINES_CELLS, minesCanOpen, minesMultiplier, minesPayout, type MinesGame, type MinesMove } from '@stellz/shared';
import { and, eq } from 'drizzle-orm';
import type { Db, Tx } from './db';
import { AppError } from './errors';
import { hashSeed } from './fairness';
import { minesGames, users } from './schema';
import { applyTx } from './wallet';

type GameRow = typeof minesGames.$inferSelect;

/**
 * Provably fair mine positions: a Fisher–Yates shuffle of the cells in which swap `i` is driven by
 * HMAC-SHA256(serverSeed, "clientSeed:nonce:mines:i"); the first `mines` cells hold the mines.
 */
export function minePositions(serverSeed: string, clientSeed: string, nonce: number, mines: number): number[] {
  const cells = Array.from({ length: MINES_CELLS }, (_, i) => i);
  for (let i = MINES_CELLS - 1; i > 0; i--) {
    const digest = createHmac('sha256', serverSeed).update(`${clientSeed}:${nonce}:mines:${i}`).digest('hex');
    const j = Math.floor((parseInt(digest.slice(0, 13), 16) / 2 ** 52) * (i + 1));
    [cells[i], cells[j]] = [cells[j], cells[i]];
  }
  return cells.slice(0, mines).sort((a, b) => a - b);
}

/** What the player may see: the mines stay hidden until the game is over. */
function toGame(row: GameRow): MinesGame {
  const active = row.status === 'active';
  return {
    id: row.id,
    bet: row.bet,
    mines: row.mines,
    status: row.status,
    revealed: row.revealed,
    multiplier: minesMultiplier(row.mines, row.revealed.length),
    payout: active ? minesPayout(row.bet, row.mines, row.revealed.length) : row.payout,
    minesAt: active ? null : row.minesAt,
    hit: row.hit,
    proof: { serverSeedHash: row.serverSeedHash, clientSeed: row.clientSeed, nonce: row.nonce },
  };
}

const activeOf = (userId: number) => and(eq(minesGames.userId, userId), eq(minesGames.status, 'active'));

async function balanceOf(tx: Tx, userId: number): Promise<number> {
  const [user] = await tx.select({ balance: users.balance }).from(users).where(eq(users.id, userId));
  return user.balance;
}

export async function currentMines(db: Db, userId: number): Promise<MinesGame | null> {
  const [row] = await db.select().from(minesGames).where(activeOf(userId)).limit(1);
  return row ? toGame(row) : null;
}

export async function startMines(db: Db, userId: number, bet: number, mines: number): Promise<MinesMove> {
  return db.transaction(async (tx) => {
    // The row lock also holds back a seed rotation until the game exists (see /fairness/rotate).
    const [user] = await tx.select().from(users).where(eq(users.id, userId)).for('update');
    if (!user) throw new AppError(401, 'unauthorized');
    const [active] = await tx.select({ id: minesGames.id }).from(minesGames).where(activeOf(userId)).limit(1);
    if (active) throw new AppError(409, 'game_in_progress');

    const balance = await applyTx(tx, userId, -bet, 'mines_bet');
    await tx
      .update(users)
      .set({ nonce: user.nonce + 1 })
      .where(eq(users.id, userId));
    const [row] = await tx
      .insert(minesGames)
      .values({
        userId,
        bet,
        mines,
        minesAt: minePositions(user.serverSeed, user.clientSeed, user.nonce, mines),
        serverSeedHash: hashSeed(user.serverSeed),
        clientSeed: user.clientSeed,
        nonce: user.nonce,
      })
      .returning();
    return { game: toGame(row), balance };
  });
}

/** Ends a game; a won game pays what its opened cells are worth. */
async function finish(
  tx: Tx,
  row: GameRow,
  patch: { status: 'won' | 'lost'; revealed?: number[]; hit?: number },
): Promise<MinesMove> {
  const revealed = patch.revealed ?? row.revealed;
  const payout = patch.status === 'won' ? minesPayout(row.bet, row.mines, revealed.length) : 0;
  const [done] = await tx
    .update(minesGames)
    .set({ ...patch, revealed, payout, finishedAt: new Date() })
    .where(eq(minesGames.id, row.id))
    .returning();
  const balance = payout > 0 ? await applyTx(tx, row.userId, payout, 'mines_win') : await balanceOf(tx, row.userId);
  return { game: toGame(done), balance };
}

export async function openCell(db: Db, userId: number, cell: number): Promise<MinesMove> {
  return db.transaction(async (tx) => {
    // The row lock serialises a player's moves, so a cell cannot be opened or paid twice.
    const [row] = await tx.select().from(minesGames).where(activeOf(userId)).for('update');
    if (!row) throw new AppError(409, 'no_active_game');
    if (row.revealed.includes(cell)) throw new AppError(400, 'bad_request');
    if (row.minesAt.includes(cell)) return finish(tx, row, { status: 'lost', hit: cell });

    const revealed = [...row.revealed, cell];
    // Nothing left to open, or one more cell would pass the maximum win: pay out now.
    if (!minesCanOpen(row.bet, row.mines, revealed.length)) return finish(tx, row, { status: 'won', revealed });
    const [next] = await tx.update(minesGames).set({ revealed }).where(eq(minesGames.id, row.id)).returning();
    return { game: toGame(next), balance: await balanceOf(tx, userId) };
  });
}

export async function cashOut(db: Db, userId: number): Promise<MinesMove> {
  return db.transaction(async (tx) => {
    const [row] = await tx.select().from(minesGames).where(activeOf(userId)).for('update');
    if (!row) throw new AppError(409, 'no_active_game');
    if (!row.revealed.length) throw new AppError(400, 'nothing_to_cash_out');
    return finish(tx, row, { status: 'won' });
  });
}
