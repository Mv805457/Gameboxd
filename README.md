# GameLog

**[GameLog live demo](https://gameboxd-plum.vercel.app/)** · [Sign in](https://gameboxd-plum.vercel.app/login) · [Screenshots](#screenshots)

GameLog is a social gaming journal. Search for a game, add it to your library, and log each play session. Write reviews, follow friends, and discover new games based on your favorites and the tastes of similar players.

Vercel hosts the React and TypeScript frontend, Render runs the Express API, and Neon hosts the PostgreSQL database. The [local Docker setup](#quick-start-with-docker) also runs Redis and a BullMQ worker for caching and scheduled jobs.

## Screenshots

All screenshots were captured by `scripts/ui-audit.mjs` against the local app with seeded test data. Full set: 16 pages × 6 viewports in `docs/screenshots/` (96 PNGs). Audit report: `docs/UI_AUDIT.md`.

| Discover                                                 | Game details                                                    |
| -------------------------------------------------------- | --------------------------------------------------------------- |
| ![Discover page](docs/screenshots/discover-1440x900.png) | ![Game details page](docs/screenshots/game-detail-1440x900.png) |

| Library                                                | Journal                                                         |
| ------------------------------------------------------ | --------------------------------------------------------------- |
| ![Library page](docs/screenshots/library-1440x900.png) | ![Journal calendar page](docs/screenshots/journal-1440x900.png) |

| Analytics                                                       | Recommendations                                                        |
| --------------------------------------------------------------- | ---------------------------------------------------------------------- |
| ![Analytics dashboard](docs/screenshots/analytics-1440x900.png) | ![Recommendations page](docs/screenshots/recommendations-1440x900.png) |

| Feed                                                 | Settings                                                 |
| ---------------------------------------------------- | -------------------------------------------------------- |
| ![Activity feed](docs/screenshots/feed-1440x900.png) | ![Settings page](docs/screenshots/settings-1440x900.png) |

Mobile examples: `docs/screenshots/discover-375x812.png`, `docs/screenshots/library-390x844.png`.

## Features

- **Auth and account**: email/password registration with Argon2id, email verification, resend, forgot/reset password, login, logout, logout-all, refresh rotation with replay detection, session listing/revocation, change password, account deletion (password or OAuth reauth), username availability, Google/GitHub OAuth login/link/reauth, avatar and banner upload (Cloudinary or local fallback).
- **Profiles and preferences**: bio, private profiles, favorite genres/platforms, notification preferences, mute/block/follow with private follow requests, followers/following lists, mutual indicator, user search.
- **Discovery**: server-side RAWG proxy with timeout/retry/in-flight dedupe/optional Redis cache, advanced filters (rating range, developer, publisher, tags, dates, ordering), autocomplete, saved searches, search history, URL-synced filters, similar games, game details with metadata fallbacks.
- **Library and journal**: 7 statuses, half-star ratings, favorites, notes, platform, start/completion dates, replay count, visibility, optimistic version concurrency, bulk status updates, sorting/filtering/search; play sessions with progress, milestones, editing/deleting; daily journal and calendar view with timezone handling.
- **Reviews and collections**: half-star reviews, spoiler flags, sorting/filtering (rating, spoilers, friends), helpful likes, threaded comments, `@mention` notifications; custom collections with `PRIVATE`/`FOLLOWERS`/`PUBLIC` visibility and shareable URLs.
- **Social and realtime**: cursor-paginated feed enforcing privacy/blocks/mutes/suspension; persisted notifications with dedupe, unread count, mark read/read-all, preference-aware creation, release alerts; authenticated Socket.IO hints with session/user revocation disconnect.
- **Recommendations**: multi-feature vectors (genres, tags, platforms, developers), profile favorites, collaborative co-occurrence boost, diversity re-ranking, evidence-backed explanations, cold-start handling; synthetic evaluation script (clearly labelled).
- **Analytics**: summary metrics, timezone-aware daily/monthly activity, streaks, rating distribution, Recharts charts with accessible tables, JSON and formula-safe CSV export.
- **Moderation/admin**: reports queue, user suspension/restoration, content removal, overview and job-run monitoring, immutable audit logs, protected `/admin` UI.
- **Background jobs**: BullMQ worker with repeatable release alerts, cleanup, analytics snapshot, recommendation count, job tracking (`JobRun`), retries/backoff, health endpoint and Redis heartbeat, graceful shutdown.
- **Engineering**: 20 Prisma models, 7 migrations, 58 API tests, 24 web tests, 11 Playwright E2E tests, core coverage 95.62% statements / 86.93% branches (latest local run — re-run to confirm), Docker Compose stack, CI workflow, Render/Vercel blueprints, manual deploy workflow.

## Quick start with Docker

Requirements: Docker Engine with Compose (on Windows this may mean WSL Ubuntu), free ports 5173, 55432, 56379, 1025, 8025. Compose values are development-only.

```bash
cp .env.example .env   # optional: set RAWG_API_KEY for live catalogue
docker compose up --build -d
docker compose ps
curl http://localhost:5173/api/v1/ready
```

Open <http://localhost:5173>; local emails at <http://localhost:8025>; Swagger UI at <http://localhost:5173/api/v1/docs/>. Database data lives in the named volume `gamelog-postgres`; `docker compose down -v` deletes it.

From Windows PowerShell with Docker in WSL:

```powershell
wsl -d Ubuntu-24.04 -- bash -lc 'cd /mnt/c/Users/madha/Downloads/Gamesboxd/Gamesboxd && docker compose up --build -d'
```

## Run without app containers

Install Node 22.12+ and pnpm 10.34.9. Start `postgres`, `redis`, `mailpit` from Compose, then:

```bash
cp .env.example apps/api/.env
pnpm install --frozen-lockfile
pnpm db:generate
pnpm db:deploy
pnpm dev                 # API :3001 + web :5173
pnpm --filter @gamelog/api worker   # optional worker on :3002 (needs REDIS_URL)
```

## Verify

```bash
pnpm format:check
pnpm lint
pnpm typecheck
pnpm build
pnpm test:coverage        # requires local *_test PostgreSQL and TEST_DATABASE_URL
pnpm --filter @gamelog/web test
pnpm test:e2e             # requires Mailpit and free ports 3101/5174
pnpm audit --audit-level high
```

See `docs/TESTING.md` for exact environment variables and test scope. Integration tests refuse non-local URLs and database names not ending in `_test`.

## Documentation

| Document                        | Contents                                                                       |
| ------------------------------- | ------------------------------------------------------------------------------ |
| `docs/ARCHITECTURE.md`          | Components, request lifecycle, module boundaries, concurrency, deployment view |
| `docs/SYSTEM_DESIGN.md`         | Design tradeoffs and 1k–1M scaling path                                        |
| `docs/API.md`                   | Endpoint families, conventions, examples                                       |
| `docs/AUTHENTICATION.md`        | Password, session, refresh rotation, OAuth, reauth deletion                    |
| `docs/DATABASE.md`              | ER diagram, constraints, indexes, isolation, EXPLAIN                           |
| `docs/CACHING.md`               | Cache keys, TTLs, singleflight, degradation                                    |
| `docs/RECOMMENDATION_ENGINE.md` | Math, signals, evaluation, limitations                                         |
| `docs/BACKGROUND_JOBS.md`       | Queues, schedules, idempotency, worker health                                  |
| `docs/PERFORMANCE.md`           | Benchmarks, outlier investigation, EXPLAIN, scaling                            |
| `docs/SECURITY.md`              | Controls and gaps                                                              |
| `docs/TESTING.md`               | Test layers, commands, coverage, E2E scenarios                                 |
| `docs/UI_AUDIT.md`              | Screenshot audit and responsive fixes                                          |
| `docs/CI_CD.md`                 | GitHub Actions workflows and secrets                                           |
| `docs/DEPLOYMENT_CHECKLIST.md`  | Step-by-step Render/Vercel/Neon/Upstash/Cloudinary setup                       |
| `docs/BACKUP_AND_RECOVERY.md`   | Backup, restore drills, rollback                                               |
| `docs/TROUBLESHOOTING.md`       | Common failures and fixes                                                      |
| `docs/ACCEPTANCE_AUDIT.md`      | Requirement-by-requirement audit against `docs/SPEC.md`                        |
| `GAMELOG_MASTER_GUIDE.md`       | Beginner-to-advanced learning guide with file references                       |
| `GAMELOG_INTERVIEW_PREP.md`     | 160 project-specific Q&As + 30s/60s/2m/5m explanations                         |
| `RESUME_BULLETS.md`             | Verified metrics and tailored bullets                                          |

## Status and limits

- The [live demo](https://gameboxd-plum.vercel.app/) offers Google and GitHub sign-in. Email verification and password resets use Resend in test mode, so only the Resend account owner can receive those emails.
- The free demo runs without Redis or the background worker. Scheduled release alerts and cleanup jobs run in the full Docker setup.
- The [recommendation evaluation](docs/RECOMMENDATION_ENGINE.md) and [performance benchmarks](docs/PERFORMANCE.md) use synthetic data from local tests.
- Known engineering follow-ups: multi-instance Socket.IO adapter, cross-tab Web Locks refresh coordination, distributed rate limiting, persisted recommendation snapshots, k6 concurrency benchmark, automated accessibility checks.
- Never commit real `.env` files or secrets. See `docs/SECURITY.md` and `docs/DEPLOYMENT_CHECKLIST.md`.
