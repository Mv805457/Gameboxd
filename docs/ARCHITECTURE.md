# GameLog Architecture

GameLog is a TypeScript monorepo (`pnpm` workspaces) built as a modular monolith: one React single-page app, one Express API, and one BullMQ worker that share one Prisma schema and one PostgreSQL database.

## 1. System context

```mermaid
flowchart LR
  User[Player in browser] -->|HTTPS same-site /api/v1| Web[apps/web React 19 + Vite]
  Web -->|REST + cookies + bearer| API[apps/api Express 5]
  Web <-->|Socket.IO /api/v1/socket.io| API
  API --> PG[(PostgreSQL 17 via Prisma)]
  API --> Redis[(Redis 7 cache-aside)]
  API --> Worker[(BullMQ queue)]
  Worker --> PG
  Worker --> Redis
  Worker --> SMTP[Transactional email SMTP]
  Worker --> RAWG[RAWG API]
  API --> RAWG
  API --> Uploads[Cloudinary or local uploads]
  API --> OAuth[Google / GitHub OAuth]
```

Capabilities that are external or optional: RAWG needs `RAWG_API_KEY`; OAuth needs Google/GitHub credentials; Cloudinary needs three keys (otherwise local disk); Redis is optional for the API (cache degrades gracefully) but required for the worker.

## 2. Code map

| Path                            | Responsibility                                                                                                                                         |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `apps/web/src/App.tsx`          | Routes, lazy pages, layout shell                                                                                                                       |
| `apps/web/src/auth.tsx`         | In-memory access token, refresh call, API helper, socket lifecycle                                                                                     |
| `apps/web/src/pages/*`          | Discover, GameDetail, Library, Journal, Collections, Reviews, Feed, People, Profile, Recommendations, Analytics, Notifications, Settings, Admin, Login |
| `apps/api/src/app.ts`           | Middleware order, route mounting, `/health`, `/ready`, `/openapi.json`, `/docs`, rate limits, error handler                                            |
| `apps/api/src/auth/`            | Registration/login/refresh/session service, OAuth client and routes, cookies                                                                           |
| `apps/api/src/security.ts`      | Argon2id hashing, token digests, JWT sign/verify, session-backed auth middleware, RBAC                                                                 |
| `apps/api/src/games/`           | RAWG provider with retry/timeout, fixture provider for tests, persistence into Game/Genre/GameGenre                                                    |
| `apps/api/src/library/`         | Library CRUD with optimistic `version`, play sessions, bulk updates, activity events                                                                   |
| `apps/api/src/journal/`         | Daily journal and calendar aggregation in user timezone                                                                                                |
| `apps/api/src/search/`          | Search history and saved searches                                                                                                                      |
| `apps/api/src/reviews/`         | Reviews, likes, threaded comments, mentions                                                                                                            |
| `apps/api/src/social/`          | Users/profile/follow/block/mute routes and cursor-paginated feed                                                                                       |
| `apps/api/src/notifications/`   | Preference-aware notification creation and inbox routes                                                                                                |
| `apps/api/src/realtime/`        | Process-local event emitter and authenticated Socket.IO server                                                                                         |
| `apps/api/src/recommendations/` | Feature vectors, cosine ranking, diversity, collaborative signal, evaluation metrics                                                                   |
| `apps/api/src/analytics/`       | Summary aggregation, timezone activity query, JSON/CSV export, DST-safe date bounds                                                                    |
| `apps/api/src/collections/`     | Visibility-aware collections                                                                                                                           |
| `apps/api/src/moderation/`      | Reports, moderation actions, audit logs                                                                                                                |
| `apps/api/src/jobs/`            | BullMQ queues/schedules, tracked processor, JobRun recording                                                                                           |
| `apps/api/src/worker.ts`        | Worker entry point, heartbeat, health server on port 3002                                                                                              |
| `apps/api/src/cache.ts`         | Redis cache-aside with canonical keys and singleflight                                                                                                 |
| `apps/api/src/storage.ts`       | Image MIME sniffing and Cloudinary/local storage                                                                                                       |
| `apps/api/prisma/`              | Schema, migrations, seed                                                                                                                               |
| `scripts/ui-audit.mjs`          | Playwright visual screenshot/overflow audit                                                                                                            |
| `apps/api/e2e/`                 | Playwright journeys (SPEC 21D journey + 10 feature scenarios)                                                                                          |

## 3. Request lifecycle

```mermaid
sequenceDiagram
  participant B as Browser
  participant W as Web proxy / Vercel rewrite
  participant A as Express API
  participant DB as PostgreSQL
  B->>W: fetch('/api/v1/library', bearer + cookie)
  W->>A: forward /api/v1/library
  A->>A: Pino request ID, Helmet, Origin check, CORS, JSON limit
  A->>A: CSRF header check for mutations
  A->>A: rate limit
  A->>A: requireAuth -> JWT verify -> Session lookup
  A->>A: Zod parse query/body
  A->>DB: Prisma query / transaction
  DB-->>A: rows
  A-->>B: { data: ... } or { error: { code, message } }
```

