export type Rarity = 'common' | 'rare' | 'epic' | 'legendary' | 'mythic';
export type Lang = 'en' | 'ru';
export type Localized = Record<Lang, string>;

export interface Item {
  id: string;
  name: Localized;
  image: string;
  /** Sell price in stars. */
  value: number;
  rarity: Rarity;
}

export interface CaseDrop {
  item: Item;
  /** Probability in percent. */
  chance: number;
}

export interface CaseInfo {
  id: string;
  name: Localized;
  image: string;
  accent: string;
  price: number;
  free: boolean;
  drops: CaseDrop[];
}

export interface CatalogInfo {
  /** Identifies this exact set of prize values and odds; sent back when opening a case. */
  version: string;
  /** ISO time the market prices were last read. */
  pricesAt: string;
  cases: CaseInfo[];
}

export interface Me {
  id: number;
  name: string;
  username: string | null;
  photoUrl: string | null;
  balance: number;
  /** ISO time when the free case unlocks, null when it is available now. */
  freeCaseAt: string | null;
  referrals: number;
  botUsername: string;
  devMode: boolean;
  payments: { stars: boolean; crypto: boolean; starsPerUsd: number };
}

export interface FairnessProof {
  serverSeedHash: string;
  clientSeed: string;
  nonce: number;
  roll: number;
}

export interface OpenResult {
  openingId: number;
  inventoryId: number;
  item: Item;
  balance: number;
  freeCaseAt: string | null;
  proof: FairnessProof;
  /** Version of the odds the drop was drawn from; they can be fetched from /api/odds/:version. */
  oddsVersion: string;
}

export interface InventoryEntry {
  id: number;
  item: Item;
  createdAt: string;
}

export interface FeedEntry {
  id: number;
  user: string;
  photoUrl: string | null;
  caseId: string;
  item: Item;
}

export interface Fairness {
  serverSeedHash: string;
  clientSeed: string;
  nonce: number;
}

export interface RevealedSeed extends Fairness {
  serverSeed: string;
}

export type TxType =
  | 'topup_stars'
  | 'topup_crypto'
  | 'topup_dev'
  | 'case_open'
  | 'item_sell'
  | 'promo'
  | 'referral';

export interface HistoryEntry {
  id: number;
  type: TxType;
  amount: number;
  createdAt: string;
}

export const TOPUP_PACKS = [50, 100, 250, 500, 1000, 2500] as const;
export const TOPUP_MIN = 10;
export const TOPUP_MAX = 100_000;
export const FREE_CASE_COOLDOWN_MS = 24 * 60 * 60 * 1000;
export const REFERRAL_RATE = 0.05;
