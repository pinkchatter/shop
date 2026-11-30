import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import type { Prices, StoredCase } from './catalog';

const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();
const userId = () => bigint('user_id', { mode: 'number' }).notNull();

export const users = pgTable(
  'users',
  {
    /** Telegram user id. */
    id: bigint('id', { mode: 'number' }).primaryKey(),
    name: text('name').notNull(),
    username: text('username'),
    photoUrl: text('photo_url'),
    balance: integer('balance').notNull().default(0),
    referrerId: bigint('referrer_id', { mode: 'number' }),
    serverSeed: text('server_seed').notNull(),
    clientSeed: text('client_seed').notNull(),
    nonce: integer('nonce').notNull().default(0),
    lastFreeAt: timestamp('last_free_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index('users_referrer_idx').on(t.referrerId)],
);

/** Append-only ledger: every balance change has exactly one row here. */
export const transactions = pgTable(
  'transactions',
  {
    id: serial('id').primaryKey(),
    userId: userId(),
    amount: integer('amount').notNull(),
    type: text('type').notNull(),
    balanceAfter: integer('balance_after').notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('transactions_user_idx').on(t.userId, t.id)],
);

export const openings = pgTable(
  'openings',
  {
    id: serial('id').primaryKey(),
    userId: userId(),
    caseId: text('case_id').notNull(),
    itemId: text('item_id').notNull(),
    price: integer('price').notNull(),
    value: integer('value').notNull(),
    /** The odds in force when the case was opened; null for openings made before odds were versioned. */
    catalogVersion: text('catalog_version'),
    serverSeedHash: text('server_seed_hash').notNull(),
    clientSeed: text('client_seed').notNull(),
    nonce: integer('nonce').notNull(),
    roll: doublePrecision('roll').notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('openings_user_idx').on(t.userId, t.id)],
);

/** Every set of prices and odds that has been live, newest last. */
export const catalogVersions = pgTable(
  'catalog_versions',
  {
    id: serial('id').primaryKey(),
    version: text('version').notNull(),
    prices: jsonb('prices').$type<Prices>().notNull(),
    cases: jsonb('cases').$type<StoredCase[]>().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('catalog_versions_version_idx').on(t.version)],
);

export const inventory = pgTable(
  'inventory',
  {
    id: serial('id').primaryKey(),
    userId: userId(),
    itemId: text('item_id').notNull(),
    value: integer('value').notNull(),
    status: text('status', { enum: ['owned', 'sold', 'upgraded'] }).notNull().default('owned'),
    /** How the item was won: exactly one of the two is set. */
    openingId: integer('opening_id'),
    upgradeId: integer('upgrade_id'),
    createdAt: createdAt(),
  },
  (t) => [index('inventory_user_idx').on(t.userId, t.status)],
);

export const upgrades = pgTable(
  'upgrades',
  {
    id: serial('id').primaryKey(),
    userId: userId(),
    /** Inventory rows given up. */
    inventoryIds: jsonb('inventory_ids').$type<number[]>().notNull(),
    stake: integer('stake').notNull(),
    targetItemId: text('target_item_id').notNull(),
    targetValue: integer('target_value').notNull(),
    chance: doublePrecision('chance').notNull(),
    won: boolean('won').notNull(),
    catalogVersion: text('catalog_version').notNull(),
    serverSeedHash: text('server_seed_hash').notNull(),
    clientSeed: text('client_seed').notNull(),
    nonce: integer('nonce').notNull(),
    roll: doublePrecision('roll').notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('upgrades_user_idx').on(t.userId, t.id)],
);

export const minesGames = pgTable(
  'mines_games',
  {
    id: serial('id').primaryKey(),
    userId: userId(),
    bet: integer('bet').notNull(),
    mines: integer('mines').notNull(),
    /** Cells holding a mine. Never sent to the player while the game is active. */
    minesAt: jsonb('mines_at').$type<number[]>().notNull(),
    /** Safe cells opened so far, in order. */
    revealed: jsonb('revealed').$type<number[]>().notNull().default([]),
    /** The mine that ended the game. */
    hit: integer('hit'),
    status: text('status', { enum: ['active', 'won', 'lost'] }).notNull().default('active'),
    payout: integer('payout').notNull().default(0),
    serverSeedHash: text('server_seed_hash').notNull(),
    clientSeed: text('client_seed').notNull(),
    nonce: integer('nonce').notNull(),
    createdAt: createdAt(),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
  },
  (t) => [
    index('mines_games_user_idx').on(t.userId, t.id),
    // One unfinished game per player.
    uniqueIndex('mines_games_active_idx').on(t.userId).where(sql`${t.status} = 'active'`),
  ],
);

export const payments = pgTable('payments', {
  id: serial('id').primaryKey(),
  userId: userId(),
  provider: text('provider', { enum: ['stars', 'crypto'] }).notNull(),
  /** Stars to credit once paid. */
  amount: integer('amount').notNull(),
  status: text('status', { enum: ['pending', 'paid'] }).notNull().default('pending'),
  /** Crypto Pay invoice id, or the Telegram charge id needed to refund a Stars payment. */
  externalId: text('external_id'),
  createdAt: createdAt(),
  paidAt: timestamp('paid_at', { withTimezone: true }),
});

export const promoCodes = pgTable('promo_codes', {
  code: text('code').primaryKey(),
  amount: integer('amount').notNull(),
  maxUses: integer('max_uses').notNull(),
  uses: integer('uses').notNull().default(0),
});

export const promoRedemptions = pgTable(
  'promo_redemptions',
  {
    code: text('code').notNull(),
    userId: userId(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.code, t.userId] })],
);

/** Server seeds revealed after rotation, so past rolls can be verified. */
export const seedHistory = pgTable('seed_history', {
  id: serial('id').primaryKey(),
  userId: userId(),
  serverSeed: text('server_seed').notNull(),
  serverSeedHash: text('server_seed_hash').notNull(),
  clientSeed: text('client_seed').notNull(),
  nonce: integer('nonce').notNull(),
  createdAt: createdAt(),
});
