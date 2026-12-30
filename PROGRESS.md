# Progress

## 2026-12-30 — Phase 0

- Audited the checkout: only `.git` and an initial commit were present. No existing application, database or production data was found in the workspace.
- Available: Node 22.23.2, npm 10.9.8, pnpm 10.34.9, Python 3.12.10, Git and WSL Ubuntu. Docker and PostgreSQL CLI were not on PATH; PostgreSQL installation files were subsequently found and need inspection.
- Reviewed current official Node, Prisma, RAWG, Render, Neon, Vercel and BullMQ documentation. Provider access, an API key and deployment accounts are not available from the repository.
- Created the project plan, target architecture, task checklist and decision record before implementation.
- Tests and type checks: not yet run; there is no code to test at this point.
- Next: establish the workspace and an isolated local PostgreSQL test environment, then implement the first vertical slice.

## 2026-12-30 — foundational vertical slices

- Added the pnpm workspace, strict TypeScript, React/Vite and Express, PostgreSQL schema and two migrations. Applied both migrations to separate local development and test databases without resetting either.
- Implemented the initial authentication, discovery proxy, library, journal, review/comment, social and notification paths. Socket.IO change hints are authenticated and PostgreSQL stores notification history. The feature list and remaining gaps are recorded in `PROJECT_STATE.md`.
- The API integration suite most recently passed 11 tests; the web component suite passed 2 tests. Type checking and lint passed at that point. A browser journey passed with synthetic data; an expanded two-user notification journey is being checked. No live RAWG request was verified because no key is configured.
- Both application images built and a prior version of the Compose stack started. A failed web health probe was fixed and the web service became healthy. Source has changed since that build; rebuild and verify again.
- `pnpm audit --audit-level high` most recently reported no known vulnerabilities. No coverage percentage, performance measurement, remote CI result, public deployment or real-user metric has been measured.
- Next: validate the expanded browser test, complete local checks and continue the remaining milestones. The checklist intentionally leaves incomplete phases unchecked.

## 2026-12-30 — social, recommendations and analytics

- Added private follow requests, blocking, persistent inbox and authenticated Socket.IO hints. A two-player Playwright journey passed through a live follow notification. A search/navigation race exposed during testing was corrected.
- Added initial content-based recommendations and an explicitly synthetic evaluation harness. The harness output is a small fixture check, not a measurement of real-user quality.
- Added date-range activity aggregation, daylight-saving-aware date boundaries and personal JSON/CSV exports. The current selected core-file coverage run passed 15 API tests and measured 87.44% statements and 71.66% branches; it does not represent all backend code. Re-run the browser test after the latest export UI changes.

## 2026-12-30 — auth lifecycle, collections, admin UI, Redis cache & docs

- **Auth lifecycle**: added `POST /api/v1/auth/change-password`, `GET /api/v1/auth/sessions`, `DELETE /api/v1/auth/sessions/:id`, and `DELETE /api/v1/auth/me` (password-confirmed), plus the `/settings` UI page (`apps/web/src/pages/Settings.tsx`).
- **Collections & game details**: implemented `apps/api/src/collections/routes.ts` (`PRIVATE`/`FOLLOWERS`/`PUBLIC` visibility with block/suspension checks), `apps/web/src/pages/Collections.tsx` (`/collections` and shareable `/collections/:id`), and "Add to collection" on `GameDetail.tsx`.
- **Reviews & social**: added review sorting (`recent`, `liked`, `highest`, `lowest`), `GET /api/v1/users/:username/followers` and `/following`, and `isMutual` profile indicator.
- **Admin & moderation UI**: added protected `/admin` console (`apps/web/src/pages/Admin.tsx`) for overview counts, report queue decisions, content removal, user search/suspend/restore, and audit log viewing.
- **Redis cache-aside & cleanup job**: installed `ioredis` and implemented `apps/api/src/cache.ts` (canonicalized keys, bounded TTLs, singleflight deduplication before Redis `GET` to prevent microtask stampedes, graceful degradation when Redis is unavailable). Wired into `/api/v1/games` and `/api/v1/ready`; updated `docker-compose.yml` and `.env.example`. Added idempotent expired-session/token cleanup script `apps/api/scripts/cleanup.ts` (`jobs:cleanup`).
- **OpenAPI & documentation**: expanded `apps/api/src/openapi.ts` to 62 paths / 76 HTTP operations; added `docs/CACHING.md`, `docs/MONITORING.md`, `docs/TROUBLESHOOTING.md`, `docs/BACKUP_AND_RECOVERY.md`, `GAMELOG_INTERVIEW_PREP.md`, and `RESUME_BULLETS.md`; updated `docs/API.md`, `docs/DOCKER.md`, `README.md`, and `GAMELOG_MASTER_GUIDE.md`.
- **Verified results**:
  - `pnpm typecheck`, `pnpm lint`, `pnpm build`: passed (both `@gamelog/api` and `@gamelog/web`).
  - `pnpm test:coverage` (against `gamelog_test`): **5/5 files, 20/20 tests passed**. Core backend V8 coverage: **85.32% stmts / 69.9% branches / 89.01% funcs / 91.25% lines**.
  - `pnpm --filter @gamelog/web test`: **2/2 files, 2/2 tests passed**.
  - `pnpm --filter @gamelog/api jobs:cleanup` (against `gamelog_test`): completed cleanly (`deletedSessions: 0, deletedRefreshTokens: 0, deletedActionTokens: 0`).
  - `pnpm test:e2e` (Playwright): **1 passed (21.0s)** — registration, Mailpit verification, synthetic catalogue discovery, wishlist, status changes, playtime, review, follow, live notification, logout.