Middleware order in `apps/api/src/app.ts`:

1. `pino-http` with request ID (`genReqId`) and redaction of `authorization`, `cookie`, `set-cookie`; response header `X-Request-Id`.
2. `helmet()` security headers.
3. Origin check: any `Origin` header different from `config.WEB_ORIGIN` gets `403 ORIGIN_FORBIDDEN`.
4. CORS with credentials and allowed headers `Content-Type`, `Authorization`, `X-GameLog-Request`.
5. `express.json({ limit: '32kb' })`, cookie parser.
6. Mutation guard: non-GET/HEAD/OPTIONS under `/api/v1` must send `X-GameLog-Request: 1`, otherwise `403 CSRF_CHECK_FAILED`.
7. Rate limiters: 600 requests / 15 min per IP for `/api/v1` (10,000 in test), 60 / 15 min for `/api/v1/auth` (1,000 in test). `/health` and `/ready` skip the general limiter.
8. Routes, then 404 fallback, then `errorHandler`.

## 4. Module boundaries and data ownership

- **PostgreSQL is the source of truth** for users, sessions, library, reviews, social graph, notifications, jobs, and audit logs.
- **Redis** is only a cache for public RAWG responses plus the worker heartbeat and BullMQ queue state. Losing Redis does not lose user data.
- **Socket.IO** sends only hints (`notifications:changed`, `auth:revoked`, `auth:expired`). Payloads are fetched over REST, so offline clients catch up from PostgreSQL.
- **Uploads** are written to Cloudinary when configured, otherwise `.local/uploads` (served by the API with static middleware; not durable on ephemeral hosts).
- **Worker** performs email delivery, release alerts, analytics aggregate, recommendation snapshot, metadata refresh, and cleanup through BullMQ repeatable jobs. The API also exposes synchronous routes for user-facing actions.

## 5. Concurrency and consistency design

| Concern                           | Mechanism                                                           | File                                       |
| --------------------------------- | ------------------------------------------------------------------- | ------------------------------------------ |
| Duplicate library entry           | `@@unique([userId, gameId])`                                        | `prisma/schema.prisma`                     |
| Stale library update              | `version` field + conditional `updateMany` → `409 STALE_OR_MISSING` | `library/routes.ts`                        |
| Follow/block races                | `Serializable` transaction                                          | `social/routes.ts`                         |
| Review list + average consistency | `RepeatableRead` transaction                                        | `reviews/routes.ts`                        |
| Export consistency                | `RepeatableRead` transaction                                        | `analytics/routes.ts`                      |
| Refresh token replay              | Conditional consume inside transaction; revoke session on reuse     | `auth/service.ts`                          |
| Duplicate likes/follows           | Composite PK + `createMany({ skipDuplicates: true })`               | schema + routes                            |
| Duplicate notifications           | `dedupeKey @unique` + `skipDuplicates`                              | `notifications/create.ts`                  |
| Duplicate jobs                    | `JobRun.jobId @unique` + `runTrackedJob`                            | `jobs/runner.ts`                           |
| Derived playtime                  | Summed from `PlaySession` rows, never stored                        | `library/routes.ts`, `analytics/routes.ts` |

## 6. Deployment view

```mermaid
flowchart TB
  subgraph Edge
    V[Vercel Hobby static build + /api rewrite]
  end
  subgraph Render
    API[gamelog-api web service]
    WK[gamelog-worker background worker]
    WEB2[gamelog-web optional static site]
  end
  subgraph Data
    N[(Neon PostgreSQL pooled + direct)]
    U[(Upstash Redis TLS)]
  end
  V -->|/api/* HTTP| API
  API --> N
  API --> U
  WK --> N
  WK --> U
  WEB2 -->|/api/* same origin| API
```

`render.yaml` defines the API, worker, and optional static web service. `vercel.json` defines the frontend build and `/api/*` rewrite. See `docs/DEPLOYMENT_CHECKLIST.md` for the exact setup, free-tier caveats, and the Vercel WebSocket limitation.

## 7. Alternatives considered

- **Microservices** — rejected: transactions across review + activity + notification and moderation + audit are simpler in one database; the module folders permit later extraction.
- **Next.js full stack** — rejected: explicit Express middleware and one HTTP server shared with Socket.IO are easier to reason about for auth/WebSocket tests.
- **Feed fan-out on write** — rejected at current scale: read-time filtering makes privacy and block changes immediate and avoids write amplification (`social/feed.ts`).
- **Running worker logic inside the API process** — rejected: the worker has its own health endpoint and graceful shutdown so API restarts do not drop jobs; a free hosting alternative is documented in `docs/DEPLOYMENT_CHECKLIST.md`.
