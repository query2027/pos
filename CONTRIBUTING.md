# Contributing to pOS

## Development workflow

1. Create a branch from `main`.
2. Keep changes focused and preserve behavior outside the requested scope.
3. Add or update tests for behavior changes.
4. Run formatting, type checking, tests, and the production build.
5. Open a pull request with the change, validation, and deployment impact.

## Repository layout

| Path | Responsibility |
| --- | --- |
| `src/` | React UI, routing, state, PWA integration, and role screens |
| `src/components/` | Shared UI primitives and reusable components |
| `src/lib/` | Browser-side services, formatting, sync, and validation |
| `server/api.ts` | Hono application and route registration |
| `server/routes/` | HTTP request handling and response shaping |
| `server/domain/` | Business rules and database operations |
| `server/core/` | Cross-cutting authentication, environment, and HTTP helpers |
| `server/db/` | Drizzle schema and database connection management |
| `server/node/` | Node.js server and local demo backend |
| `shared/` | Types and logic shared by client and server |
| `cron/` | Scheduled Cloudflare Worker |
| `drizzle/` | Versioned database migrations |
| `android/` | Native and Trusted Web Activity applications |
| `tests/unit/` | Fast tests for pure logic |
| `tests/api/` | Database-backed API integration tests |

## Code conventions

- Use TypeScript strictness and explicit types at public boundaries.
- Keep HTTP concerns in routes and business rules in domain modules.
- Reuse `shared/` code when browser and server need identical behavior.
- Keep authorization checks in server code; UI visibility is not security.
- Prefer existing helpers and component primitives before introducing new ones.
- Keep database changes in Drizzle migrations and update the schema together.
- Do not add secrets, generated output, local databases, or build artifacts.
- Keep user-facing strings accessible and localized where the existing screen
  already supports localization.

## Styling

Global styles load in this order:

1. base
2. components
3. interactions
4. wide
5. physics
6. iOS

Screen-specific stylesheets are loaded by their screens and therefore come
after the global layers. Add a cross-screen fix to the appropriate global
section rather than using broad overrides. Keep one-screen fixes in that
screen's stylesheet.

## Database changes

Update `server/db/schema.ts`, generate a migration, and verify it against a
temporary database:

```sh
npm run db:generate
npm run db:migrate
```

Use `DATABASE_URL_UNPOOLED` for migrations. Never apply an unreviewed migration
to production.

## Validation

Run the full local gate before submitting:

```sh
npm run format
npm run format:check
npm run typecheck
npm test
npm run build
```

For Android changes:

```sh
cd android
./gradlew :app:assembleDebug :app:lintDebug \
  :web:assembleDebug --no-daemon
```

CI also runs a production dependency audit. Resolve high-severity production
dependency findings before merging.

## Pull requests

Describe:

- the user-visible behavior or operational change;
- the affected components and database schema;
- how the change was validated;
- migration, credential, or deployment steps;
- any known limitations or follow-up work.
