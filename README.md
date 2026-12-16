# pOS v1.0.0

The property operating system: rent, tenants, UPI payments, repairs and receipts for property owners, staff and tenants in India. Public launch: 1 January 2027.

React 19 + Vite 8 front end, a Hono API, Postgres (Supabase) with Drizzle, installable as a PWA. It runs on Cloudflare Pages and also on plain Node.js (Termux, a laptop or a VPS).

## Develop

Needs Node.js 24 or newer (`.nvmrc` pins 26).

```sh
npm ci
cp .env.example .dev.vars      # fill in the Supabase values
npm run db:migrate             # apply migrations to DATABASE_URL_UNPOOLED
npm run dev:api                # builds, then serves Pages + API on :8787
npm run dev                    # Vite on :5173, proxying /api to :8787
npm run typecheck && npm test
```

See CONTRIBUTING.md for the code layout and conventions.

## Deploy to Cloudflare Pages

Pushing to `main` runs `.github/workflows/ci.yml`: format check, typecheck, tests, build, then database migrations, Pages deploy and the Cron Worker deploy.

One-time setup:

1. In GitHub, **Settings, Secrets and variables, Actions**:
   - Secrets: `CLOUDFLARE_API_TOKEN` (Pages and Workers edit), `CLOUDFLARE_ACCOUNT_ID`, `DATABASE_URL_UNPOOLED` (Supabase direct or session-pooler URL, port 5432).
   - Variable: `APP_URL` (the public address, e.g. `https://pos-live.pages.dev` or your custom domain).
2. The first run creates the Pages project `pos-live`. Then in Cloudflare, **Workers & Pages, pos-live, Settings, Variables and Secrets**, add (see `.env.example` for the full list):
   - Required: `DATABASE_URL` (Supabase pooled URL), `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SIGNING_SECRET`, `CRON_SECRET`, `APP_URL`.
   - Optional: `VAPID_*` (push), `CF_AI_GATEWAY` / `AI_*` (receipt and meter scanning), `VITE_CONTACT_EMAIL`.
   - Optional: a Hyperdrive binding named `HYPERDRIVE` for faster database connections.
3. Give the Cron Worker its secret: `npx wrangler secret put CRON_SECRET -c cron/wrangler.jsonc` (same value as Pages). It calls `/api/cron/daily` at 00:30 UTC. Set `APP_URL` in `cron/wrangler.jsonc` if you use a custom domain.
4. Supabase, **Authentication, URL Configuration**: set the site URL to `APP_URL` and add `APP_URL/**` as a redirect URL.

Manual deploy: `npm run deploy` (Pages) and `npm run deploy:cron`.

## Run on Node (Termux, VPS)

```sh
npm run build
npm start                 # node server/node/index.ts, serves dist/ and /api on :8787
npm run start:migrate     # same, applying migrations first
```

`npm run package:termux` writes a self-contained folder to `release/pos-v1.0.0-termux/` (single bundled `server.mjs`, the built app, migrations, `start.sh`, a Termux guide). It needs only Node on the device.

Local demo mode, with no Supabase at all: `npm start -- --local` (or `./start.sh --local` in the Termux folder). It runs a private PGlite database and a stand-in for Supabase Auth, both kept in `data/`, and ignores any real database settings. Delete `data/` (or run `./start.sh --reset`) to start over. Never use it for real tenants' data.

Node-only settings: `LOCAL_MODE`, `DATA_DIR`, `PORT`, `HOST`, `TRUST_PROXY`, `TLS_KEY`, `TLS_CERT`, `DAILY_CRON`, `MIGRATE`, `STATIC_DIR`, `MIGRATIONS_DIR`. Run the daily cycle in one place only, either the Cloudflare Cron Worker or the Node server.
