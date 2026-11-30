import path from 'node:path';

export const repoRoot = path.resolve(import.meta.dirname, '../../..');

export function loadConfig(env: Record<string, string | undefined>) {
  const botToken = env.BOT_TOKEN ?? '';
  return {
    port: Number(env.PORT ?? 3000),
    botToken,
    botUsername: env.BOT_USERNAME ?? 'StellzStarbot',
    /** Public https URL of the mini-app, used for the bot's Play button. */
    webAppUrl: env.WEBAPP_URL ?? '',
    /** Postgres connection string; an embedded PGlite database in dataDir is used when empty. */
    databaseUrl: env.DATABASE_URL ?? '',
    dataDir: env.DATA_DIR ?? path.join(repoRoot, 'data/pglite'),
    cryptoPayToken: env.CRYPTO_PAY_TOKEN ?? '',
    cryptoPayTestnet: env.CRYPTO_PAY_TESTNET === 'true',
    starsPerUsd: Number(env.STARS_PER_USD ?? 65),
    /** How often gift prices are re-read from the market; 0 freezes them at the last known values. */
    priceRefreshMinutes: Number(env.PRICE_REFRESH_MINUTES ?? 30),
    /** Without a bot token there is no way to verify Telegram users, so only local development may run that way. */
    devMode: !botToken && env.NODE_ENV !== 'production',
  };
}

export type Config = ReturnType<typeof loadConfig>;
