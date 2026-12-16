# AGENTS.md

pOS is a React 19 + Vite property-management PWA with a Hono API that runs on Cloudflare Pages or plain Node.js. The README covers setup and deployment; CONTRIBUTING.md covers the code layout and conventions.

## Key directories

- `src/components/kit.tsx`: shared UI primitives (Page, Sheet, Toast, TabBar…).
- `src/lib/ui/`: motion and gestures. `motion.ts` has the nav intent, velocity tracker and rubber band; `spring.ts` has the velocity springs; `gestures.ts` has edge-back and tab swipe; `press.ts` has press tilt, touch light and hero lean (wired in `main.tsx`); `swipeDismiss.ts` handles swipe-to-dismiss.
- `src/styles/`: global layers are imported in this order: base, components, interactions, wide, physics, ios. Motion rules go in `physics.css`.
- `server/`: the Hono API (`api.ts`), route groups (`routes/`), business logic (`domain/`) and the Drizzle schema (`db/`).

## Conventions

- Gestures write state as `data-*` attributes and CSS custom properties, and CSS does the rendering. Avoid React re-renders during drags.
- Every motion must respect `:root[data-motion="reduce"]`, `prefers-reduced-motion` and `:root[data-perf="lite"]`.
- Hosting is Cloudflare Pages (with the `pos-cron` Worker) and the Node runtime. Keep both working.
- Run `npm run format && npm run typecheck && npm test` before shipping.

## Non-obvious decisions

- `spring()` durations equal `(points - 1) × 16.7 ms`, because `linear()` spaces its points evenly. Don't shorten a spring's duration, or its starting speed stops matching the finger.
- `inEdgeZone()` in `gestures.ts` reserves the left edge strip for swipe-back.
- Migrations run in folder-name order. Create them with `npm run db:generate` and keep the generated folder name (see CONTRIBUTING.md).
