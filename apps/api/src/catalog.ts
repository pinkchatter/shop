import type { CaseInfo, Item, Localized, Rarity } from '@stellz/shared';

/**
 * Market snapshot behind the prize values. Refresh these numbers and the floors below together,
 * then re-run the tests: they fail if a case's return leaves the 85–92% band.
 */
const market = {
  date: '2026-11-30',
  tonUsd: 0.957,
  /** What Telegram pays a bot owner per Star, i.e. what a Star spent in the app is worth to it. */
  starUsd: 0.013,
};

const starsFromTon = (ton: number) => Math.round((ton * market.tonUsd) / market.starUsd);

const item = (id: string, en: string, ru: string, value: number, rarity: Rarity, image = `/gifts/${id}.webp`): Item => ({
  id,
  name: { en, ru },
  image,
  value,
  rarity,
});

const stars = (amount: number, ru: string): Item =>
  item(`stars-${amount}`, `${amount} Stars`, ru, amount, 'common', '/art/star.webp');

/** Collectible gift, valued at its cheapest listing across marketplaces (in TON). */
const collectible = (id: string, name: string, floorTon: number, rarity: Rarity): Item =>
  item(id, name, name, starsFromTon(floorTon), rarity);

export const items: Item[] = [
  stars(3, '3 звезды'),
  stars(5, '5 звёзд'),
  stars(10, '10 звёзд'),

  // Regular gifts: the fixed price Telegram sells them for.
  item('love-heart', 'Love Heart', 'Сердце', 15, 'common'),
  item('teddy-bear', 'Teddy Bear', 'Мишка', 15, 'common'),
  item('gift-box', 'Gift Box', 'Подарок', 25, 'common'),
  item('red-rose', 'Red Rose', 'Роза', 25, 'common'),
  item('birthday-cake', 'Birthday Cake', 'Торт', 50, 'rare'),
  item('bouquet', 'Bouquet', 'Букет', 50, 'rare'),
  item('rocket', 'Rocket', 'Ракета', 50, 'rare'),
  item('champagne', 'Champagne', 'Шампанское', 50, 'rare'),
  item('trophy', 'Trophy', 'Кубок', 100, 'rare'),
  item('diamond-ring', 'Diamond Ring', 'Кольцо', 100, 'rare'),
  item('gem', 'Gem', 'Алмаз', 100, 'rare'),

  collectible('lol-pop', 'Lol Pop', 5.42, 'epic'),
  collectible('snow-globe', 'Snow Globe', 9.4, 'epic'),
  collectible('crystal-ball', 'Crystal Ball', 16, 'epic'),
  collectible('eternal-rose', 'Eternal Rose', 32.6, 'epic'),
  collectible('toy-bear', 'Toy Bear', 42, 'epic'),
  collectible('swiss-watch', 'Swiss Watch', 72.9, 'legendary'),
  collectible('perfume-bottle', 'Perfume Bottle', 91.2, 'legendary'),
  collectible('astral-shard', 'Astral Shard', 152.9, 'legendary'),
  collectible('heroic-helmet', 'Heroic Helmet', 199, 'legendary'),
  collectible('precious-peach', 'Precious Peach', 300.5, 'mythic'),
  collectible('durovs-cap', 'Durov’s Cap', 427.4, 'mythic'),
  collectible('heart-locket', 'Heart Locket', 1550, 'mythic'),
  collectible('plush-pepe', 'Plush Pepe', 6760, 'mythic'),
];

/** Ids from earlier prize sets, kept so rows already stored still resolve. */
const legacyItemIds: Record<string, string> = {
  candy: 'stars-3', coffee: 'stars-3', lollipop: 'stars-5', puzzle: 'stars-5', balloon: 'stars-10', umbrella: 'stars-10',
  heart: 'love-heart', teddy: 'teddy-bear', bell: 'teddy-bear', rose: 'red-rose', target: 'red-rose',
  cake: 'birthday-cake', headphones: 'birthday-cake', camera: 'bouquet', 'magic-hat': 'rocket', lightning: 'champagne',
  crystal: 'crystal-ball', ring: 'diamond-ring', key: 'diamond-ring', medal: 'gem', crown: 'eternal-rose',
  'money-bag': 'swiss-watch', 'gold-bar': 'swiss-watch', alien: 'astral-shard', moon: 'astral-shard', star: 'precious-peach',
};

