import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { drizzle as drizzlePg } from 'drizzle-orm/node-postgres';
import { migrate as migratePg } from 'drizzle-orm/node-postgres/migrator';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { drizzle as drizzlePglite } from 'drizzle-orm/pglite';
import { migrate as migratePglite } from 'drizzle-orm/pglite/migrator';
import * as schema from './schema';

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

const migrationsFolder = path.resolve(import.meta.dirname, '../drizzle');

/** Connects to Postgres when a URL is given, otherwise to embedded PGlite (in-memory without dataDir). */
export async function createDb(
  opts: { databaseUrl?: string; dataDir?: string } = {},
): Promise<{ db: Db; close: () => Promise<void> }> {
  if (opts.databaseUrl) {
    const db = drizzlePg(opts.databaseUrl, { schema });
    await migratePg(db, { migrationsFolder });
    return { db: db as unknown as Db, close: () => db.$client.end() };
  }
  if (opts.dataDir) fs.mkdirSync(opts.dataDir, { recursive: true });
  const client = new PGlite(opts.dataDir);
  const db = drizzlePglite(client, { schema });
  await migratePglite(db, { migrationsFolder });
  return { db: db as unknown as Db, close: () => client.close() };
}
