# GameLog

GameLog is an in-progress social gaming journal. Its working vertical slice lets players verify an account, explore a RAWG-backed catalogue, maintain a library, record play sessions, write reviews and comments, follow people, and receive persistent notifications. This repository is not yet the complete production application described in `PROJECT_PLAN.md`.

## Current capabilities

- Email/password registration, verification, resend, login, password reset, change password, active session listing/revocation, account deletion, rotating refresh sessions with replay detection, logout, and logout-all.
- Server-side RAWG discovery and game details with timeout, retry, in-flight deduplication, optional Redis cache-aside caching, background artwork, tags, screenshots, store links, similar-games suggestions, and search/category state in the URL. A RAWG API key is required for live catalogue data.
- Personal library with 7 statuses, optimistic concurrency (`version`), search, sorting, bulk status updates, editable details (platform, notes, start/completed dates, replay count), play session logging/editing/deletion, and totals derived directly from session rows.
- Custom collections (`PRIVATE`, `FOLLOWERS`, `PUBLIC`) with shareable URLs, add/remove games from game detail pages, and visibility/block enforcement.
- Reviews in half-star steps with sorting (`recent`, `liked`, `highest`, `lowest`), filters (minimum rating, spoiler mode, friends-only), spoiler reveal, idempotent helpful votes, comments, replies, and `@mention` notifications.
- Profile privacy, user search, follow requests, mutual follow indicator, followers/following endpoints, blocking, cursor-paginated activity feed, and a persistent notification inbox with authenticated Socket.IO hints.
- Content-based recommendation engine (genre cosine similarity + diversity penalty + evidence-backed explanations) and a clearly labeled synthetic evaluation script.
- Timezone-aware analytics dashboard (summary stats, backlog/dropped counts, favorite genres, most-played platforms and games, review activity, Recharts monthly hours, daily activity heatmap, rating distribution) plus JSON and formula-safe CSV exports.
- Protected moderation & admin console (`/admin`) for reports queue, user suspension/restoration, content removal, overview counts, and immutable audit logs.
- PostgreSQL constraints and migrations (20 models, 4 migrations), idempotent cleanup job (`jobs:cleanup`), seed script (`db:seed`), local Mailpit, Docker images, OpenAPI 3.0.3 spec, and Swagger UI.

Remaining gaps include OAuth (Google/GitHub), avatar/banner uploads, notification preferences/release alerts, mute users, favorite genres/platforms on profiles, calendar/journal view, multi-instance Socket.IO Redis adapter, cross-tab refresh coordination (Web Locks), full discovery filter UI, recommendation signal expansion/real-user evaluation, distributed rate limiting, k6 load benchmarks, verified remote CI, and public deployment. See `TASKS.md` and `PROJECT_STATE.md` for honest status. No live demo or real-user metrics are claimed.

## Run locally with Docker

Requirements: Docker Engine with Compose, a RAWG API key for live catalogue data, and free local ports 5173, 55432, 56379, 1025 and 8025. The Compose configuration is for local development only; its passwords and token secret are deliberately non-production values.

```powershell
Copy-Item .env.example .env
# Set RAWG_API_KEY in .env; leave it blank to inspect the rest of the app.
docker compose up --build
```

On WSL Ubuntu or Linux, use `cp .env.example .env` followed by `docker compose up --build`. If Docker is only available inside WSL, run `wsl -d Ubuntu-24.04 -- docker compose up --build` from this checkout. Open <http://localhost:5173>; local emails appear at <http://localhost:8025>. Swagger UI is at <http://localhost:5173/api/v1/docs/>. The database is stored in a named Docker volume; stopping containers does not delete it. Do not run `docker compose down -v` unless you have deliberately backed up and want to delete local data.

## Run without app containers

Install Node.js 22.12+ and pnpm 10.34.9. Start PostgreSQL, Redis and Mailpit with `docker compose up -d postgres redis mailpit`, or provide equivalent local services. From the repository root:

```powershell
Copy-Item .env.example apps/api/.env
pnpm install --frozen-lockfile
pnpm db:generate
pnpm db:deploy
pnpm dev
```

For WSL/Linux, replace `Copy-Item` with `cp`. The web dev server proxies `/api` to the API on port 3001. Add `RAWG_API_KEY` to `apps/api/.env` and restart the API to use live discovery. The example database URL points to the Compose PostgreSQL instance on port 55432. Use a unique random `ACCESS_TOKEN_SECRET` outside local development.

## Verify

```powershell
pnpm typecheck
pnpm lint
pnpm format:check
pnpm build
pnpm audit --audit-level high
```

Integration and browser tests require a **separate local database** whose name ends in `_test`. Create it without modifying existing databases, apply migrations to it, then set `TEST_DATABASE_URL`. The integration tests deliberately reject non-local hosts and database names without that suffix. Mailpit is required for the browser journey. See `docs/TESTING.md` for exact PowerShell and Linux commands. The browser test uses a clearly labeled synthetic catalogue and never calls RAWG.

## Architecture and learning

The React/TypeScript client calls an Express/TypeScript API under `/api/v1`. PostgreSQL is authoritative; the web client keeps access tokens in memory and the API stores digests of rotating refresh tokens. Redis is an optional cache-aside cache for external RAWG catalogue calls (including similar games); the API falls back gracefully when Redis is unavailable. `ARCHITECTURE.md`, `docs/DATABASE.md`, `docs/AUTHENTICATION.md`, and `GAMELOG_MASTER_GUIDE.md` explain the implemented design and its limitations.

## Safety and status

Never commit real `.env` files or provider secrets. See `SECURITY.md`. RAWG attribution appears in the app; review the [RAWG API terms](https://rawg.io/tos_api) and [pricing/features](https://rawg.io/apidocs) before use. Some requested features are not available on the free plan. Public deployment requires additional security, operational and privacy work; see `docs/DEPLOYMENT.md`.
