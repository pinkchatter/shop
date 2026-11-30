import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { cases, publicCases, rtp } from '../src/catalog';
import { starsToUsd } from '../src/cryptopay';
import { pick, roll } from '../src/fairness';
import { parseInitData } from '../src/telegram';

describe('catalog', () => {
  it('keeps every paid case between 85% and 92% return', () => {
    for (const def of cases.filter((c) => !c.free)) {
      expect(rtp(def), def.id).toBeGreaterThanOrEqual(0.85);
      expect(rtp(def), def.id).toBeLessThanOrEqual(0.92);
    }
  });

  it('publishes odds that add up to 100%', () => {
    for (const info of publicCases) {
      expect(info.drops.reduce((sum, d) => sum + d.chance, 0)).toBeCloseTo(100, 6);
    }
  });
});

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
