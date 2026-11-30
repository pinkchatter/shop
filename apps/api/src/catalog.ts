import { createHash } from 'node:crypto';
import type { CaseInfo, Item, Localized, Rarity } from '@stellz/shared';
import { balance, WEIGHT_TOTAL, type Budget } from './balance';

/** What Telegram pays a bot owner per Star, i.e. what a Star spent in the app is worth to it. */
export const STAR_USD = 0.013;

export interface Prices {
  tonUsd: number;
  /** Cheapest listing of each collectible gift in TON, by collection slug. */
  floors: Record<string, number>;
}

/** Market snapshot of 30 November 2026, used until live prices have been read at least once. */
export const baselinePrices: Prices = {
  tonUsd: 0.957,
  floors: {
    lolpop: 5.42,
    snowglobe: 9.4,
    crystalball: 16,
    eternalrose: 32.6,
    toybear: 42,
    swisswatch: 72.9,
    perfumebottle: 91.2,
    astralshard: 152.9,
    heroichelmet: 199,
    preciouspeach: 300.5,
    durovscap: 427.4,
    heartlocket: 1550,
    plushpepe: 6760,
  },
};

interface ItemSpec {
  id: string;
  name: Localized;
  image: string;
  /** Fixed value in Stars. */
  stars?: number;
  /** Collection slug of a collectible gift, whose value follows the market instead. */
  slug?: string;
}

const fixed = (id: string, en: string, ru: string, stars: number, image = `/gifts/${id}.webp`): ItemSpec => ({
  id,
  name: { en, ru },
  image,
  stars,
});

const collectible = (id: string, name: string): ItemSpec => ({
  id,
  name: { en: name, ru: name },
  image: `/gifts/${id}.webp`,
  slug: id.replaceAll('-', ''),
});

const itemSpecs: ItemSpec[] = [
  fixed('stars-3', '3 Stars', '3 звезды', 3, '/art/star.webp'),
  fixed('stars-5', '5 Stars', '5 звёзд', 5, '/art/star.webp'),
  fixed('stars-10', '10 Stars', '10 звёзд', 10, '/art/star.webp'),

  // Regular gifts: the fixed price Telegram sells them for.
  fixed('love-heart', 'Love Heart', 'Сердце', 15),
  fixed('teddy-bear', 'Teddy Bear', 'Мишка', 15),
  fixed('gift-box', 'Gift Box', 'Подарок', 25),
  fixed('red-rose', 'Red Rose', 'Роза', 25),
  fixed('birthday-cake', 'Birthday Cake', 'Торт', 50),
  fixed('bouquet', 'Bouquet', 'Букет', 50),
  fixed('rocket', 'Rocket', 'Ракета', 50),
  fixed('champagne', 'Champagne', 'Шампанское', 50),
  fixed('trophy', 'Trophy', 'Кубок', 100),
  fixed('diamond-ring', 'Diamond Ring', 'Кольцо', 100),
  fixed('gem', 'Gem', 'Алмаз', 100),

  collectible('lol-pop', 'Lol Pop'),
  collectible('snow-globe', 'Snow Globe'),
  collectible('crystal-ball', 'Crystal Ball'),
  collectible('eternal-rose', 'Eternal Rose'),
  collectible('toy-bear', 'Toy Bear'),
  collectible('swiss-watch', 'Swiss Watch'),
  collectible('perfume-bottle', 'Perfume Bottle'),
  collectible('astral-shard', 'Astral Shard'),
  collectible('heroic-helmet', 'Heroic Helmet'),
  collectible('precious-peach', 'Precious Peach'),
  collectible('durovs-cap', 'Durov’s Cap'),
  collectible('heart-locket', 'Heart Locket'),
  collectible('plush-pepe', 'Plush Pepe'),
];

/** Collections whose prices have to be read from the market. */
export const trackedSlugs = itemSpecs.flatMap((spec) => (spec.slug ? [spec.slug] : []));

/** Ids from earlier prize sets, kept so rows already stored still resolve. */
const legacyItemIds: Record<string, string> = {
  candy: 'stars-3', coffee: 'stars-3', lollipop: 'stars-5', puzzle: 'stars-5', balloon: 'stars-10', umbrella: 'stars-10',
  heart: 'love-heart', teddy: 'teddy-bear', bell: 'teddy-bear', rose: 'red-rose', target: 'red-rose',
  cake: 'birthday-cake', headphones: 'birthday-cake', camera: 'bouquet', 'magic-hat': 'rocket', lightning: 'champagne',
  crystal: 'crystal-ball', ring: 'diamond-ring', key: 'diamond-ring', medal: 'gem', crown: 'eternal-rose',
  'money-bag': 'swiss-watch', 'gold-bar': 'swiss-watch', alien: 'astral-shard', moon: 'astral-shard', star: 'precious-peach',
};

