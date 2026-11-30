import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { AppError } from './errors';

export const starsToUsd = (stars: number, starsPerUsd: number) =>
  (Math.ceil((stars / starsPerUsd) * 100) / 100).toFixed(2);

/** Client for Crypto Pay, the payment API of Crypto Bot (@send). */
export function createCryptoPay(token: string, opts: { testnet: boolean; starsPerUsd: number }) {
  const base = opts.testnet ? 'https://testnet-pay.crypt.bot/api' : 'https://pay.crypt.bot/api';
  const secret = createHash('sha256').update(token).digest();

  return {
    /** Invoice priced in USD; the payer chooses which coin to pay with. */
    async createInvoice(paymentId: number, amountStars: number): Promise<{ id: string; url: string }> {
      const res = await fetch(`${base}/createInvoice`, {
        method: 'POST',
        headers: { 'Crypto-Pay-API-Token': token, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currency_type: 'fiat',
          fiat: 'USD',
          amount: starsToUsd(amountStars, opts.starsPerUsd),
          description: `Stellz: ${amountStars} stars`,
          payload: `topup:${paymentId}`,
          expires_in: 3600,
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        ok: boolean;
        result?: { invoice_id: number; mini_app_invoice_url: string };
      } | null;
      if (!json?.ok || !json.result) throw new AppError(502, 'payment_provider_error');
      return { id: String(json.result.invoice_id), url: json.result.mini_app_invoice_url };
    },

    /** Webhook bodies are signed with HMAC-SHA256 keyed by SHA256(token). */
    verify(rawBody: string, signature: string): boolean {
      const expected = createHmac('sha256', secret).update(rawBody).digest();
      const given = Buffer.from(signature, 'hex');
      return given.length === expected.length && timingSafeEqual(given, expected);
    },
  };
}

export type CryptoGateway = ReturnType<typeof createCryptoPay>;
