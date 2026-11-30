import { REFERRAL_RATE, type TxType } from '@stellz/shared';
import { and, eq, gte, sql } from 'drizzle-orm';
import type { Db, Tx } from './db';
import { AppError } from './errors';
import { payments, transactions, users } from './schema';

/** Changes a balance and writes the ledger row; a debit that would go below zero is rejected atomically. */
export async function applyTx(tx: Tx, userId: number, amount: number, type: TxType): Promise<number> {
  const [row] = await tx
    .update(users)
    .set({ balance: sql`${users.balance} + ${amount}` })
    .where(and(eq(users.id, userId), gte(sql`${users.balance} + ${amount}`, 0)))
    .returning({ balance: users.balance });
  if (!row) throw new AppError(402, 'insufficient_funds');
  await tx.insert(transactions).values({ userId, amount, type, balanceAfter: row.balance });
  return row.balance;
}

/**
 * Credits a pending top-up exactly once, however many times the provider repeats its notification.
 * Returns false when the payment was already credited or does not match.
 */
export async function creditPayment(
  db: Db,
  paymentId: number,
  provider: 'stars' | 'crypto',
  check: { amount?: number; invoiceId?: string; chargeId?: string } = {},
): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [payment] = await tx
      .update(payments)
      .set({ status: 'paid', paidAt: new Date(), ...(check.chargeId ? { externalId: check.chargeId } : {}) })
      .where(
        and(
          eq(payments.id, paymentId),
          eq(payments.provider, provider),
          eq(payments.status, 'pending'),
          check.amount === undefined ? undefined : eq(payments.amount, check.amount),
          check.invoiceId === undefined ? undefined : eq(payments.externalId, check.invoiceId),
        ),
      )
      .returning();
    if (!payment) return false;
    await applyTx(tx, payment.userId, payment.amount, `topup_${provider}`);

    const [user] = await tx
      .select({ referrerId: users.referrerId })
      .from(users)
      .where(eq(users.id, payment.userId));
    const bonus = Math.floor(payment.amount * REFERRAL_RATE);
    if (user?.referrerId && bonus > 0) await applyTx(tx, user.referrerId, bonus, 'referral');
    return true;
  });
}
