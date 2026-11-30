import type { CaseInfo, Item, Localized, Rarity } from '@stellz/shared';

const item = (id: string, en: string, ru: string, value: number, rarity: Rarity): Item => ({
  id,
  name: { en, ru },
  image: `/emoji/${id}.png`,
  value,
  rarity,
});

export const items: Item[] = [
  item('candy', 'Candy', 'Конфета', 3, 'common'),
  item('lollipop', 'Lollipop', 'Леденец', 6, 'common'),
  item('balloon', 'Balloon', 'Шарик', 10, 'common'),
  item('heart', 'Heart', 'Сердце', 15, 'common'),
  item('teddy', 'Teddy Bear', 'Мишка', 20, 'common'),
  item('rose', 'Rose', 'Роза', 25, 'rare'),
  item('cake', 'Cake', 'Торт', 50, 'rare'),
  item('bouquet', 'Bouquet', 'Букет', 75, 'rare'),
  item('rocket', 'Rocket', 'Ракета', 100, 'rare'),
  item('champagne', 'Champagne', 'Шампанское', 150, 'epic'),
  item('crystal', 'Crystal Ball', 'Магический шар', 250, 'epic'),
  item('trophy', 'Trophy', 'Кубок', 400, 'epic'),
  item('ring', 'Ring', 'Кольцо', 600, 'legendary'),
  item('gem', 'Diamond', 'Алмаз', 1000, 'legendary'),
  item('crown', 'Crown', 'Корона', 2500, 'legendary'),
  item('money-bag', 'Treasure', 'Сокровище', 5000, 'mythic'),
  item('alien', 'Alien', 'Пришелец', 10000, 'mythic'),
  item('star', 'Stellz Star', 'Звезда Stellz', 25000, 'mythic'),
];

export const itemById = new Map(items.map((i) => [i.id, i]));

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
  image: string,
  accent: string,
  price: number,
  weights: Record<string, number>,
): CaseDef => ({
  id,
  name: { en, ru },
  image: `/emoji/${image}.png`,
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
  defineCase('daily', 'Daily Drop', 'Подарок дня', 'gift', '#34D399', 0, {
    candy: 3500, lollipop: 2800, balloon: 1800, heart: 1000, teddy: 500,
    rose: 250, cake: 100, rocket: 40, crystal: 10,
  }),
  defineCase('stardust', 'Stardust', 'Звёздная пыль', 'dizzy', '#38BDF8', 25, {
    lollipop: 1900, balloon: 2200, heart: 2000, teddy: 1500, rose: 900, cake: 900,
    bouquet: 280, rocket: 250, champagne: 50, crystal: 15, trophy: 5,
  }),
  defineCase('comet', 'Comet', 'Комета', 'comet', '#FB923C', 100, {
    heart: 1000, rose: 1700, cake: 2400, bouquet: 1700, rocket: 1100, champagne: 1200,
    crystal: 650, trophy: 150, ring: 70, gem: 25, crown: 5,
  }),
  defineCase('ufo', 'UFO', 'НЛО', 'ufo', '#A78BFA', 250, {
    cake: 1000, bouquet: 1500, rocket: 2200, champagne: 1900, crystal: 1300, trophy: 1200,
    ring: 650, gem: 180, crown: 55, 'money-bag': 15,
  }),
  defineCase('saturn', 'Saturn', 'Сатурн', 'planet', '#F472B6', 750, {
    champagne: 1300, crystal: 2200, trophy: 2400, ring: 1900, gem: 1500, crown: 550,
    'money-bag': 120, alien: 30,
  }),
  defineCase('supernova', 'Supernova', 'Сверхновая', 'glowing-star', '#FBBF24', 2500, {
    ring: 2070, gem: 3300, crown: 3200, 'money-bag': 1100, alien: 280, star: 50,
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
