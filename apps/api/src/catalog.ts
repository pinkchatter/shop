import type { CaseInfo, Item, Localized, Rarity } from '@stellz/shared';

const item = (id: string, en: string, ru: string, value: number, rarity: Rarity): Item => ({
  id,
  name: { en, ru },
  image: `/art/${id}.webp`,
  value,
  rarity,
});

export const items: Item[] = [
  item('coffee', 'Coffee', 'Кофе', 3, 'common'),
  item('puzzle', 'Puzzle', 'Пазл', 6, 'common'),
  item('umbrella', 'Umbrella', 'Зонт', 10, 'common'),
  item('heart', 'Heart', 'Сердце', 15, 'common'),
  item('bell', 'Bell', 'Колокольчик', 20, 'common'),
  item('target', 'Bullseye', 'Мишень', 25, 'rare'),
  item('headphones', 'Headphones', 'Наушники', 50, 'rare'),
  item('camera', 'Camera', 'Камера', 75, 'rare'),
  item('magic-hat', 'Magic Hat', 'Шляпа фокусника', 100, 'rare'),
  item('lightning', 'Lightning', 'Молния', 150, 'epic'),
  item('crystal', 'Crystal Ball', 'Магический шар', 250, 'epic'),
  item('trophy', 'Trophy', 'Кубок', 400, 'epic'),
  item('key', 'Golden Key', 'Золотой ключ', 600, 'legendary'),
  item('medal', 'Medal', 'Медаль', 1000, 'legendary'),
  item('crown', 'Crown', 'Корона', 2500, 'legendary'),
  item('gold-bar', 'Gold Bar', 'Золотой слиток', 5000, 'mythic'),
  item('moon', 'Golden Moon', 'Золотая луна', 10000, 'mythic'),
  item('star', 'Stellz Star', 'Звезда Stellz', 25000, 'mythic'),
];

/** Ids used before the artwork refresh, kept so rows already stored still resolve. */
const legacyItemIds: Record<string, string> = {
  candy: 'coffee', lollipop: 'puzzle', balloon: 'umbrella', teddy: 'bell', rose: 'target',
  cake: 'headphones', bouquet: 'camera', rocket: 'magic-hat', champagne: 'lightning',
  ring: 'key', gem: 'medal', 'money-bag': 'gold-bar', alien: 'moon',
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
    coffee: 3500, puzzle: 2800, umbrella: 1800, heart: 1000, bell: 500,
    target: 250, headphones: 100, 'magic-hat': 40, crystal: 10,
  }),
  defineCase('stardust', 'Stardust', 'Звёздная пыль', '#38BDF8', 25, {
    puzzle: 1900, umbrella: 2200, heart: 2000, bell: 1500, target: 900, headphones: 900,
    camera: 280, 'magic-hat': 250, lightning: 50, crystal: 15, trophy: 5,
  }),
  defineCase('comet', 'Comet', 'Комета', '#FB923C', 100, {
    heart: 1000, target: 1700, headphones: 2400, camera: 1700, 'magic-hat': 1100, lightning: 1200,
    crystal: 650, trophy: 150, key: 70, medal: 25, crown: 5,
  }),
  defineCase('starship', 'Starship', 'Звездолёт', '#A78BFA', 250, {
    headphones: 1000, camera: 1500, 'magic-hat': 2200, lightning: 1900, crystal: 1300, trophy: 1200,
    key: 650, medal: 180, crown: 55, 'gold-bar': 15,
  }),
  defineCase('vault', 'Star Vault', 'Звёздный сейф', '#F472B6', 750, {
    lightning: 1300, crystal: 2200, trophy: 2400, key: 1900, medal: 1500, crown: 550,
    'gold-bar': 120, moon: 30,
  }),
  defineCase('supernova', 'Supernova', 'Сверхновая', '#FBBF24', 2500, {
    key: 2070, medal: 3300, crown: 3200, 'gold-bar': 1100, moon: 280, star: 50,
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
