import { createHmac } from 'node:crypto';
import {
  MINES_CELLS,
  MINES_MAX,
  MINES_MAX_BET,
  MINES_MAX_WIN,
  MINES_MIN,
  MINES_MIN_BET,
  MINES_RETURN,
  minesCanOpen,
  minesMultiplier,
  minesPayout,
  UPGRADE_MIN_CHANCE,
  UPGRADE_RETURN,
  upgradeChance,
} from '@stellz/shared';
import { describe, expect, it } from 'vitest';
import { starsToUsd } from '../src/cryptopay';
import { pick, roll } from '../src/fairness';
import { minePositions } from '../src/mines';
import { parseInitData } from '../src/telegram';

describe('fairness', () => {
  it('rolls deterministically inside [0, 1)', () => {
    const first = roll('server', 'client', 7);
    expect(first).toBe(roll('server', 'client', 7));
    expect(first).not.toBe(roll('server', 'client', 8));
    for (let nonce = 0; nonce < 500; nonce++) {
      const r = roll('server', 'client', nonce);
      expect(r).toBeGreaterThanOrEqual(0);
      expect(r).toBeLessThan(1);
    }
  });

  it('maps a roll onto the weighted drops', () => {
    const drops = [
      { id: 'a', weight: 90 },
      { id: 'b', weight: 10 },
    ];
    expect(pick(drops, 0).id).toBe('a');
    expect(pick(drops, 0.8999).id).toBe('a');
    expect(pick(drops, 0.9).id).toBe('b');
    expect(pick(drops, 0.999999).id).toBe('b');
  });
});

describe('telegram init data', () => {
  const token = '123456:TEST';
  const sign = (fields: Record<string, string>) => {
    const checkString = Object.keys(fields)
      .sort()
      .map((k) => `${k}=${fields[k]}`)
      .join('\n');
    const secret = createHmac('sha256', 'WebAppData').update(token).digest();
    const hash = createHmac('sha256', secret).update(checkString).digest('hex');
    return new URLSearchParams({ ...fields, hash }).toString();
  };
  const now = String(Math.floor(Date.now() / 1000));
  const user = JSON.stringify({ id: 42, first_name: 'Ada' });

  it('accepts correctly signed data', () => {
    const parsed = parseInitData(sign({ auth_date: now, user, start_param: 'ref_7' }), token);
    expect(parsed).toEqual({ user: { id: 42, first_name: 'Ada' }, startParam: 'ref_7' });
  });

  it('rejects tampered, foreign and stale data', () => {
    const valid = sign({ auth_date: now, user });
    expect(parseInitData(valid.replace('Ada', 'Eve'), token)).toBeNull();
    expect(parseInitData(valid, 'other:TOKEN')).toBeNull();
    expect(parseInitData(sign({ auth_date: '1700000000', user }), token)).toBeNull();
    expect(parseInitData('', token)).toBeNull();
  });
});

it('prices stars in USD rounded up to the cent', () => {
  expect(starsToUsd(100, 65)).toBe('1.54');
  expect(starsToUsd(650, 65)).toBe('10.00');
});

describe('upgrade chance', () => {
  it('returns the same share of the stake whatever the target', () => {
    for (const [stake, target] of [[3, 15], [50, 100], [99, 100], [600, 497_640], [31_463, 114_104]]) {
      expect(upgradeChance(stake, target)! * target, `${stake} → ${target}`).toBeCloseTo(stake * UPGRADE_RETURN, 9);
    }
    expect(UPGRADE_RETURN).toBeLessThan(1);
  });

  it('never offers a sure thing, a downgrade or a near-impossible shot', () => {
    expect(upgradeChance(100, 100)).toBeNull();
    expect(upgradeChance(100, 50)).toBeNull();
    expect(upgradeChance(0, 50)).toBeNull();
    expect(upgradeChance(Number.NaN, 50)).toBeNull();
    expect(upgradeChance(3, 497_640)).toBeNull();
    expect(upgradeChance(1, 900)).toBe(UPGRADE_MIN_CHANCE);
    expect(upgradeChance(99, 100)).toBeLessThan(1);
  });
});

describe('mines', () => {
  it('pays the fair odds less the house margin at every step', () => {
    for (let mines = MINES_MIN; mines <= MINES_MAX; mines++) {
      let survive = 1;
      for (let safe = 1; safe <= MINES_CELLS - mines; safe++) {
        // Chance that the next cell is safe too.
        survive *= (MINES_CELLS - mines - safe + 1) / (MINES_CELLS - safe + 1);
        expect(survive * minesMultiplier(mines, safe), `${mines} mines, ${safe} safe`).toBeCloseTo(MINES_RETURN, 9);
      }
      // The first safe cell already pays more than the bet, and any game can open at least one cell.
      expect(minesMultiplier(mines, 1), `${mines} mines`).toBeGreaterThan(1);
      expect(minesCanOpen(MINES_MAX_BET, mines, 0), `${mines} mines`).toBe(true);
    }
    expect(MINES_RETURN).toBeLessThan(1);
  });

  it('never pays more than the maximum win', () => {
    for (let mines = MINES_MIN; mines <= MINES_MAX; mines++) {
      for (const bet of [MINES_MIN_BET, 137, MINES_MAX_BET]) {
        let safe = 0;
        while (minesCanOpen(bet, mines, safe)) safe++;
        expect(minesPayout(bet, mines, safe), `bet ${bet}, ${mines} mines`).toBeLessThanOrEqual(MINES_MAX_WIN);
      }
    }
    expect(minesPayout(100, 5, 0)).toBe(0);
  });

  it('places the mines deterministically and without bias', () => {
    const first = minePositions('server', 'client', 1, 5);
    expect(first).toEqual(minePositions('server', 'client', 1, 5));
    expect(first).not.toEqual(minePositions('server', 'client', 2, 5));
    expect(first).not.toEqual(minePositions('other', 'client', 1, 5));

    const hits = new Array<number>(MINES_CELLS).fill(0);
    for (let nonce = 0; nonce < 4000; nonce++) {
      const at = minePositions('server', 'client', nonce, 5);
      expect(new Set(at).size).toBe(5);
      for (const cell of at) hits[cell]++;
    }
    expect(hits.reduce((sum, n) => sum + n, 0)).toBe(4000 * 5);
    // Every cell should hold a mine in one game out of five: 800, give or take 15%.
    for (const n of hits) {
      expect(n).toBeGreaterThan(680);
      expect(n).toBeLessThan(920);
    }
  });
});
