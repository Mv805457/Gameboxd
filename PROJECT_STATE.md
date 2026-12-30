# Continuation record

Last updated: 2026-12-30. This file is a working checkpoint, not a completion claim.

## Repository location note

All existing uncommitted GameLog work, `node_modules`, `.env`, and the running `gamelog-dev` Docker Compose stack live in `C:\Users\madha\Downloads\Gamesboxd\Gamesboxd` (the `main` worktree). Work has continued directly there rather than restarting in the empty `continue` worktree. Do not push to a remote without explicit user authorization.

## Implemented so far

- **Monorepo**: pnpm workspace (`apps/api` Express 5/TypeScript/Prisma/Socket.IO/Redis, `apps/web` React 19/Vite/TypeScript/TanStack Query/Recharts). 20 Prisma models, 4 applied migrations, **62 OpenAPI paths / 76 HTTP operations**.
- **Auth & account lifecycle**: registration, email verification/resend, login, forgot/reset password, change password, active session listing/revocation, account deletion (password-confirmed), logout/logout-all, Argon2id hashing, in-memory 15-minute JWTs, rotating HttpOnly refresh cookies with replay detection, Origin + `X-GameLog-Request: 1` CSRF checks, auth rate limiting, and `/settings` UI.
- **Catalogue & Redis caching**: server-side RAWG proxy (timeout, exponential backoff, in-flight dedupe, attribution) wrapped with optional Redis cache-aside (`apps/api/src/cache.ts`, `ioredis`) using canonicalized keys, TTLs (5m list / 15m detail), singleflight deduplication before `GET`, and graceful fallthrough when Redis is unavailable. `/api/v1/ready` reports DB and Redis status.
- **Library, journal & collections**: 7 library statuses, optimistic `version` locking (`409 STALE_OR_MISSING`), play session CRUD with derived totals, and custom collections (`PRIVATE`/`FOLLOWERS`/`PUBLIC`) with shareable `/collections/:id` links and "Add to collection" on game detail pages.
- **Reviews, social & realtime**: half-star reviews with sorting (`recent`, `liked`, `highest`, `lowest`), spoilers, idempotent likes, threaded comments/replies, profile privacy, mutual follow status, followers/following endpoints, blocking, cursor-paginated activity feed, persisted notification inbox, and authenticated Socket.IO invalidation hints.
- **Recommendations & analytics**: content-based genre cosine similarity with diversity penalty and evidence-backed explanations (plus labeled synthetic evaluation script); timezone/DST-aware analytics via `@js-temporal/polyfill`, Recharts monthly hours, daily heatmap, rating distribution, JSON export, and formula-safe CSV export.
- **Admin & moderation**: RBAC-protected API (`MODERATOR`/`ADMIN`), immutable audit logs, and `/admin` console UI for report queue, content removal, user directory/suspend/restore, overview counts, and audit log viewing.
- **Maintenance job**: idempotent expired session/refresh-token/action-token cleanup script at `apps/api/scripts/cleanup.ts` (`pnpm --filter @gamelog/api jobs:cleanup`).
- **Documentation & career prep**: `docs/API.md`, `docs/CACHING.md`, `docs/MONITORING.md`, `docs/TROUBLESHOOTING.md`, `docs/BACKUP_AND_RECOVERY.md`, `docs/DOCKER.md`, `README.md`, `GAMELOG_MASTER_GUIDE.md`, `GAMELOG_INTERVIEW_PREP.md` (130+ grounded Q&As), and `RESUME_BULLETS.md` (verified numbers only).

## Verified evidence (2026-12-30)

- `pnpm typecheck`, `pnpm lint`, `pnpm build`: passed across `@gamelog/api` and `@gamelog/web`.
- `pnpm test:coverage` (local `gamelog_test` PostgreSQL DB): **5/5 API test files, 20/20 tests passed**. Core backend V8 coverage (`vitest.config.ts`): **85.32% stmts / 69.9% branches / 89.01% funcs / 91.25% lines**.
- `pnpm --filter @gamelog/web test`: **2/2 web test files, 2/2 tests passed**.
- `pnpm --filter @gamelog/api jobs:cleanup` (against `gamelog_test`): succeeded (`deletedSessions: 0, deletedRefreshTokens: 0, deletedActionTokens: 0`).
- `pnpm test:e2e` (Playwright): **1 passed (21.0s)** — full two-user journey with Mailpit and synthetic test catalogue.
- Existing Docker Compose stack (`gamelog-dev`) containers are healthy (`web`, `api`, `postgres`, `redis`, `mailpit`), **but images predate today's edits and must be rebuilt** (`docker compose up --build -d`).