- **Still pending**: live RAWG verification (needs `RAWG_API_KEY`), OAuth credentials, avatar/banner uploads, Docker image rebuild with new `REDIS_URL` & latest code, Prettier formatting pass, multi-instance Socket.IO Redis adapter, cross-tab Web Locks refresh coordination, remote CI, k6 benchmarks, screenshots, and authorized public deployment.

## 2026-12-30 — acceptance audit and STEP 4 fixes

- Rebuilt Compose stack and verified live: 5/5 services healthy; `/api/v1/ready` `redis:"connected"`; after `docker compose stop redis`, `/ready` returned `redis:"unavailable"` and `/api/v1/games` still responded (503 because no RAWG key); restart restored `connected`.
- Added `docs/SPEC.md`, rewrote `docs/ACCEPTANCE_AUDIT.md` against the real spec, and committed logical local commits.
- **Security fixes**: `optionalAuth` now awaits rejected bearer tokens (returns 401 instead of hanging); `PATCH /notifications/:id/read` applies the visible-notification filter; added a general `/api/v1` rate limiter (high limit in test mode); added tests for invalid bearer on a public route, hidden-notification read (404), and successful password-confirmed account deletion with cascade.
- Verified: API tests **25/25 passed (6 files)**, `pnpm typecheck`, `pnpm lint` passed.
- **Broken core features fixed**: library detail fields (`platform`, `notes`, `startedAt`, `completedAt`, `replayCount`), library sorting (`updated`/`rating`/`name`/`status`), bulk status update API + UI (selection checkboxes, bulk bar), session platform/progress inputs; RAWG mapping of background artwork, tags, screenshots and store links + `GET /games/:id/similar` + UI sections; analytics summary now returns favorite genres, most played platforms/games, dropped count, backlog and review activity, shown on the analytics page; `persistGame` now stores genres in `Genre`/`GameGenre`; added idempotent `db:seed` script (demo catalogue + optional demo user when `SEED_DEMO_PASSWORD` is set).
- Verified: API tests **25/25**, web tests **2/2**, typecheck/lint/build pass, `db:seed` ran on `gamelog_test` (`seededGenres:2, seededGames:3`).
- **Missing core features added**: review filters (`minRating`, `spoilers`, `friends=true`) with UI controls; `@mention` notifications for reviews/comments (visible recipients only, dedupe, realtime hint, UI text); `COLLECTION_CREATED` and `FAVORITE_ADDED` activity events + feed labels.
- Verified: API tests **25/25** (new assertions for review filters, mentions, favorite/collection activity), typecheck/lint/build pass.
- **Tests batch**: extracted idempotent `cleanupExpired` (`src/maintenance/cleanup.ts`); integration tests now cover concurrent profile updates and duplicate cleanup runs (plus existing duplicate library adds, optimistic-version updates, simultaneous review upserts, duplicate helpful votes); new `apps/web/src/pages/pages.test.tsx` adds 13 RTL tests (Library optimistic rollback + bulk selection, Discover debounce/error, Reviews spoiler/submit, Analytics metrics/CSV/sign-in gate, Admin RBAC, Settings sessions, Notifications mentions, Collections gate, GameDetail fallbacks, shared components) — web total **15/15**; Playwright E2E rewritten to the exact SPEC 21D order (register→verify→login→search→wishlist→playing→session→complete→review→analytics JSON+CSV→follow→notification→logout) and passes (1/1, 24.2s). Coverage: core **86.6% stmts / 69.72% branch / 87.37% funcs / 92.64% lines**; whole-API **81.14% / 64.6% / 82.03% / 87.54%**.
- **CI/docs batch**: OpenAPI now documents `/library/bulk` and `/games/{id}/similar` plus library/review query params (**64 paths, 78 operations**); `ci.yml` adds `REDIS_URL`; Prettier run across the repository and `pnpm format:check` passes; added `docs/CI_CD.md`; corrected `README.md` (Redis is used as optional cache), `docs/DATABASE.md` (no DB CHECK constraints; account deletion and seed implemented), `docs/SECURITY.md` (current controls/remaining gaps), `docs/TESTING.md` (13-step E2E scope), `RESUME_BULLETS.md` (all measured numbers); appended authoritative post-fix status section to `docs/ACCEPTANCE_AUDIT.md`. Verified: format:check, lint, typecheck, build, API **25/25**, web **15/15**. Remote CI run and deploy remain blocked.
