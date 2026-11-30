import { describe, expect, it } from 'vitest';
import { WEIGHT_TOTAL } from '../src/balance';
import { baselinePrices, buildCatalog, expectedValue, type Catalog, type Prices } from '../src/catalog';
import { nextPrices, parseSalesTracker, parseTgGifts } from '../src/market';

/** Baseline market with some floors and the TON rate multiplied. */
const market = (factors: Record<string, number> = {}, ton = 1): Prices => ({
  tonUsd: baselinePrices.tonUsd * ton,
  floors: Object.fromEntries(Object.entries(baselinePrices.floors).map(([slug, floor]) => [slug, floor * (factors[slug] ?? 1)])),
});

/** Deterministic random numbers, so a failing market can be reproduced. */
function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function expectSound(catalog: Catalog, label = '') {
  for (const def of catalog.cases) {
    const where = `${def.id} ${label}`;
    expect(def.available, where).toBe(true);
    expect(def.drops.reduce((sum, d) => sum + d.weight, 0), where).toBe(WEIGHT_TOTAL);
    expect(expectedValue(def), where).toBeGreaterThanOrEqual(def.payout.min);
    expect(expectedValue(def), where).toBeLessThanOrEqual(def.payout.max);
    def.drops.forEach((drop, i) => {
      expect(Number.isInteger(drop.weight) && drop.weight >= 1, where).toBe(true);
      // A dearer prize is never more likely than a cheaper one.
      const cheaper = def.drops[i - 1];
      if (cheaper && cheaper.item.value < drop.item.value) expect(drop.weight, where).toBeLessThanOrEqual(cheaper.weight);
    });
  }
}

const has = (catalog: Catalog, caseId: string, itemId: string) =>
  catalog.caseById.get(caseId)!.drops.some((d) => d.item.id === itemId);

describe('catalog', () => {
  it('returns 85–92% of the price on every paid case at the snapshot prices', () => {
    const catalog = buildCatalog(baselinePrices);
    expectSound(catalog);
    for (const def of catalog.cases.filter((c) => !c.free)) {
      expect(expectedValue(def) / def.price, def.id).toBeGreaterThanOrEqual(0.85);
      expect(expectedValue(def) / def.price, def.id).toBeLessThanOrEqual(0.92);
    }
    const daily = catalog.caseById.get('daily')!;
    expect(expectedValue(daily)).toBeGreaterThanOrEqual(6);
    expect(expectedValue(daily)).toBeLessThanOrEqual(8);
  });

  it('stays inside the payout limits whatever the market does', () => {
    const next = random(20261130);
    for (let round = 0; round < 400; round++) {
      // Every gift between 20 times cheaper and 20 times dearer, TON between 5 times down and up.
      const factors = Object.fromEntries(Object.keys(baselinePrices.floors).map((slug) => [slug, 20 ** (2 * next() - 1)]));
      expectSound(buildCatalog(market(factors, 5 ** (2 * next() - 1))), `in market #${round}`);
    }
  });

  it('reprices a gift and takes it out of the cases it has outgrown', () => {
    const before = buildCatalog(market());
    const after = buildCatalog(market({ toybear: 3 }));
    expect(after.itemById.get('toy-bear')!.value).toBe(before.itemById.get('toy-bear')!.value * 3);
    expect(has(before, 'starship', 'toy-bear')).toBe(true);
    expect(has(after, 'starship', 'toy-bear')).toBe(false);
    expect(has(after, 'vault', 'toy-bear')).toBe(true);
    expectSound(after);
  });

  it('makes a prize rarer when it gets dearer', () => {
    const chance = (catalog: Catalog) =>
      catalog.caseById.get('supernova')!.drops.find((d) => d.item.id === 'plush-pepe')!.weight;
    const before = buildCatalog(market());
    const after = buildCatalog(market({ plushpepe: 2 }));
    expect(after.itemById.get('plush-pepe')!.value).toBe(before.itemById.get('plush-pepe')!.value * 2);
    expect(chance(after)).toBeLessThan(chance(before));
    expect(after.version).not.toBe(before.version);
    expect(buildCatalog(market()).version).toBe(before.version);
  });

  it('publishes odds that add up to 100%', () => {
    for (const info of buildCatalog(baselinePrices).publicCases) {
      expect(info.drops.reduce((sum, d) => sum + d.chance, 0)).toBeCloseTo(100, 6);
    }
  });
});

