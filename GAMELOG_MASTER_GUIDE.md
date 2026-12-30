# GameLog Master Guide — Beginner to Advanced

This guide explains what is actually implemented in this repository, with file references, code sketches, diagrams, and honest limits. Read it in order if you are new to the stack; jump to a section if you are preparing for an interview. Companion files: `GAMELOG_INTERVIEW_PREP.md`, `docs/ARCHITECTURE.md`, `docs/DATABASE.md`, `docs/AUTHENTICATION.md`, `docs/AUTHORING` (none), `docs/CACHING.md`, `docs/BACKGROUND_JOBS.md`, `docs/RECOMMENDATION_ENGINE.md`, `docs/PERFORMANCE.md`, `docs/TESTING.md`, `docs/DEPLOYMENT_CHECKLIST.md`.

---

## 1. Beginner level: what the app is and how it runs

GameLog is a social gaming journal. A player can:

- discover games through a server-side RAWG proxy (`apps/api/src/games/`),
- keep a library with 7 statuses, ratings, favorites, notes, dates, and visibility (`apps/api/src/library/`),
- log play sessions and milestones, and view a journal/calendar (`apps/api/src/journal/`),
- write half-star reviews with likes, threaded comments, mentions, and visibility filters (`apps/api/src/reviews/`),
- curate public/private collections (`apps/api/src/collections/`),
- follow, block, mute, and get a cursor-paginated feed (`apps/api/src/social/`),
- receive persisted notifications in real time (`apps/api/src/notifications/`, `realtime/`),
- get explained game recommendations (`apps/api/src/recommendations/`),
- view timezone-aware analytics and export JSON/CSV (`apps/api/src/analytics/`),
- moderate content and users with audit logs (`apps/api/src/moderation/`),
- use email/password plus optional Google/GitHub OAuth, upload avatars/banners, manage sessions and preferences (`apps/api/src/auth/`, `social/routes.ts`).

### Stack map

| Layer       | Technology                                                                                                | Entry point                                                              |
| ----------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Web         | React 19, TypeScript, Vite, React Router 7, TanStack Query 5, React Hook Form, Zod, Recharts, Tailwind v4 | `apps/web/src/App.tsx`, `apps/web/src/main.tsx`                          |
| API         | Node 22+, Express 5, TypeScript strict, Zod 4, Prisma 6, Socket.IO 4, Pino, Swagger UI                    | `apps/api/src/app.ts`, `apps/api/src/server.ts`                          |
| Worker      | BullMQ 6, ioredis, separate HTTP health server                                                            | `apps/api/src/worker.ts`                                                 |
| Database    | PostgreSQL 17                                                                                             | `apps/api/prisma/schema.prisma`                                          |
| Cache/Queue | Redis 7.4                                                                                                 | `apps/api/src/cache.ts`, `apps/api/src/jobs/`                            |
| Tests       | Vitest, Supertest, React Testing Library, Playwright                                                      | `apps/api/src/*.test.ts`, `apps/web/src/**/*.test.tsx`, `apps/api/e2e/`  |
| Infra       | Docker multi-stage, Compose, GitHub Actions, Render/Vercel blueprints                                     | `docker-compose.yml`, `.github/workflows/`, `render.yaml`, `vercel.json` |

### Local startup (three paths)

```bash
# 1. Docker Compose (from WSL Ubuntu if Docker lives there)
cp .env.example .env   # optional RAWG_API_KEY for live catalogue
docker compose up --build -d
curl http://localhost:5173/api/v1/ready

# 2. Host Node processes (PostgreSQL/Redis/Mailpit from Compose)
pnpm install --frozen-lockfile
pnpm db:generate && pnpm db:deploy
pnpm dev                # API 3001 + Vite 5173

# 3. Worker on the host
pnpm --filter @gamelog/api worker
```

Why `127.0.0.1` and proxies: the web dev server proxies `/api` to port 3001 (`apps/web/vite.config.ts`) including WebSocket upgrades, so cookies are first-party. Inside Compose, Nginx proxies `/api` to the `api` service and listens on 8080.

---

## 2. A request's journey

