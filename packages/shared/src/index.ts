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
  /** Every prize at its current value, cheapest first. */
  items: Item[];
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

/** Share of the staked value an upgrade returns on average; the rest is the house margin. */
export const UPGRADE_RETURN = 0.9;
/** Upgrades less likely than this are not offered. */
export const UPGRADE_MIN_CHANCE = 0.001;
export const UPGRADE_MAX_ITEMS = 10;

/**
 * Probability that staking `stake` stars' worth of items wins a prize worth `target`,
 * or null when that upgrade is not allowed.
 */
export function upgradeChance(stake: number, target: number): number | null {
  if (!(stake > 0) || !(target > stake)) return null;
  const chance = (stake / target) * UPGRADE_RETURN;
  return chance >= UPGRADE_MIN_CHANCE ? chance : null;
}

export interface UpgradeResult {
  won: boolean;
  /** Probability the upgrade had, 0 to 1. It won when proof.roll is below it. */
  chance: number;
  /** Total value of the items given up. */
  stake: number;
  target: Item;
  /** Inventory entry of the prize, null when the upgrade failed. */
  inventoryId: number | null;
  proof: FairnessProof;
  oddsVersion: string;
}
