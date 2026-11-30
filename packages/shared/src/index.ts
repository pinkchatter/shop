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
  | 'referral'
  | 'mines_bet'
  | 'mines_win';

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

export const MINES_CELLS = 25;
export const MINES_MIN = 3;
export const MINES_MAX = 24;
/** Share of the bet Mines returns on average, whenever the player stops; the rest is the house margin. */
export const MINES_RETURN = 0.9;
export const MINES_MIN_BET = 5;
export const MINES_MAX_BET = 1000;
/** Most one game can pay. A game pays out by itself once another cell would go past it. */
export const MINES_MAX_WIN = 50_000;

/** Payout multiplier after `safe` cells were opened on a field with `mines` mines: the fair odds times MINES_RETURN. */
export function minesMultiplier(mines: number, safe: number): number {
  let fair = 1;
  for (let i = 0; i < safe; i++) fair *= (MINES_CELLS - i) / (MINES_CELLS - mines - i);
  return fair * MINES_RETURN;
}

/** Stars a game pays when cashed out after `safe` opened cells. */
export const minesPayout = (bet: number, mines: number, safe: number) =>
  safe > 0 ? Math.floor(bet * minesMultiplier(mines, safe) + 1e-9) : 0;

/** Whether one more cell may be opened: a safe one is left and its payout stays within the maximum win. */
export const minesCanOpen = (bet: number, mines: number, safe: number) =>
  safe < MINES_CELLS - mines && minesPayout(bet, mines, safe + 1) <= MINES_MAX_WIN;

export interface MinesGame {
  id: number;
  bet: number;
  mines: number;
  status: 'active' | 'won' | 'lost';
  /** Safe cells opened so far, in order. Cells are numbered 0–24, row by row. */
  revealed: number[];
  /** Multiplier of the opened cells. */
  multiplier: number;
  /** What cashing out pays now, or what the finished game paid. */
  payout: number;
  /** Where the mines were; null until the game is over. */
  minesAt: number[] | null;
  /** The mine that ended the game. */
  hit: number | null;
  proof: Omit<FairnessProof, 'roll'>;
}

export interface MinesMove {
  game: MinesGame;
  balance: number;
}
