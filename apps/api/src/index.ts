import path from 'node:path';
import { buildApp } from './app';
import { createBot } from './bot';
import { loadConfig, repoRoot } from './config';
import { createCryptoPay } from './cryptopay';
import { createDb } from './db';
import { createMarket } from './market';
import { promoCodes } from './schema';

try {
  process.loadEnvFile(path.join(repoRoot, '.env'));
} catch {
  // No .env file: configuration comes from the environment alone.
}

const config = loadConfig(process.env);
const { db, close: closeDb } = await createDb({ databaseUrl: config.databaseUrl, dataDir: config.dataDir });

const telegram = config.botToken ? createBot(config, db) : undefined;
const crypto = config.cryptoPayToken
  ? createCryptoPay(config.cryptoPayToken, { testnet: config.cryptoPayTestnet, starsPerUsd: config.starsPerUsd })
  : undefined;

if (config.devMode) {
  await db.insert(promoCodes).values({ code: 'STELLZ', amount: 100, maxUses: 1_000_000 }).onConflictDoNothing();
}

const market = createMarket({ db });
await market.load();

const app = await buildApp({
  db,
  config,
  market,
  stars: telegram?.stars,
  crypto,
  webDist: path.join(repoRoot, 'apps/web/dist'),
});
await app.listen({ port: config.port, host: '0.0.0.0' });
if (config.devMode) app.log.warn('DEV MODE: no BOT_TOKEN set, Telegram auth is bypassed and demo top-ups are enabled');
if (config.priceRefreshMinutes > 0) market.start(config.priceRefreshMinutes * 60_000);
await telegram?.start();

// The embedded database must be closed cleanly, or the next start has to recover its files.
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, async () => {
    market.stop();
    await app.close();
    await closeDb();
    process.exit(0);
  });
}