export const itemById = new Map(items.map((i) => [i.id, i]));
for (const [legacy, id] of Object.entries(legacyItemIds)) itemById.set(legacy, itemById.get(id)!);

export interface CaseDef {
  id: string;
  name: Localized;
  image: string;
  accent: string;
  price: number;
  free: boolean;
  drops: { item: Item; weight: number }[];
}

/** Weights are out of 10 000 per case; paid cases return 85–92% of their price on average (checked by tests). */
const defineCase = (
  id: string,
  en: string,
  ru: string,
  accent: string,
  price: number,
  weights: Record<string, number>,
): CaseDef => ({
  id,
  name: { en, ru },
  image: `/art/case-${id}.webp`,
  accent,
  price,
  free: price === 0,
  drops: Object.entries(weights).map(([itemId, weight]) => {
    const found = itemById.get(itemId);
    if (!found) throw new Error(`Unknown item ${itemId} in case ${id}`);
    return { item: found, weight };
  }),
});

export const cases: CaseDef[] = [
  defineCase('daily', 'Daily Drop', 'Подарок дня', '#34D399', 0, {
    'stars-3': 4000, 'stars-5': 3000, 'stars-10': 1500, 'love-heart': 700, 'teddy-bear': 500,
    'gift-box': 150, 'red-rose': 100, 'birthday-cake': 40, trophy: 9, 'lol-pop': 1,
  }),
  defineCase('stardust', 'Stardust', 'Звёздная пыль', '#38BDF8', 25, {
    'stars-5': 880, 'stars-10': 1700, 'love-heart': 2200, 'teddy-bear': 2000, 'gift-box': 1200, 'red-rose': 1000,
    'birthday-cake': 550, rocket: 250, trophy: 100, gem: 60, 'lol-pop': 50, 'snow-globe': 10,
  }),
  defineCase('comet', 'Comet', 'Комета', '#FB923C', 100, {
    'gift-box': 1300, 'red-rose': 1300, 'birthday-cake': 1700, bouquet: 1500, champagne: 1300, trophy: 900,
    'diamond-ring': 700, gem: 600, 'lol-pop': 530, 'snow-globe': 110, 'crystal-ball': 45, 'eternal-rose': 12, 'toy-bear': 3,
  }),
  defineCase('starship', 'Starship', 'Звездолёт', '#A78BFA', 250, {
    'birthday-cake': 1200, rocket: 1300, champagne: 1200, trophy: 1500, 'diamond-ring': 1300, gem: 1200,
    'lol-pop': 1300, 'snow-globe': 600, 'crystal-ball': 280, 'eternal-rose': 80, 'toy-bear': 30, 'swiss-watch': 8,
    'perfume-bottle': 2,
  }),
  defineCase('vault', 'Star Vault', 'Звёздный сейф', '#F472B6', 750, {
    trophy: 1200, 'diamond-ring': 1100, gem: 1050, 'lol-pop': 2870, 'snow-globe': 1700, 'crystal-ball': 1250,
    'eternal-rose': 520, 'toy-bear': 220, 'swiss-watch': 60, 'perfume-bottle': 20, 'astral-shard': 7,
    'heroic-helmet': 2, 'precious-peach': 1,
  }),
  defineCase('supernova', 'Supernova', 'Сверхновая', '#FBBF24', 2500, {
    'lol-pop': 1030, 'snow-globe': 1840, 'crystal-ball': 2500, 'eternal-rose': 2100, 'toy-bear': 1450,
    'swiss-watch': 580, 'perfume-bottle': 300, 'astral-shard': 130, 'heroic-helmet': 50, 'precious-peach': 12,
    'durovs-cap': 6, 'heart-locket': 1, 'plush-pepe': 1,
  }),
];

export const caseById = new Map(cases.map((c) => [c.id, c]));

/** Average return to player as a share of the case price. */
export function rtp(def: CaseDef): number {
  const total = def.drops.reduce((sum, d) => sum + d.weight, 0);
  const expected = def.drops.reduce((sum, d) => sum + d.item.value * d.weight, 0) / total;
  return expected / def.price;
}

export const publicCases: CaseInfo[] = cases.map(({ drops, ...rest }) => {
  const total = drops.reduce((sum, d) => sum + d.weight, 0);
  return {
    ...rest,
    drops: drops
      .map((d) => ({ item: d.item, chance: (d.weight / total) * 100 }))
      .sort((a, b) => b.item.value - a.item.value),
  };
});
