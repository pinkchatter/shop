import { desc } from 'drizzle-orm';
import { z } from 'zod';
import { baselinePrices, buildCatalog, trackedSlugs, type Catalog, type Prices } from './catalog';
import type { Db } from './db';
import { catalogVersions } from './schema';

const SOURCES = {
  /** Cheapest listing across marketplaces, refreshed every few hours. An HTML page: there is no public API. */
  salesTracker: 'https://salestracker.tg/gifts',
  /** Fragment floors at the start of each UTC day, published as open data (CC BY 4.0). */
  tgGifts: 'https://tggifts.com/data/floors-daily.json',
  tonApi: 'https://tonapi.io/v2/rates?tokens=ton&currencies=usd',
  coinGecko: 'https://api.coingecko.com/api/v3/simple/price?ids=the-open-network&vs_currencies=usd',
};

const HOUR = 3_600_000;
/** A source whose own data is older than this counts as down. */
const MAX_SOURCE_AGE = 36 * HOUR;
/** Prices older than this are reported as stale. */
const STALE_AFTER = 24 * HOUR;

/** Fragment floors usually sit 5–25% above the cross-market floor; inside this ratio the two sources agree. */
const AGREE = { min: 0.6, max: 1.3 };
/** Most a price may move in one refresh when only one source vouches for it. */
const MAX_STEP = 1.25;
/** Moves smaller than this are ignored, so noise does not reshuffle the odds. */
const MIN_CHANGE = 0.01;

export interface Reading {
  /** TON price in USD, one quote per source that answered. */
  ton: number[];
  /** Cross-market floors in TON by collection slug. */
  primary?: Record<string, number>;
  /** Fragment floors in TON, used to confirm the primary reading. */
  secondary?: Record<string, number>;
  /** Sources that failed, for the log. */
  problems?: string[];
}

const usable = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0;
const step = (from: number, to: number) => Math.min(Math.max(to, from / MAX_STEP), from * MAX_STEP);
const settle = (from: number, to: number) => (Math.abs(to / from - 1) < MIN_CHANGE ? from : to);

/**
 * Folds a market reading into the current prices. A price two sources agree on is taken as is;
 * a price only one source reports, or the sources disagree on, moves at most 25% per refresh,
 * so a broken or manipulated listing cannot reprice a gift in one go. Missing data changes nothing.
 */
export function nextPrices(current: Prices, reading: Reading): Prices {
  const quotes = reading.ton.filter(usable);
  let tonUsd = current.tonUsd;
  if (quotes.length > 1 && Math.max(...quotes) / Math.min(...quotes) < 1.05) {
    tonUsd = quotes.reduce((sum, q) => sum + q, 0) / quotes.length;
  } else if (quotes.length === 1) {
    tonUsd = step(current.tonUsd, quotes[0]);
  }

  const floors: Record<string, number> = {};
  for (const [slug, from] of Object.entries(current.floors)) {
    const a = reading.primary?.[slug];
    const b = reading.secondary?.[slug];
    let to = from;
    if (usable(a) && usable(b) && a / b >= AGREE.min && a / b <= AGREE.max) to = a;
    else if (usable(a)) to = step(from, a);
    else if (usable(b)) to = step(from, b);
    floors[slug] = settle(from, to);
  }
  return { tonUsd: settle(current.tonUsd, tonUsd), floors };
}

export function parseSalesTracker(html: string): { at: number; floors: Record<string, number> } {
  const floors: Record<string, number> = {};
  const row = /href="\/gifts\/([a-z0-9]+)"[^>]*>[^<]*<\/a>\s*<\/td>\s*<td[^>]*>\s*([\d,.]+)\s*TON/g;
  for (const [, slug, floor] of html.matchAll(row)) floors[slug] = Number(floor.replaceAll(',', ''));
  return { at: Date.parse(/<time datetime="([^"]+)"/.exec(html)?.[1] ?? ''), floors };
}

const tgGiftsFile = z.object({
  collections: z.record(z.string(), z.object({ days: z.array(z.tuple([z.string(), z.number()]).rest(z.unknown())) })),
});

/** Takes each collection's latest daily floor, skipping timed sales (auction bids are not floors). */
export function parseTgGifts(json: unknown, now: number): Record<string, number> {
  const floors: Record<string, number> = {};
  for (const [slug, { days }] of Object.entries(tgGiftsFile.parse(json).collections)) {
    const [date, floor, , kind] = days.at(-1) ?? [];
    if (date && kind !== 't' && now - Date.parse(date) < MAX_SOURCE_AGE + 24 * HOUR) floors[slug] = floor as number;
  }
  return floors;
}

const tonApiBody = z.object({ rates: z.object({ TON: z.object({ prices: z.object({ USD: z.number() }) }) }) });
const coinGeckoBody = z.object({ 'the-open-network': z.object({ usd: z.number() }) });

