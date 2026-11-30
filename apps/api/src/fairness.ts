import { createHash, createHmac, randomBytes } from 'node:crypto';

export const newSeed = () => randomBytes(32).toString('hex');
export const hashSeed = (seed: string) => createHash('sha256').update(seed).digest('hex');

/**
 * Provably fair roll in [0, 1): the first 52 bits of
 * HMAC-SHA256(serverSeed, "clientSeed:nonce"). Players verify it once the server seed is revealed.
 */
export function roll(serverSeed: string, clientSeed: string, nonce: number): number {
  const digest = createHmac('sha256', serverSeed).update(`${clientSeed}:${nonce}`).digest('hex');
  return parseInt(digest.slice(0, 13), 16) / 2 ** 52;
}

export function pick<T extends { weight: number }>(drops: T[], r: number): T {
  const total = drops.reduce((sum, d) => sum + d.weight, 0);
  let ticket = r * total;
  for (const drop of drops) {
    if (ticket < drop.weight) return drop;
    ticket -= drop.weight;
  }
  return drops[drops.length - 1];
}
