# Stellz

Telegram mini-app for [@StellzStarbot](https://t.me/StellzStarbot): players top up a balance of stars, open cases, and keep or sell what drops.

## What the prototype does

- **Cases** — six cases (one free every 24 hours) with published odds and an animated reel.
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

1. Copy `.env.example` to `.env` and set `BOT_TOKEN` (from @BotFather) and `WEBAPP_URL` (the public https address of the app).
2. For crypto payments, create an app in @send → Crypto Pay, set `CRYPTO_PAY_TOKEN`, and point its webhook at `<WEBAPP_URL>/api/webhooks/cryptopay`.
3. `pnpm build && pnpm start` — one Node process serves the API and the built mini-app, and runs the bot with long polling.

Set `DATABASE_URL` to use Postgres; otherwise data lives in an embedded database under `data/`.

## Layout

- `apps/api` — Fastify API, grammY bot, Drizzle schema and migrations. Cases and odds are defined in `src/catalog.ts`.
- `apps/web` — React + Vite + Tailwind mini-app.
- `packages/shared` — types shared by both.

## Prizes and prices

Prizes are real Telegram gifts, valued in Stars. The numbers in `apps/api/src/catalog.ts` are a snapshot taken on 30 November 2026 and do not update themselves.

- **Regular gifts** (Love Heart … Gem) use the fixed price Telegram sells them for: 15, 25, 50 or 100 Stars.
- **Collectible gifts** (Lol Pop … Plush Pepe) use the cheapest listing across marketplaces in TON, as reported by [Sales Tracker](https://salestracker.tg/gifts) and cross-checked against Fragment floors on [TG Gifts](https://tggifts.com/floors). TON is converted to Stars at 1 TON = $0.957 and 1 Star = $0.013, the rate Telegram pays a bot owner per Star.

To refresh, edit the `market` rates and the TON floors in the catalog, then run `pnpm -r test`: it fails if any paid case's average return leaves the 85–92% band, which means the odds need retuning.

## Artwork

- `apps/web/public/gifts` — Telegram gift artwork, which belongs to Telegram and is not openly licensed. The files were downloaded from the [@GiftChanges](https://t.me/GiftChanges) API, whose terms require a credit visible to users; it is shown at the bottom of the Profile screen.
- `apps/web/public/art` — case covers and interface art from [3dicons](https://3dicons.co) by Vijay Verma, released under CC0.