async function load(url: string): Promise<Response> {
  const res = await fetch(url, {
    headers: { 'user-agent': 'StellzBot/1.0 (+https://t.me/StellzStarbot)' },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res;
}

/** Asks every source once. A source that fails is reported in `problems` and simply left out. */
export async function readMarket(now = Date.now()): Promise<Reading> {
  const problems: string[] = [];
  const attempt = async <T>(name: string, run: () => Promise<T>): Promise<T | undefined> => {
    try {
      return await run();
    } catch (error) {
      problems.push(`${name}: ${error instanceof Error ? error.message : String(error)}`);
      return undefined;
    }
  };

  const [primary, secondary, tonApi, coinGecko] = await Promise.all([
    attempt('Sales Tracker', async () => {
      const { at, floors } = parseSalesTracker(await (await load(SOURCES.salesTracker)).text());
      if (!(now - at < MAX_SOURCE_AGE)) throw new Error('data is out of date');
      // A layout change shows up as missing rows; better to drop the source than to trust a partial read.
      if (trackedSlugs.filter((slug) => usable(floors[slug])).length < trackedSlugs.length * 0.75) {
        throw new Error('page layout changed');
      }
      return floors;
    }),
    attempt('TG Gifts', async () => parseTgGifts(await (await load(SOURCES.tgGifts)).json(), now)),
    attempt('tonapi', async () => tonApiBody.parse(await (await load(SOURCES.tonApi)).json()).rates.TON.prices.USD),
    attempt('CoinGecko', async () =>
      coinGeckoBody.parse(await (await load(SOURCES.coinGecko)).json())['the-open-network'].usd,
    ),
  ]);
  return { ton: [tonApi, coinGecko].filter(usable), primary, secondary, problems };
}

type Log = Pick<Console, 'info' | 'warn' | 'error'>;

/** Holds the live catalog: prize values follow the market and every case is rebalanced when they move. */
export function createMarket({
  db,
  read = readMarket,
  log = console,
}: {
  db: Db;
  read?: () => Promise<Reading>;
  log?: Log;
}) {
  let prices = baselinePrices;
  let catalog = buildCatalog(prices);
  let pricesAt = new Date(0);
  let timer: NodeJS.Timeout | undefined;

  /** Stores a version before it goes live, so every opening can point at the odds it used. */
  async function publish(next: Prices, built: Catalog) {
    await db.insert(catalogVersions).values({ version: built.version, prices: next, cases: built.stored });
    const moved = built.items.flatMap((item) => {
      const before = catalog.itemById.get(item.id)?.value;
      return before !== undefined && before !== item.value ? [`${item.id} ${before}→${item.value}`] : [];
    });
    log.info(`[market] catalog ${built.version} is live${moved.length ? `: ${moved.join(', ')}` : ''}`);
    for (const closed of built.cases.filter((c) => !c.available)) {
      log.error(`[market] case "${closed.id}" is closed: no prize mix fits its payout limits`);
    }
  }

  return {
    catalog: () => catalog,
    pricesAt: () => pricesAt,

    /** Restores the last stored prices, so a restart does not fall back to the built-in snapshot. */
    async load() {
      const [row] = await db.select().from(catalogVersions).orderBy(desc(catalogVersions.id)).limit(1);
      if (row) {
        const floors = Object.fromEntries(
          trackedSlugs.map((slug) => [slug, usable(row.prices.floors[slug]) ? row.prices.floors[slug] : baselinePrices.floors[slug]]),
        );
        prices = { tonUsd: usable(row.prices.tonUsd) ? row.prices.tonUsd : baselinePrices.tonUsd, floors };
        pricesAt = row.createdAt;
      }
      const built = buildCatalog(prices);
      if (row?.version !== built.version) await publish(prices, built);
      catalog = built;
    },

    /** Folds one reading into the prices. Returns false when the reading held nothing usable. */
    async apply(reading: Reading): Promise<boolean> {
      for (const problem of reading.problems ?? []) log.warn(`[market] ${problem}`);
      const floorsRead = Boolean(reading.primary || reading.secondary);
      if (!floorsRead && !reading.ton.length) return false;
      const next = nextPrices(prices, reading);
      const built = buildCatalog(next);
      if (built.version !== catalog.version) await publish(next, built);
      prices = next;
      catalog = built;
      if (floorsRead) pricesAt = new Date();
      return true;
    },

    async refresh() {
      try {
        await this.apply(await read());
      } catch (error) {
        log.error('[market] refresh failed', error);
      }
      const age = Date.now() - pricesAt.getTime();
      if (age > STALE_AFTER) {
        log.warn(`[market] prices are ${Math.round(age / HOUR)} h old; cases keep running on the last known prices`);
      }
    },

    start(intervalMs: number) {
      void this.refresh();
      timer = setInterval(() => void this.refresh(), intervalMs);
      timer.unref();
    },

    stop() {
      clearInterval(timer);
    },
  };
}

export type Market = ReturnType<typeof createMarket>;
