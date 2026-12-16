# Contributing

Setup, running and deployment are covered in the README. This file describes how the code is laid out and the conventions it follows.

## Layout

| Path | What lives there |
| --- | --- |
| `src/` | React 19 + Vite front end. `src/App.tsx` has the routes for each role (owner, tenant, staff, public, signed out); screens are lazy-loaded from `src/screens/<role>/`. |
| `src/components/kit.tsx` | Shared UI primitives: `Page`, `Section`, `Row`, `Toggle`, `Segmented`, `Sheet`, `Field` and friends. Screens are built from these. |
| `server/api.ts` | The Hono API. Route groups are in `server/routes/`, business logic in `server/domain/`. |
| `server/handler.ts` | Request handler shared by the Cloudflare Pages Function (`functions/[[path]].ts`) and the Node runtime. |
| `server/node/` | Node runtime: `index.ts` (entry), `static.ts` (asset serving), `localBackend.ts` and `localAuth.ts` (PGlite demo mode). |
| `server/db/` | Drizzle schema and connection handling. Migrations are in `drizzle/`. |
| `shared/` | Code used by both client and server: formatting (`format.ts`), validation, PDF rendering. |
| `cron/` | Cloudflare Cron Worker that triggers the daily cycle. |
| `tests/` | `node --test` suites: `tests/unit` for pure logic, `tests/api` for the API against PGlite. |

`shared/format.ts` is the one place for `rupees`, `ordinal`, `daysBetween`, `firstName` and the month names. Import from there rather than adding local versions.

## Database migrations

Edit `server/db/schema.ts`, then run `npm run db:generate` to write a new folder in `drizzle/`. Migrations are applied in folder-name order. `db:generate` always names a new folder after the newest existing one, so keep the name it picks. Don't create or rename migration folders by hand, and never rename one that a database has already applied.

## Styling

`src/styles/global.css` imports the global layers in this order: base, components, interactions, wide, physics, ios. `ios.css` is split into four numbered sections that follow the same cascade: foundation, typography, glass, consistency.

Screen stylesheets (`owner.css`, `ops.css`, `tenant.css`, `auth.css`, `public.css`, `upi.css`) are imported by their screens, so they load lazily and end up after the global layers. A cross-screen rule that has to beat them is prefixed with `:root`.

Section 4 of `ios.css` handles switch rows, disabled switches, caption headers, wallet hero tiles and button rows. Cross-screen fixes go there; anything specific to one screen goes in that screen's stylesheet.

Section headers:

- Tab roots and summary feeds (Home, Rent, Tenants, Requests, More, History, Reports, Receipts, Meters, Expenses, Properties, Collection round) use the default bold `Section` header.
- Detail, form and settings screens pass `grouped` to `<Page>` for 13pt grouped headers. Sheets always use the grouped style.
- In-section captions (`.sub-head`, `.ops-label`) use the same 13pt style.

## Before opening a pull request

```sh
npm run format
npm run typecheck
npm test
```

CI runs the same checks plus `npm audit` and a production build. Dependabot opens weekly dependency updates.

Hosting is Cloudflare Pages (`wrangler.jsonc`, `.github/workflows/ci.yml`) with a plain Node runtime as the alternative. Keep both working.