## Known gaps & required owner participation

- **Needs credentials / approval**: `RAWG_API_KEY` (live catalogue verification), Google/GitHub OAuth keys, Cloudinary/object storage, production SMTP, cloud hosting accounts (Vercel/Render/Neon/Upstash), and explicit public deployment authorization.
- **Engineering follow-ups**: Docker image rebuild & smoke test with `REDIS_URL`; cross-tab refresh coordination (Web Locks API); multi-instance Socket.IO Redis adapter; BullMQ durable job queues & scheduled release alerts; distributed Redis rate limiting; mute/richer activity events; notification preferences; bulk library updates; friend-review filter; real-user recommendation evaluation; k6 load benchmarks; real app screenshots; remote GitHub Actions CI run; final fresh-install acceptance pass.

## Next steps

1. Rebuild Docker Compose images (`docker compose up --build -d`) and verify `GET http://localhost:5173/api/v1/ready` reports `redis: "connected"`.
2. Expand E2E Playwright coverage to exercise `/collections`, `/settings`, `/admin`, and `/analytics` CSV/JSON downloads.
3. Add cross-tab Web Locks refresh coordination, remaining discovery filters/autocomplete, notification preferences, and review/friend filtering.
4. Capture real application screenshots and finish remaining docs/CI checks before committing cleanly.

## STEP 4 fixes (2026-12-30)

- Rebuilt and ran Compose (5/5 healthy); verified `/api/v1/ready` and Redis stop/start degradation live.
- Added `docs/SPEC.md` and rewrote `docs/ACCEPTANCE_AUDIT.md` against the actual spec; committed SPEC, audit, and earlier privacy/test/doc changes locally.
- Security batch: fixed `optionalAuth` rejected-token handling (401, no hang), filtered `PATCH /notifications/:id/read` through `visibleNotificationWhere`, added global `/api/v1` rate limiting, and added integration tests for invalid bearer on public route, hidden notification read, and successful account deletion cascade. Verification: API **25/25 tests pass**, typecheck + lint pass.
- Broken-core batch: library detail fields + sorting + bulk status API/UI, session platform/progress, RAWG background/tags/screenshots/stores + similar games endpoint/UI, analytics summary metrics (favorite genres, platforms, most played games, backlog, dropped, review activity), genre persistence, and a `db:seed` script. Verification: API **25/25**, web **2/2**, typecheck/lint/build pass; seed script ran on `gamelog_test`.
- Missing-core batch: review filters (min rating, spoiler mode, friends-only) with UI controls; @mention notifications for reviews/comments; collection-created and favorite-added activity events + feed labels. Verification: API **25/25**, typecheck/lint/build pass.
- Tests batch: `cleanupExpired` extracted and tested for idempotent concurrent runs; concurrent profile updates tested; 13 new RTL page tests (web **15/15**); Playwright 13-step SPEC 21D flow reordered and extended with JSON+CSV export checks, passing 1/1. Core coverage: **86.6% stmts / 69.72% branch / 87.37% funcs / 92.64% lines**.
- CI/docs batch: Prettier formatting passes (`format:check`), `ci.yml` includes `REDIS_URL`, `docs/CI_CD.md` added, stale README/DATABASE/SECURITY/TESTING/RESUME statements corrected, OpenAPI updated to 64 paths / 78 operations, and `docs/ACCEPTANCE_AUDIT.md` has a post-fix addendum. Final verified state: API **25/25**, web **15/15**, E2E **1/1** (13-step), core coverage **86.6% stmts**, whole-API **81.14% stmts**, format/lint/typecheck/build pass. Still open: OAuth + uploads/preferences/mute/favorites-on-profile/calendar/worker/etc., live RAWG, remote CI, deployment.