const rarityOf = (value: number): Rarity =>
  value < 40 ? 'common' : value < 250 ? 'rare' : value < 4000 ? 'epic' : value < 18_000 ? 'legendary' : 'mythic';

interface CaseSpec extends Budget {
  id: string;
  name: Localized;
  accent: string;
  price: number;
}

/**
 * A paid case returns 88% of its price on average and never less than 85% or more than 92%.
 * It holds prizes worth 0.12× to 30× its price, so a gift that outgrows a case leaves it and
 * stays only in the dearer ones. The top case has no upper limit.
 */
const paid = (id: string, en: string, ru: string, accent: string, price: number, top = false): CaseSpec => ({
  id,
  name: { en, ru },
  accent,
  price,
  payout: { min: price * 0.85, target: price * 0.88, max: price * 0.92 },
  range: { min: price * 0.12, max: top ? Infinity : price * 30 },
});

const caseSpecs: CaseSpec[] = [
  {
    id: 'daily',
    name: { en: 'Daily Drop', ru: 'Подарок дня' },
    accent: '#34D399',
    price: 0,
    // What one free opening costs the house, in Stars. It does not follow the market.
    payout: { min: 6, target: 7, max: 8 },
    range: { min: 2, max: 450 },
  },
  paid('stardust', 'Stardust', 'Звёздная пыль', '#38BDF8', 25),
  paid('comet', 'Comet', 'Комета', '#FB923C', 100),
  paid('starship', 'Starship', 'Звездолёт', '#A78BFA', 250),
  paid('vault', 'Star Vault', 'Звёздный сейф', '#F472B6', 750),
  paid('supernova', 'Supernova', 'Сверхновая', '#FBBF24', 2500, true),
];

export interface CaseDef {
  id: string;
  name: Localized;
  image: string;
  accent: string;
  price: number;
  free: boolean;
  payout: Budget['payout'];
  /** False when no prize mix fits the payout limits; the case cannot be opened then. */
  available: boolean;
  /** Cheapest prize first. Weights add up to WEIGHT_TOTAL. */
  drops: { item: Item; weight: number }[];
}

/** The odds of one catalog version as they are stored, enough to re-check a past opening. */
export interface StoredCase {
  id: string;
  price: number;
  drops: { itemId: string; value: number; weight: number }[];
}

export interface Catalog {
  /** Identifies this exact set of prize values and odds. */
  version: string;
  items: Item[];
  itemById: Map<string, Item>;
  cases: CaseDef[];
  caseById: Map<string, CaseDef>;
  publicCases: CaseInfo[];
  stored: StoredCase[];
}

/** Stars a case pays out per opening on average. */
export const expectedValue = (def: Pick<CaseDef, 'drops'>) =>
  def.drops.reduce((sum, d) => sum + d.item.value * d.weight, 0) / WEIGHT_TOTAL;

/** Prices every prize and rebalances every case for the given market. */
export function buildCatalog(prices: Prices): Catalog {
  const items = itemSpecs.map((spec): Item => {
    const value = spec.slug
      ? Math.round((prices.floors[spec.slug] * prices.tonUsd) / STAR_USD)
      : (spec.stars as number);
    if (!Number.isSafeInteger(value) || value < 1) throw new Error(`No usable price for ${spec.id}`);
    return { id: spec.id, name: spec.name, image: spec.image, value, rarity: rarityOf(value) };
  });
  const itemById = new Map(items.map((i) => [i.id, i]));
  for (const [legacy, id] of Object.entries(legacyItemIds)) itemById.set(legacy, itemById.get(id)!);

  const values = items.map((i) => i.value);
  const cases = caseSpecs.map((spec): CaseDef => {
    const weights = balance(values, spec);
    const drops = items
      .flatMap((item, i) => (weights?.[i] ? [{ item, weight: weights[i] }] : []))
      .sort((a, b) => a.item.value - b.item.value);
    return {
      id: spec.id,
      name: spec.name,
      image: `/art/case-${spec.id}.webp`,
      accent: spec.accent,
      price: spec.price,
      free: spec.price === 0,
      payout: spec.payout,
      available: drops.length > 0,
      drops,
    };
  });

  const stored = cases.map((c): StoredCase => ({
    id: c.id,
    price: c.price,
    drops: c.drops.map((d) => ({ itemId: d.item.id, value: d.item.value, weight: d.weight })),
  }));

  return {
    version: createHash('sha256').update(JSON.stringify(stored)).digest('hex').slice(0, 12),
    items,
    itemById,
    cases,
    caseById: new Map(cases.map((c) => [c.id, c])),
    publicCases: cases
      .filter((c) => c.available)
      .map(({ drops, payout, available, ...rest }) => ({
        ...rest,
        drops: drops.map((d) => ({ item: d.item, chance: (d.weight / WEIGHT_TOTAL) * 100 })).reverse(),
      })),
    stored,
  };
}
