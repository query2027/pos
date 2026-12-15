# pOS

pOS is a property operations system for owners, staff, and tenants. It manages
properties, leases, rent, collections, maintenance requests, receipts,
documents, and role-based workflows from one responsive application.

The project ships as:

- a React 19 and Vite web application;
- a Hono API backed by PostgreSQL and Supabase;
- a Cloudflare Pages deployment with a scheduled Worker;
- a plain Node.js server for laptops, VPS hosts, and Termux;
- two Android packages: a native Kotlin/Compose app and a Trusted Web Activity.

## Features

- Owner, staff, and tenant roles with server-enforced permissions.
- Property, unit, lease, rent, charge, payment, and settlement workflows.
- UPI payment links, QR codes, payment claims, and receipt generation.
- Maintenance requests, follow-ups, notifications, and operational reports.
- PDF documents, exports, backups, and document sharing.
- Optional AI-assisted receipt, meter, expense, and bill scanning.
- Installable PWA, offline outbox, push notifications, and Android links.
- Local demo mode with an isolated PGlite database and development auth.

## Technology

| Area | Technology |
| --- | --- |
| Web client | React 19, React Router, Vite 8, TypeScript |
| API | Hono, Node.js, Cloudflare Pages Functions |
| Database | PostgreSQL, Supabase, Drizzle ORM |
| Local database | PGlite |
| Android | Kotlin, Jetpack Compose, AndroidX, Gradle |
| Testing | Node test runner, PGlite integration tests |
| Deployment | Cloudflare Pages, Workers, Node.js |

## Requirements

- Node.js 24 or newer (`.nvmrc` currently pins Node 26).
- npm 11 or newer.
- A Supabase project and PostgreSQL database for production.
- JDK 25 and Android SDK 37.2 with build-tools 37.0.0 for Android builds.

## Configuration

Copy `.env.example` to `.dev.vars` for local development or to `.env` for the
Node server. Never commit either file.

```sh
cp .env.example .dev.vars
```

The supplied deployment credentials belong in the local environment only. Use
the following variables for a normal production deployment:

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Pooled PostgreSQL connection string |
| `DATABASE_URL_UNPOOLED` | Direct PostgreSQL URL used for migrations |
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_ANON_KEY` | Browser-safe Supabase anonymous key |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only Supabase service role key |
| `SUPABASE_STORAGE_BUCKET` | Storage bucket for uploads |
| `APP_URL` | Public HTTPS application origin |
| `SIGNING_SECRET` | Server-side signing key |
| `CRON_SECRET` | Authorization for scheduled operations |
| `SIGNUPS` | Signup policy (`open`, `invite`, or `closed`) |

Optional groups configure push notifications, AI providers, database pooling,
HTTP/TLS serving, and Android app association. See `.env.example` for all
supported variables and safe defaults.

The service role key, database URL, signing secret, cron secret, and AI keys
must remain server-side. The browser receives only `VITE_*` variables.

## Local development

Install dependencies and run the checks:

```sh
npm ci
npm run format:check
npm run typecheck
npm test
```

For a real Supabase-backed environment:

```sh
npm run db:migrate
npm run dev:api
```

In another terminal, start the Vite frontend:

```sh
npm run dev
```

The frontend uses `http://localhost:5173`; the API runs on
`http://localhost:8787`.

### Local demo mode

Local demo mode requires no external services:

```sh
npm run build
LOCAL_MODE=1 DATA_DIR=./data npm start
```

It creates an isolated PGlite database and local development authentication in
`data/`. It never contacts Supabase. Use demo data only; delete `data/` to reset
the environment.

## Build and test

```sh
npm run build
npm run typecheck
npm test
npm run format:check
```

The test suite covers pure domain logic, API behavior, Android link handling,
PDF generation, and database-backed flows. `npm run build` writes the production
web application to `dist/`.

## Run with Node.js

```sh
npm run build
npm start
```

Use `npm run start:migrate` to apply migrations before starting. The server
reads `.env`, then `.dev.vars`, and accepts the following runtime controls:

- `PORT`, `HOST`, and `TRUST_PROXY`
- `TLS_KEY` and `TLS_CERT`
- `MIGRATE` and `MIGRATIONS_DIR`
- `STATIC_DIR`
- `LOCAL_MODE` and `DATA_DIR`
- `DAILY_CRON`

Run only one daily scheduler for a database: either the Cloudflare Cron Worker
or the Node.js server.

## Cloudflare deployment

The CI workflow validates formatting, types, tests, and the production build.
On a push to `main`, it can migrate the database, deploy Pages, and deploy the
Cron Worker.

Configure these GitHub Actions secrets:

- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`
- `DATABASE_URL_UNPOOLED`

Configure the `APP_URL` repository variable. Configure the runtime variables
listed above in the Cloudflare Pages project and provide the same
`CRON_SECRET` to the Worker.

Manual deployment:

```sh
npm run deploy
npm run deploy:cron
```

In Supabase Authentication, set the site URL to `APP_URL` and add
`APP_URL/**` to the allowed redirect URLs.

## Android

The Android project contains:

- `android/app`: native Kotlin/Compose application.
- `android/web`: Trusted Web Activity for the deployed web application.

Build both debug packages from the repository root:

```sh
cd android
./gradlew :app:assembleDebug :web:assembleDebug --no-daemon
```

The native debug build connects to `http://10.0.2.2:8787` by default. Use
`-PposDebugBackendUrl=http://127.0.0.1:8787` with ADB reverse for a USB device.
See [android/README.md](android/README.md) for release signing, app
association, and validation.

## Project layout

```text
src/             React application and role-specific screens
server/          Hono API, domain logic, database, and Node runtime
shared/          Code shared by the browser and server
cron/            Cloudflare scheduled Worker
functions/       Cloudflare Pages Function entry point
drizzle/         Database migrations
android/         Native and Trusted Web Activity applications
public/          Static PWA assets and hosting headers
scripts/         Packaging and device utilities
tests/           Unit and API test suites
```

## Security

- Never commit `.env`, `.dev.vars`, keystores, certificates, or private keys.
- Use separate Supabase projects and credentials for development and production.
- Restrict the service role key to server-side environments.
- Rotate credentials immediately if they are exposed.
- Review database access and role checks when adding a route or domain operation.
- Verify Android release certificates and Digital Asset Links before publishing.

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) for repository conventions and validation
requirements.