```mermaid
sequenceDiagram
  participant UI as React page
  participant Auth as auth.tsx call()
  participant API as Express app.ts
  participant MW as Middleware
  participant Route as Domain route
  participant DB as PostgreSQL
  UI->>Auth: call('/library')
  Auth->>Auth: attach in-memory Bearer + X-GameLog-Request
  Auth->>API: fetch('/api/v1/library', credentials:'include')
  API->>MW: pino-http (request id, redaction) -> helmet -> origin check -> cors -> json -> csrf header -> rate limit
  MW->>Route: requireAuth (JWT verify + Session lookup) -> Zod parse
  Route->>DB: Prisma query/transaction
  DB-->>Route: rows
  Route-->>UI: { data: ... } or { error: { code, message } }
```

Key files: `apps/api/src/app.ts` (middleware order), `apps/api/src/errors.ts` (error mapping), `apps/web/src/auth.tsx` (`call` helper, refresh, socket).

### Code example: the `call` helper (web)

```ts
// Simplified from apps/web/src/auth.tsx
async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`/api/v1${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-GameLog-Request': '1',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init.headers,
    },
  });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error?.message ?? 'Request failed');
  return body.data;
}
```

### Code example: error envelope (`apps/api/src/errors.ts`)

```ts
export class AppError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}
// errorHandler maps ZodError -> 400 VALIDATION_ERROR,
// AppError -> status + code, Prisma known errors -> 409/404,
// anything else -> 500 INTERNAL_ERROR without leaking stack traces.
```

---

## 3. Frontend foundations

- **Routing**: `apps/web/src/App.tsx` lazy-loads pages (`React.lazy` + `Suspense`), so route chunks load on demand.
- **Server state**: TanStack Query caches responses (`useQuery`) and invalidates after mutations (`useMutation` + `queryClient.invalidateQueries`). Example: library status change updates the cached list optimistically in `onMutate` and rolls back in `onError`.
- **Auth state**: `AuthProvider` keeps the short-lived access token in memory and calls `/auth/refresh` on load and after a 401. No tokens in `localStorage`.
- **Realtime**: `RealtimeBridge` connects socket.io-client with `auth: { token }`, path `/api/v1/socket.io`, `transports: ['websocket']`, and invalidates notification queries on `notifications:changed`; on `auth:revoked` it clears auth state.
- **Forms/validation**: React Hook Form + Zod where used; accessible labels, error roles, and disabled states.
- **Styling**: `apps/web/src/styles.css` uses CSS variables, `[data-theme]`, responsive breakpoints (header collapses at 1100 px, mobile tabs, stamp hidden <420 px after the visual audit), and `prefers-reduced-motion`.
- **Charts**: Recharts with tooltips plus accessible HTML fallback tables in `Analytics.tsx`.
- **New pages from Phase 1**: `Journal.tsx` (date range, calendar grid, milestone list), Discover filters/saved searches/history/autocomplete, Settings OAuth linking/preferences/avatar upload, Profile favorites/avatar/banner, Notifications preferences.

### Design system

Reusable CSS classes (`.btn`, `.card`, `.field`, `.tabs`, `.skeleton`, `.empty`) and shared components in `apps/web/src/components/`. Loading skeletons, empty states, `role="status"` announcements, confirmation dialogs (`ConfirmButton`), toasts. The visual audit (`docs/UI_AUDIT.md`) lists what was measured.

---

## 4. Authentication from first principles

### 4.1 Passwords (beginner)

Hashing is one-way with a salt. GameLog uses Argon2id (`security.ts`):

```ts
export const hashPassword = (password: string) => argon2.hash(password, { type: argon2.argon2id });
```

Why Argon2id: memory-hard, resists GPU cracking, standard recommendation. Why not SHA-256: too fast. Unknown emails still verify against a cached dummy hash to reduce timing differences (`auth/service.ts` `dummyHash`).

### 4.2 Access + refresh tokens (intermediate)

- Access token: JWT (HS256), 15 min, contains `sub` (user), `sid` (session), `iss`, `aud`, `jti`. Kept in JS memory.
- Refresh token: 32 random bytes (base64url), HttpOnly cookie scoped to `/api/v1/auth`; only SHA-256 digest stored in `RefreshToken.digest`.
- Rotation: every refresh consumes the old digest and inserts a new one in one transaction. If a consumed digest is presented, the entire session is revoked (`session-revoked` event disconnects sockets).
- Why DB-backed session: stateless JWTs cannot be revoked before expiry; `authenticateAccessToken` checks `session.revokedAt`, expiry, `suspendedAt`, and `emailVerifiedAt` on every request.

```ts
// apps/api/src/auth/service.ts refresh() core (simplified)
const consumed = await tx.refreshToken.updateMany({
  where: { id: existing.id, consumedAt: null },
  data: { consumedAt: new Date() },
});
if (consumed.count !== 1) {
  await tx.session.updateMany({
    where: { id: session.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  return { kind: 'reused', sessionId: session.id } as const;
}
await tx.refreshToken.create({
  data: { sessionId: session.id, digest: tokenDigest(nextToken), expiresAt: session.expiresAt },
});
```

Tradeoffs to discuss: extra DB read per request; multi-tab concurrent refresh can trigger reuse detection without Web Locks (gap); cookie needs same-site deployment.

### 4.3 Email verification, reset, and deletion (intermediate)

`ActionToken` rows store `digest`, `purpose`, `expiresAt`, `usedAt`. Verification tokens last 24 h; reset 1 h; reauth-delete 10 min. Consumption uses conditional `updateMany` to avoid double-use races. Reset revokes all sessions. Deletion requires the password, or for OAuth-only accounts a fresh `REAUTH_DELETE` token obtained by reauthenticating with the provider.

### 4.4 OAuth (advanced)

`auth/oauth.ts` defines `OAuthClient` with `configured`, `buildAuthorizeUrl`, `exchange`. Real implementation fetches Google token/userinfo and GitHub token/user with `AbortSignal.timeout(8000)`, normalizes profiles, and falls back to `/user/emails` for GitHub. `auth/routes.ts` signs state JWT `{provider, mode, userId?, nonce}` with 10-minute expiry, sets an HttpOnly nonce cookie, and verifies both on callback. Modes: `login`, `link` (signed-in), `reauth` (signed-in, for account deletion). Safety rules:

1. Require verified provider email for login; reject missing/unverified email.
2. Never auto-link by matching email (`ACCOUNT_EXISTS_LINK_REQUIRED`).
3. Reject link if identity belongs to another user or provider already linked to this user.
4. Reject suspended accounts.
5. Generate an available username with numeric suffixes when the base is taken.
6. Tests use a fake `OAuthClient` and a local mock HTTP server (`oauth-client.test.ts`, `features.integration.test.ts`, `edge.integration.test.ts`).

Interview question: why state + nonce cookie? State is a signed CSRF token for the callback; the nonce cookie binds the callback to the browser that started the flow.

---

## 5. Database and Prisma

### 5.1 Schema and normalization

See `docs/DATABASE.md` for the full ER diagram. Core ideas:

- `GameGenre` is a junction table; `Game.rawgId` is a stable external key plus unique constraint.
- `LibraryEntry` has unique `(userId, gameId)` and integer `version` for optimistic concurrency.
- `PlaySession` rows are the single source of truth for playtime; totals are summed per request.
- Composite PKs prevent duplicate likes, follows, blocks, mutes, and collection items.
- `onDelete: Cascade` for owned data, `Restrict` for shared `Game`, `SetNull` for audit/report actors.

### 5.2 Migrations (beginner)

```bash
pnpm db:migrate        # dev only, creates SQL migration
pnpm db:deploy         # CI/production, applies committed migrations
pnpm db:generate       # regenerate Prisma client
```

Migrations in `apps/api/prisma/migrations/`: init, notification actor, activity relations, moderation, core features, perf indexes, drop unused activity index. Never reset shared data.

### 5.3 Concurrency (advanced)

- **Optimistic locking**: `PATCH /library/:id` requires `version`; `updateMany` includes it; 0 rows → `409 STALE_OR_MISSING`. Tested in `app.integration.test.ts`.
- **Serializable transactions**: follow/block inspect both directions (`social/routes.ts`) to avoid write skew.
- **RepeatableRead**: review list + aggregates and JSON export see a consistent snapshot.
- **Unique constraints**: duplicate library adds race to `[201, 409]`; duplicate likes return 200 with one row; notifications use `dedupeKey` + `skipDuplicates`; jobs use `JobRun.jobId @unique`.
- **Derived totals**: editing/deleting a session immediately changes analytics; no counter drift.

### 5.4 N+1 and query shape

Prisma `include`/`select` fetch relations in batched queries; `library/routes.ts` uses `playSession.groupBy` for totals; analytics uses `Promise.all` of independent aggregates. `docs/PERFORMANCE.md` contains EXPLAIN ANALYZE output on the synthetic bench database.

---

## 6. Catalogue, caching, and discovery

`games/provider.ts` handles RAWG with:

- server-only API key (`RAWG_API_KEY`),
- timeout (`AbortSignal.timeout(6000)`),
- retry on 429/5xx with exponential backoff (250ms, 500ms; 3 attempts),
- in-flight request deduplication,
- mapping of genres, tags, platforms, developers, publishers, background image, screenshots, stores,
- clear errors: `503 GAME_PROVIDER_UNCONFIGURED` / `GAME_PROVIDER_UNAVAILABLE`.

`apps/api/src/games/routes.ts` validates query params and wraps calls with `cache.wrap(...)` using keys from `buildCacheKey`. TTLs: list 300 s, autocomplete 60 s, detail/similar 900 s.

`apps/api/src/cache.ts`:

```ts
async function wrap<T>(key: string, ttlSeconds: number, loader: () => Promise<T>): Promise<T> {
  const current = inflight.get(key) as Promise<T> | undefined;
  if (current) return current; // stampede control BEFORE awaiting Redis
  const pending = (async () => {
    const cached = await get<T>(key);
    if (cached !== null) return cached;
    const value = await loader();
    await set(key, value, ttlSeconds);
    return value;
  })();
  inflight.set(key, pending);
  try {
    return await pending;
  } finally {
    inflight.delete(key);
  }
}
```

Degradation: missing `REDIS_URL` → disabled; Redis errors → uncached reads, log throttled to once per 30 s; `/api/v1/ready` reports `redis: "disabled" | "unavailable" | "connected"`.

Discovery features added in Phase 1: autocomplete (`GET /games/autocomplete`), advanced filters (rating range, developer, publisher, tags in addition to existings), saved searches, search history, URL-synced filters in `Discover.tsx`.

---

## 7. Library, journal, reviews, and collections

### Library

- 7 statuses, rating 1–10 (half-stars), favorite, notes, platform, started/completed dates, replay count, visibility PUBLIC/FOLLOWERS/PRIVATE, version.
- Activity events: `GAME_STARTED`, `GAME_COMPLETED`, `FAVORITE_ADDED`, `RATING_SUBMITTED` created transactionally, with the entry's visibility.
- Bulk update (`PATCH /library/bulk`) updates up to 100 entries and emits events only for actually changed statuses.

### Journal and calendar

`journal/routes.ts` requires auth and a date range (`from`, `to`, optional IANA `timeZone`). It uses `dateBounds` from `analytics/time.ts` (Temporal polyfill) to convert local calendar dates to UTC instants, aggregates sessions into day/month buckets using `Intl.DateTimeFormat('en-CA', ...)`, and returns milestones. `GET /journal/calendar?month=YYYY-MM` returns `firstWeekday`, `daysInMonth`, and per-day session/minutes/games. Sessions record `playedAt` (not future), `durationMin` 1–1440, `platform`, `progress` 0–100, `milestone`, `notes`. A milestone or `progress === 100` creates a `GAMEPLAY_MILESTONE` activity event.

### Reviews and comments

Upsert one review per `(user, game)`, rating 1–10, spoiler flag, sorting (`recent`, `liked`, `highest`, `lowest`), filters (`minRating`, `maxRating`, `spoilers=include|exclude|only`, `friends=true` requiring auth). List + average + distribution run in a `RepeatableRead` transaction. Helpful likes are idempotent (`ReviewLike` composite PK) and create a `REVIEW_LIKE` notification via preference-aware creation. Comments support `parentId` replies (must belong to same review and be visible); notification kinds `COMMENT` or `REPLY`; `@username` mentions notify visible, non-suspended, non-blocked recipients excluding the actor and the direct recipient; dedupe keys prevent duplicates.

### Collections

Visibility `PRIVATE`/`FOLLOWERS`/`PUBLIC`; missing, private, or blocked collections return 404. Creating a collection emits `COLLECTION_CREATED`; adding games is idempotent. Shareable route `/collections/:id` in the web app.

---

## 8. Social graph, privacy, feed, mute

- **Follow**: self-follow rejected; blocked either direction → 404; private target → PENDING with `FOLLOW_REQUEST` notification; otherwise ACCEPTED with `FOLLOW`. Serializable transaction; duplicate follow idempotent; notification only on new follow.
- **Accept/reject**: only pending requests; accept notifies follower (`FOLLOW_ACCEPTED`); reject deletes.
- **Block**: prevents follows both ways, removes existing follows, hides profiles/lists/feed/notifications/reviews users from each other (`privacy.ts` `visibleUser`).
- **Mute**: one-way hidden feed content; profile shows `isMuted`; list at `/social/mutes`.
- **Profile visibility**: `isPrivate` hides bio, counts, and requires accepted follow for followers/following lists; OAuth/owned info separate.
- **Feed** (`social/feed.ts`): viewer's own events plus accepted followees' events where user is not suspended, not blocked (either direction), not muted by viewer, and entry visibility is PUBLIC/FOLLOWERS or the event is a review. Cursor is validated against the same `where` filter; page size 20 with `take: 21`.

Read-time vs write-time tradeoff: read-time keeps privacy immediate and avoids fan-out; write-time scales reads at the cost of amplification and stale privacy copies. Hybrid timeline is the scale path.

---

## 9. Notifications and realtime

Notification kinds: `FOLLOW`, `FOLLOW_REQUEST`, `FOLLOW_ACCEPTED`, `REVIEW_LIKE`, `COMMENT`, `REPLY`, `MENTION`, `RELEASE_ALERT`.

`notifications/create.ts` maps each kind to a `User` preference column (`notifyFollow`, ...). If the recipient disabled it, no row is written. Unknown kinds bypass the preference check. `createMany({ skipDuplicates: true })` plus unique `dedupeKey` prevents duplicates.

Inbox: cursor pagination (`take 21`, 20 returned, `nextCursor`), unread count, visible-notification filter excludes blocked/suspended actors and applies to list, read-all, and mark-read. Preferences API GET/PATCH.

Realtime: sockets authenticate with the same access token (`authenticateAccessToken`); join rooms `user:<id>` and `session:<id>`; expire via timer; `notifications:changed` hint after commit; `session-revoked`/`user-sessions-revoked` disconnect sockets. Process-local emitter only; multi-instance needs Redis adapter.

---

## 10. Recommendations (intermediate to advanced)

See `docs/RECOMMENDATION_ENGINE.md`. Summary:

- Game vector: genres (1.0), tags (0.6), platforms (0.7), developers (0.5).
- Evidence weights: `max(0, ratingHalf/10 - 0.3) + favorite`; profile favorites add genres 1.2 and platforms 0.8.
- Score: `0.85 * cosine(user, game) + 0.15 * collaborative(rawgId)`.
- Collaborative: neighbours sharing liked games, at least 2, count/max normalized, excludes library games.
- Diversity: greedy re-rank with `-0.12 * timesPrimaryGenreSelected`.
- Explanations: at most 3 real matched signals; collaborative-only and popularity fallbacks.
- Evaluation: synthetic deterministic 30 users / 80 games, 70/30 split, popularity baseline now uses training-only counts. Verified metrics: model P@10 0.1867, R@10 0.5028, NDCG@10 0.4019, coverage 0.95; baseline 0.0633 / 0.1639 / 0.1339 / 0.1875. Not real-user data.

Walkthrough question: what happens for a new user with no library and no favorite genres? `liked` empty, `evidence` empty, `preferences` empty, `coldStart: true`, candidates still ranked by collaborative (none) and fallback explanation. `personalized: false`.

---

## 11. Analytics, time zones, and exports

- `analytics/time.ts` uses `@js-temporal/polyfill` to compute UTC `[start, end)` from local dates in an IANA timezone, handling DST transitions. Unit tests in `analytics/time.test.ts`.
- `GET /analytics/summary`: parallel aggregates — status counts, session minutes, average rating, favorite genres (top 5 via GameGenre + Genre names), top platforms, most-played games, review likes/comments received. Completion % = completed / played statuses.
- `GET /analytics/activity`: raw parameterized SQL `AT TIME ZONE` daily grouping for the user's session timezone, monthly rollup, longest streak via `longestStreak(dailyDates)`, rating distribution.
- Exports: JSON inside `RepeatableRead` (profile without secrets, library with sessions, reviews) and CSV with UTF-8 BOM and formula-injection escaping.

Known outlier: one analytics benchmark sample took ~2.1 s (P99 2112 ms) while median was ~13 ms. This is treated in `docs/PERFORMANCE.md` as a cold-path/scheduling outlier, not a stable P99; improvements (materialized summary or cache) are listed. Re-run benchmarks before quoting numbers.

---

## 12. Background jobs and worker

`jobs/queues.ts`: queue `gamelog-jobs`, repeatable schedules via `upsertJobScheduler` — release alerts hourly, cleanup 6-hourly, analytics aggregate and recommendation generation daily. Default attempts 5, exponential backoff 2 s, bounded retention. Worker (`worker.ts`) runs concurrency 2, writes `JobRun` rows via `runTrackedJob` (unique jobId per attempt prevents duplicates), heartbeat every 10 s, `/health` on `WORKER_PORT` (3002), graceful shutdown. Tests cover processors, schedule registration, tracking, duplicate skip, failure recording.

Processor map:

| Name                        | Action                                                                                                                  |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `release-alerts`            | wishlist games releasing within `RELEASE_ALERT_DAYS` → `RELEASE_ALERT` notification with dedupe `release:user:game:day` |
| `cleanup-expired`           | delete expired sessions/tokens                                                                                          |
| `analytics-aggregate`       | counts snapshot                                                                                                         |
| `recommendations-generated` | counts users with liked entries (placeholder)                                                                           |
| `metadata-refresh`          | refresh 3 recent games from RAWG when configured                                                                        |
| `email-delivery`            | send ad-hoc email via mailer                                                                                            |

---

## 13. Security (all levels)

Controls: Argon2id, hashed single-use tokens, session-backed JWT, Cookie flags, Origin guard, CSRF header, CORS allowlist, Helmet, 32 KB JSON limit, Zod validation everywhere, rate limits, RBAC + ownership queries, privacy filters, CSV escaping, Pino redaction, MIME-sniffed uploads with size/type limits, production config guards (`https` origin, non-default secret, test catalogue forbidden outside test). Full list and gaps: `docs/SECURITY.md`.

Think like an attacker:

- Can I read another user's private entry? Queries always include `userId`; visibility filters in feed/reviews/collections.
- Can I mark a hidden notification read? Filter applied (test added after audit).
- Can I link my GitHub to someone else's account? OAuth link rejects identities owned by others.
- Can I delete a passwordless account without reauth? No; requires 10-minute single-use reauth token.
- Can I inject CSV formulas? `csvValue()` prefixes dangerous first characters.

---

## 14. Testing and verification

| Suite                       | Command                                                          | Count observed                                     |
| --------------------------- | ---------------------------------------------------------------- | -------------------------------------------------- |
| API tests                   | `pnpm --filter @gamelog/api test`                                | 58 tests / 11 files                                |
| Coverage                    | `pnpm --filter @gamelog/api test:coverage`                       | 95.62% stmts / 86.93% branches (core include list) |
| Web tests                   | `pnpm --filter @gamelog/web test`                                | 24 tests / 3 files                                 |
| E2E                         | `pnpm test:e2e`                                                  | 11 tests (1 journey + 10 feature scenarios)        |
| Format/lint/typecheck/build | `pnpm format:check && pnpm lint && pnpm typecheck && pnpm build` | see final report                                   |

Test database guard: `TEST_DATABASE_URL` must be local and end in `_test`. Never point it at real data.

Coverage technique used: unit tests for pure logic (engine, collaborative, evaluation, notifications, cache, time, OAuth client against a mock server) and integration tests for error branches (OAuth callback state/mismatch/conflicts, social lists, library edge cases, notification pagination, feed cursors, CSV escaping, socket handshakes). No coverage exclusions or thresholds were changed.

---

## 15. Performance and scaling

Measured benchmark setup and results: `docs/PERFORMANCE.md` (isolated `gamelog_bench`, 1,000 users / 5,000 games / 20,000 entries / 10,000 reviews / 30,000 likes / 20,000 follows / 5,000 activity events; synthetic; local Docker; Node fetch runner). Honest points:

- Cached catalogue reads were faster than uncached (2.30 ms vs 5.08 ms in the earlier sequential run) with the fixture provider; not an external RAWG claim.
- Analytics P99 had a ~2.1 s outlier; median ~13 ms. Re-run with warm-up and more samples before drawing conclusions.
- Review P99 had a 333 ms outlier with 35 ms median.
- The library index did not measurably speed 20-row queries; it is kept for growth.
- Trial feed index made queries slower and was removed.
- No load test with k6/VUs and no production hardware measurement exist.

Scaling path: see `docs/SYSTEM_DESIGN.md` (1k → 10k → 100k → 1M) and `docs/PERFORMANCE.md` §5. Distinguish current single-instance implementation from hypothetical replicas, Redis adapter, read replicas, partitioning, and search services.

---

## 16. Deployment and operations

Prepared, not deployed: `render.yaml` (API, worker, optional static web), `vercel.json` (Vite build, `/api/*` rewrite, SPA fallback, headers), `deploy/production.env.example`, `.github/workflows/ci.yml`, `.github/workflows/deploy.yml` (manual, protected `production` environment), `docs/DEPLOYMENT_CHECKLIST.md` (providers, free-tier caveats, credentials, smoke tests, rollback), `docs/BACKUP_AND_RECOVERY.md`, `docs/MONITORING.md`, `docs/TROUBLESHOOTING.md`.

Free-tier reality: Render free web services sleep and have ephemeral disk; background workers are paid; Neon/Vercel/Upstash/Cloudinary/Sentry free tiers have limits and usage terms that must be re-checked at signup. Vercel Hobby is for personal/non-commercial use. The Vercel `/api/*` rewrite handles REST, but WebSocket upgrades through external rewrites need verification; Render static web with a rewrite or a custom domain proxy is the safer same-site path.

---

## 17. What is still missing or blocked

- Real credentials: RAWG key (live catalogue), Google/GitHub OAuth, Cloudinary, production SMTP, cloud accounts, Sentry DSN.
- Authorization: pushing, remote CI runs, deployment, paid plans.
- Engineering follow-ups: multi-instance Socket.IO Redis adapter, cross-tab Web Locks refresh coordination, distributed rate limits, recommendation snapshot persistence, real-user recommendation evaluation, k6 concurrency benchmark, richer analytics caching, automated accessibility checks.
- All synthetic evaluation/benchmark results must be labelled synthetic. All delivery/build claims must come from actual runs recorded in `docs/ACCEPTANCE_AUDIT.md`, `docs/PERFORMANCE.md`, `RESUME_BULLETS.md`.

---

## 18. Learning path checklist

1. Read `apps/api/src/app.ts` top to bottom; trace one GET and one mutation.
2. Read `security.ts`, `auth/service.ts`, `auth/routes.ts`; draw the refresh rotation sequence yourself.
3. Read `prisma/schema.prisma`; write the SQL for duplicate library prevention and feed filtering.
4. Read `library/routes.ts` and explain optimistic locking and event emission.
5. Read `recommendations/engine.ts`; compute cosine similarity by hand for a 2-feature example.
6. Read `cache.ts`; explain why `inflight.get` happens before `await get`.
7. Read `worker.ts` and `jobs/*`; explain idempotency and retry behavior.
8. Run all tests and reproduce one coverage table; open `coverage/index.html` for uncovered lines.
9. Run `evaluate-recommendations.ts`; explain metrics and the training-only popularity baseline fix.
10. Read `docs/DEPLOYMENT_CHECKLIST.md` and list exactly which secrets you need.
