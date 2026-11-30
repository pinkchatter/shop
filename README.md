# Stellz

Telegram mini-app for [@StellzStarbot](https://t.me/StellzStarbot): players top up a balance of stars, open cases, and keep or sell what drops.

## What the prototype does

- **Cases** — six cases (one free every 24 hours) with published odds and an animated reel.
- **Upgrade** — stake up to 10 owned items on a more valuable gift. Chance = stake ÷ target value × 90% (`UPGRADE_RETURN` in `packages/shared`), so the house keeps 10% on average. The stake is lost if it fails, and upgrades under a 0.1% chance are not offered.
- **Mines** — a 5×5 field with 3–24 mines and a bet of 5–1,000 stars. Each safe cell raises the multiplier, which is the fair odds × 90% (`MINES_RETURN` in `packages/shared`), so the house keeps 10% on average whenever the player stops. One game pays at most 50,000 stars (`MINES_MAX_WIN`). The mines are placed before the first move by a Fisher–Yates shuffle driven by `HMAC-SHA256(server seed, "client seed:nonce:mines:i")`, and the seed cannot be revealed while a game is running.
- **Provably fair** — every drop is `HMAC-SHA256(server seed, "client seed:nonce")`; the server seed's hash is shown up front and the seed is revealed on rotation.
- **Balance** — top-ups with Telegram Stars and with Crypto Bot (@send), an append-only ledger, and transaction history.
- **Inventory** — drops are stored per player and can be sold for stars.
- **Earning** — daily free case, promo codes, and a referral link paying 5% of friends' top-ups.
- **Live feed** — real recent drops only.
- **Languages** — Russian and English, chosen from the Telegram profile.

## Run locally

```sh
pnpm install
pnpm dev
```

Open http://localhost:5173. With no `BOT_TOKEN` the API runs in **dev mode**: Telegram login is bypassed, a "Demo top-up" button appears, and the promo code `STELLZ` works. Dev mode switches itself off as soon as `BOT_TOKEN` is set or `NODE_ENV=production`.

```sh
pnpm test        # API tests
pnpm typecheck
```

## Connect the real bot

The bot is a program that has to keep running on a server with a public https address; Telegram does not host it. Any VPS or Node hosting works. It needs Node.js 22 or newer (tested on 24) and pnpm.

1. Copy `.env.example` to `.env` and set `BOT_TOKEN` (from @BotFather) and `WEBAPP_URL` (the public https address of the app).
2. For crypto payments, create an app in @send → Crypto Pay, set `CRYPTO_PAY_TOKEN`, and point its webhook at `<WEBAPP_URL>/api/webhooks/cryptopay`.
3. `pnpm build && pnpm start` — one Node process serves the API and the built mini-app, and runs the bot with long polling.

Set `DATABASE_URL` to use Postgres; otherwise data lives in an embedded database under `data/`.

## Layout

- `apps/api` — Fastify API, grammY bot, Drizzle schema and migrations. Cases and odds are defined in `src/catalog.ts`.
- `apps/web` — React + Vite + Tailwind mini-app.
- `packages/shared` — types shared by both.

## Prizes and prices

Prizes are real Telegram gifts, valued in Stars. Prize values and case odds follow the gift market on their own; nothing has to be edited by hand.

- **Regular gifts** (Love Heart … Gem) keep the fixed price Telegram sells them for: 15, 25, 50 or 100 Stars.
- **Collectible gifts** (Lol Pop … Plush Pepe) are valued at their cheapest listing in TON, converted to Stars at the live TON rate and $0.013 per Star, which is what Telegram pays a bot owner.

Every `PRICE_REFRESH_MINUTES` (30 by default) the server reads:

| Data | Source |
|---|---|
| Cross-market floors | [Sales Tracker](https://salestracker.tg/gifts) (an HTML page, it has no public API) |
| Fragment floors, to confirm them | [TG Gifts daily file](https://tggifts.com/data/floors-daily.json), CC BY 4.0 |
| TON rate | tonapi.io and CoinGecko |

**How a price is accepted** (`apps/api/src/market.ts`). A price both sources agree on is taken as is. A price only one source reports, or the two disagree on, moves at most 25% per refresh, so one broken or manipulated listing cannot reprice a gift in one go. Moves under 1% are ignored. If every source is down, the last known prices stay in force and a warning is logged; they survive a restart because every version is stored in the `catalog_versions` table.

**How cases follow** (`apps/api/src/balance.ts`, `apps/api/src/catalog.ts`). After every price change each case is rebuilt:

- A paid case holds prizes worth 0.12× to 30× its price, so a gift that gets too expensive for a case leaves it and stays only in the dearer ones. The top case has no upper limit.
- The odds are solved so the case returns 88% of its price on average. If no mix lands between 85% and 92%, the case closes instead of running at the wrong odds.
- The free daily case pays out 7 Stars on average whatever the market does.

Three more rules protect the balance:

- A won prize keeps the value it had when it was won. Selling it later credits that value, not the current market price.
- The mini-app sends the version of the odds it is showing; if they changed in the meantime the opening is refused and the new odds are shown first.
- Every opening records the version of the odds it used, and `GET /api/odds/:version` returns them, so old rolls stay verifiable.

`pnpm -r test` replays 400 random markets (each gift up to 20× cheaper or dearer, TON up to 5× either way) and fails if any case leaves its payout limits.

## Artwork

- `apps/web/public/gifts` — Telegram gift artwork, which belongs to Telegram and is not openly licensed. The files were downloaded from the [@GiftChanges](https://t.me/GiftChanges) API, whose terms require a credit visible to users; it is shown at the bottom of the Profile screen.
- `apps/web/public/art` — case covers and interface art from [3dicons](https://3dicons.co) by Vijay Verma, released under CC0.