describe('price guard', () => {
  const current = market();
  const pepe = current.floors.plushpepe;

  it('takes a price two sources agree on', () => {
    const next = nextPrices(current, { ton: [], primary: { plushpepe: pepe * 3 }, secondary: { plushpepe: pepe * 3.3 } });
    expect(next.floors.plushpepe).toBe(pepe * 3);
  });

  it('moves at most 25% per refresh on the word of one source', () => {
    expect(nextPrices(current, { ton: [], primary: { plushpepe: pepe * 100 } }).floors.plushpepe).toBeCloseTo(pepe * 1.25);
    expect(nextPrices(current, { ton: [], secondary: { plushpepe: pepe / 100 } }).floors.plushpepe).toBeCloseTo(pepe / 1.25);
  });

  it('moves at most 25% per refresh when the sources disagree', () => {
    const next = nextPrices(current, { ton: [], primary: { plushpepe: pepe * 10 }, secondary: { plushpepe: pepe } });
    expect(next.floors.plushpepe).toBeCloseTo(pepe * 1.25);
  });

  it('ignores missing, broken and tiny readings', () => {
    expect(nextPrices(current, { ton: [] })).toEqual(current);
    expect(nextPrices(current, { ton: [Number.NaN, -1], primary: { plushpepe: 0 }, secondary: { plushpepe: Number.NaN } })).toEqual(current);
    expect(nextPrices(current, { ton: [], primary: { plushpepe: pepe * 1.004 }, secondary: { plushpepe: pepe } })).toEqual(current);
  });

  it('needs two agreeing quotes to take a TON rate at face value', () => {
    expect(nextPrices(current, { ton: [0.5, 0.505] }).tonUsd).toBeCloseTo(0.5025);
    expect(nextPrices(current, { ton: [0.5, 2] }).tonUsd).toBe(current.tonUsd);
    expect(nextPrices(current, { ton: [9] }).tonUsd).toBeCloseTo(current.tonUsd * 1.25);
  });
});

describe('price sources', () => {
  it('reads floors from the Sales Tracker table', () => {
    const html =
      '<p>Updated <time datetime="2026-11-30T07:24:01.217Z">30 November 2026, 07:24 UTC</time></p><table>' +
      '<tr><td>5</td><td><a href="/gifts/heartlocket">Heart Locket</a></td><td>1,550 TON</td><td>$1,516</td><td>-0.9%</td><td>3.02M TON</td><td>54,137 TON</td><td>1,951</td></tr>' +
      '<tr><td>8</td><td><a href="/gifts/lolpop">Lol Pop</a></td><td>5.42 TON</td><td>$5.3</td><td>+0.2%</td><td>2.36M TON</td><td>8,555 TON</td><td>435,472</td></tr></table>';
    expect(parseSalesTracker(html)).toEqual({
      at: Date.parse('2026-11-30T07:24:01.217Z'),
      floors: { heartlocket: 1550, lolpop: 5.42 },
    });
    expect(parseSalesTracker('<html>redesigned</html>').floors).toEqual({});
  });

  it('reads the latest buy-now floor from the TG Gifts file', () => {
    const file = {
      collections: {
        lolpop: { name: 'Lol Pops', days: [['2026-11-29', 7, 60], ['2026-11-30', 6, 60]] },
        plushpepe: { name: 'Plush Pepes', days: [], timed_sale_days: [['2026-11-30', 8444, null]] },
        toybear: { name: 'Toy Bears', days: [['2026-10-01', 40, 60]] },
      },
    };
    expect(parseTgGifts(file, Date.parse('2026-11-30T12:00:00Z'))).toEqual({ lolpop: 6 });
    expect(() => parseTgGifts({ unexpected: true }, Date.now())).toThrow();
  });
});
