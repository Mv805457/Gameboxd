# GameLog Interview & Placement Preparation Guide

All answers below describe **what is actually implemented in this repository** and explicitly call out limitations and future work. Do not claim features or metrics that are not verified.

---

## 1. Elevator Pitches

### 30-Second Introduction

> “GameLog is a full-stack social gaming platform built with React, TypeScript, Express, Prisma, PostgreSQL, Redis, and Socket.IO. Players track their gaming library and play sessions, write half-star reviews, curate public or private collections, follow friends with privacy and blocking controls, get real-time notifications, inspect timezone-aware analytics, and receive content-based recommendations. I focused heavily on production fundamentals: Argon2id auth with rotating refresh tokens and replay detection, optimistic concurrency, transactional writes, RBAC moderation, and automated PostgreSQL integration tests.”

### 60-Second Introduction

> “I built GameLog as a modular monolith in a pnpm TypeScript monorepo. The frontend uses React 19, Vite, TanStack Query, React Router, and Recharts; the backend runs Express 5 with Zod validation, Prisma ORM, PostgreSQL, optional Redis cache-aside caching, and Socket.IO.
>
> Instead of stopping at CRUD, I solved real backend problems: session-backed JWTs paired with HttpOnly rotating refresh cookies that detect token reuse and revoke sessions; optimistic locking on library updates so two tabs cannot overwrite each other; derived playtime totals summed directly from session rows; composite unique keys and transactions to eliminate duplicate likes or library entries under concurrent requests; and a privacy-aware social feed that enforces blocks and private accounts inside database queries.”

### 2-Minute Technical Walkthrough

1. **Architecture**: Modular monolith (`apps/web`, `apps/api`) with clear domain modules (`auth`, `games`, `library`, `collections`, `reviews`, `social`, `notifications`, `realtime`, `recommendations`, `analytics`, `moderation`).
2. **Auth & Security**: Argon2id hashing, 15-minute signed HS256 access tokens held only in JS memory, 30-day rotating opaque refresh tokens stored as SHA-256 digests in PostgreSQL inside HttpOnly cookies, Origin + `X-GameLog-Request: 1` CSRF checks, Helmet headers, Pino redaction, rate limiting on auth routes.
3. **Data Integrity**: 20 normalized PostgreSQL models managed by Prisma migrations. Key constraints prevent duplicates (`(userId, gameId)` on `LibraryEntry` and `Review`, composite PKs on `ReviewLike`, `Follow`, `Block`, `GameGenre`, `CollectionGame`).
4. **Concurrency & Realtime**: Optimistic `version` checks on library edits (`409 STALE_OR_MISSING`), `Serializable` transactions on follow/block transitions, `RepeatableRead` snapshots for review pagination + aggregate ratings and JSON exports, and transactional notification persistence followed by authenticated Socket.IO invalidation hints.
5. **Caching & Resilience**: Optional Redis cache-aside (`apps/api/src/cache.ts`) with canonicalized keys, bounded TTLs, per-process in-flight promise deduplication for stampede control, and graceful fallthrough when Redis is unavailable. RAWG proxy adds timeouts, exponential backoff on 429/5xx, and strict server-side key isolation.
6. **Honest Gaps**: OAuth providers, image uploads, multi-instance Socket.IO Redis adapter, cross-tab Web Locks refresh coordination, and live cloud deployment still require provider credentials and follow-up work.

---

## 2. Core Engineering Q&A (Grounded in Actual Code)

### Architecture & Technology Choices

1. **Why a modular monolith instead of microservices?**
   A single deployable API shares database transactions directly (e.g., creating a review + activity event or resolving a report + writing an audit log) without distributed transactions or network latency. Modules stay cleanly separated under `apps/api/src/<domain>` so extraction remains feasible later.
2. **Why PostgreSQL instead of MongoDB?**
   GameLog is highly relational: users, sessions, library entries, play sessions, reviews, comments, follows, blocks, collections, reports, and audit logs. Foreign keys, composite primary keys, transactions, and SQL aggregations (`GROUP BY`, `AT TIME ZONE`, `SUM`) enforce invariants directly at the database layer.
3. **Why TypeScript strict mode across both apps?**
   Compile-time contracts catch mismatched props, response shapes, and nullability early, while Zod enforces runtime validation at HTTP boundaries.
4. **Why Express 5 instead of Next.js API routes or NestJS?**
   Express gives explicit, transparent control over middleware ordering (Pino → Helmet → Origin → CORS → JSON limit → CSRF header → Rate limit → Routes → Error handler), which is ideal for learning HTTP internals and integrating Socket.IO on the same Node HTTP server.
5. **Why Prisma ORM?**
   Prisma gives typed queries, declarative schema modeling (`apps/api/prisma/schema.prisma`), reproducible SQL migrations, and clean transaction helpers, while still allowing parameterized raw SQL (`$queryRaw`) for timezone-sensitive analytics aggregations.
6. **Why TanStack Query on the frontend?**
   It handles server-state caching, request cancellation via `AbortSignal`, stale invalidation after mutations, optimistic updates with rollback, and background refetching cleanly without dumping API payloads into global client state.
7. **Why Vite instead of Create React App?**
   Fast ES-module dev server, native TypeScript support, clean code splitting via `React.lazy`, and a lightweight production bundle served by Nginx inside Docker.
8. **Why Recharts for analytics?**
   Composable React SVG charts with tooltips and accessibility layer support, paired with accessible HTML fallback tables right underneath in `apps/web/src/pages/Analytics.tsx`.
9. **Why Redis for caching but NOT for sessions or user data?**
   PostgreSQL stays the single source of truth for auth, privacy, and user state so revocations and blocks take effect immediately. Redis accelerates public, immutable-ish RAWG catalogue responses and degrades gracefully if down.
10. **Why keep `apps/api` and `apps/web` in a pnpm monorepo?**
    Single lockfile, shared linting/formatting/TypeScript configs, easy parallel dev commands, and atomic cross-stack changes in one commit.

### Authentication & Security

11. **How does login work end to end?**
    `POST /api/v1/auth/login` verifies the email and Argon2id password hash (using a dummy hash when the user doesn't exist to reduce timing signals), requires a verified email and non-suspended account, creates a `Session` + `RefreshToken` digest in PostgreSQL, sets the HttpOnly `gamelog_refresh` cookie scoped to `/api/v1/auth`, and returns a 15-minute JWT access token held in React memory.
12. **Why Argon2id instead of bcrypt or SHA-256?**
    SHA-256 is fast and vulnerable to GPU brute-forcing. Argon2id is memory-hard and resists both GPU cracking and side-channel attacks.
13. **Why store only SHA-256 digests of refresh and action tokens in PostgreSQL?**
    High-entropy random tokens (256 bits) do not need Argon2id; fast cryptographic hashing protects against database leaks so an attacker cannot replay active tokens from a stolen DB dump.
14. **How does refresh-token rotation and replay detection work?**
    On `POST /api/v1/auth/refresh`, inside a transaction, GameLog marks the presented digest `consumedAt = now()` using a conditional `updateMany({ where: { id, consumedAt: null } })` and inserts a new digest. If the token was already consumed (or two requests race and `count !== 1`), the entire session is revoked and `session-revoked` disconnects active sockets.
15. **What is the multi-tab tradeoff of rotating refresh tokens?**
    Two browser tabs refreshing simultaneously with the same cookie can trip replay detection and log the user out. The standard fix is cross-tab synchronization using the Web Locks API or BroadcastChannel.
16. **Why do you check the PostgreSQL `Session` row on every protected request?**
    Stateless JWTs cannot be revoked immediately before expiry. Checking `session.revokedAt`, `session.expiresAt`, `suspendedAt`, and `emailVerifiedAt` in `apps/api/src/security.ts` gives instant revocation for logout, password reset, and admin suspension.
17. **How do you mitigate CSRF?**
    Defense in depth: `SameSite=Lax` HttpOnly cookie, strict `Origin === config.WEB_ORIGIN` validation, and requiring the custom header `X-GameLog-Request: 1` on all non-GET/HEAD/OPTIONS API requests (browsers block cross-origin custom headers without CORS preflight approval).
18. **How do you mitigate XSS?**
    React auto-escapes rendered text, Helmet sets security headers, external website links in `GameDetail.tsx` are validated to allow only `http:`/`https:`, and CSV exports prefix cells starting with `=`, `+`, `-`, `@`, `\t`, or `\r` to defend against spreadsheet formula injection.
19. **How do password resets stay safe?**
    Reset tokens expire in 1 hour, are single-use via conditional `updateMany`, invalidate all outstanding reset tokens for that user, update the password hash, revoke all active sessions, and disconnect live Socket.IO connections. Responses never reveal whether an email exists.
20. **How do you avoid leaking secrets in logs?**
    Pino redacts `req.headers.authorization`, `req.headers.cookie`, and `res.headers.set-cookie` in `apps/api/src/app.ts`. The RAWG API key never leaves the server.

### Database & Concurrency

21. **How do you prevent duplicate library entries under concurrent requests?**
    A database-level `@@unique([userId, gameId])` constraint on `LibraryEntry`. Application-level "check then insert" alone has a race condition; the unique index is authoritative.
22. **Why commit `persistGame` before the `LibraryEntry` transaction?**
    As documented in `apps/api/src/library/routes.ts`, committing the shared catalogue upsert first avoids holding a shared `Game` row lock across competing library inserts from multiple users.
23. **How does optimistic concurrency work on library updates?**
    Every `LibraryEntry` has an integer `version` starting at 1. `PATCH /library/:id` requires the client's `version` and executes `updateMany({ where: { id, userId, version }, data: { ...data, version: { increment: 1 } } })`. If another client updated the row first, `count === 0` and the API returns `409 STALE_OR_MISSING`.
24. **How do playtime totals stay consistent when sessions are edited or deleted?**
    There is no mutable `totalMinutes` column stored on `LibraryEntry`. Totals are summed dynamically from authoritative `PlaySession` rows using `groupBy` / `aggregate` — eliminating drift by design.
25. **How do you prevent duplicate review likes?**
    `ReviewLike` uses a composite primary key `@@id([userId, reviewId])` and `PUT /reviews/:id/like` runs `createMany({ skipDuplicates: true })`, making repeated or concurrent likes idempotent.
26. **Why use `RepeatableRead` in `GET /reviews` and `GET /analytics/export.json`?**
    Fetching the page of reviews, average rating, and distribution (or profile + library + reviews during export) inside a single `RepeatableRead` snapshot guarantees the items and aggregates agree with each other even under concurrent writes.
27. **Why use `Serializable` isolation on follow/block mutations?**
    Follow and block checks inspect both directions of the relationship (`blocker/blocked` and `follower/followed`). `Serializable` prevents write skew where user A follows user B in the exact moment user B blocks user A.
28. **How do you avoid N+1 queries?**
    Use Prisma `include`/`select` for related records and batch aggregations (e.g., `playSession.groupBy({ by: ['entryId'], where: { entryId: { in: ids } } })` in `library/routes.ts`) instead of querying per row in a loop.
29. **What is the difference between `onDelete: Cascade`, `Restrict`, and `SetNull` in your schema?**
    Owned rows like `Session`, `LibraryEntry`, and `CollectionGame` cascade when a parent `User` or `Collection` is deleted. Shared `Game` records use `Restrict` so deleting a game cannot silently wipe user history. `Report.reporterId`, `Report.resolvedById`, and `AuditLog.actorId` use `SetNull` so moderation records survive account deletion.
30. **Why store both `DATABASE_URL` and `DIRECT_URL`?**
    Managed PostgreSQL providers (like Neon with PgBouncer) use pooled URLs for app traffic and direct non-pooled URLs for schema migrations.

### Social, Realtime, Recommendations & Analytics

31. **How does the activity feed enforce privacy and blocks?**
    `apps/api/src/social/feed.ts` pushes filtering directly into the Prisma `WHERE` clause: only the user's own events or accepted, non-suspended, non-blocked followees' events whose entries are `PUBLIC`/`FOLLOWERS` (or reviews). The cursor itself is also verified against the viewer's `where` filter to prevent probing hidden event IDs.
32. **Feed on read vs. feed on write — why did you choose fan-out on read?**
    GameLog is a small/medium-scale app; querying recent events from accepted followees using indexed `(userId, createdAt, id)` avoids write amplification and makes privacy changes (private profile, block, visibility switch) take effect instantaneously with zero stale fan-out copies.
33. **How do real-time notifications avoid losing messages when a user is offline?**
    The authoritative notification row is inserted into PostgreSQL inside the same transaction as the follow, like, or comment. After commit, Socket.IO sends only a lightweight `notifications:changed` hint. On hint or reconnect, the client fetches the persisted inbox via REST.
34. **What breaks if you scale Socket.IO to multiple API instances?**
    The current event emitter (`apps/api/src/realtime/events.ts`) is process-local. Multi-instance delivery requires a Redis Socket.IO adapter or a transactional outbox worker publishing across nodes.
35. **How does the recommendation engine work?**
    `apps/api/src/recommendations/engine.ts` builds a weighted genre preference vector from the user's highly rated or favorited library games, scores candidate catalogue games using **cosine similarity**, applies a **diversity penalty** so one genre doesn't dominate all slots, excludes already-owned games, and emits evidence-backed reasons tied to actual matching genres/titles.
36. **How do you handle the cold-start problem in recommendations?**
    Users without rated or favorited games have no preference vector yet, so the engine falls back transparently instead of inventing bogus explanations.
37. **How is recommendation evaluation guarded against data leakage?**
    The offline harness (`apps/api/src/recommendations/evaluation.ts` and `scripts/evaluate-recommendations.ts`) uses a leave-last-out split on explicitly labeled **synthetic** fixtures — never presenting synthetic numbers as real-user quality.
38. **How do analytics handle time zones and DST?**
    `apps/api/src/analytics/time.ts` uses `@js-temporal/polyfill` (`Temporal.ZonedDateTime`) to convert local calendar boundaries in the user's IANA timezone into exact UTC timestamps before running PostgreSQL `AT TIME ZONE` grouping.
39. **How is caching structured to prevent stampedes?**
    `apps/api/src/cache.ts` tracks in-flight loader promises keyed by canonical cache key so simultaneous misses for the same game list/detail share one upstream request.
40. **What happens when RAWG goes down or the API key is missing?**
    Missing key returns `503 GAME_PROVIDER_UNCONFIGURED`. Upstream timeouts (6s), `429`, and `5xx` retry up to 3 times with exponential backoff (250ms, 500ms) and then return `503 GAME_PROVIDER_UNAVAILABLE` — never fabricating fake games in production.

### Scaling, DevOps & Tradeoffs

41. **How would you scale GameLog from 1k to 100k users?**
    Add a shared Redis adapter for Socket.IO, enable Redis rate-limit store instead of process-local memory, run read replicas for analytics/feed queries, add cursor pagination to remaining capped lists, move email sending and scheduled jobs to BullMQ/worker processes, and add CDN caching for media and frontend assets.
42. **How would you scale to 1M+ users?**
    Introduce hybrid fan-out (on-write for regular users, on-read for celebrity accounts), materialize pre-aggregated analytics tables, partition `ActivityEvent`/`Notification`/`PlaySession` by time or user, run dedicated recommendation workers with offline batch scoring, and deploy multi-region read replicas with automated failover.
43. **How do you run maintenance jobs without paying for an always-on worker dyno?**
    `apps/api/scripts/cleanup.ts` (`pnpm --filter @gamelog/api jobs:cleanup`) is an idempotent script that prunes expired sessions, consumed refresh tokens, and expired action tokens. It runs cleanly on a scheduled cron job or GitHub Actions schedule at zero extra dyno cost.
44. **What would you redesign with more time?**
    Add Web Locks cross-tab refresh coordination, replace remaining 100-row list caps with cursor pagination, wire OAuth (Google/GitHub) and object storage (Cloudinary), add Redis-backed distributed rate limiting, expand OpenAPI response schemas, and capture automated Lighthouse/k6 benchmarks.

---

## 3. Additional Rapid-Fire Interview Checklist (110+ Topics to Practice)

Practice answering each in 2–4 sentences referencing the exact GameLog file:

### React & Frontend

45. How does `React.lazy` + `Suspense` split bundles in `apps/web/src/App.tsx`?
46. Why does `AuthProvider` keep `accessToken` in memory instead of `localStorage`?
47. How does `AbortSignal` in TanStack Query prevent stale search race conditions?
48. How do optimistic updates roll back on server failure in `apps/web/src/pages/Library.tsx`?
49. Controlled vs uncontrolled form inputs in `AuthPage.tsx` and `Settings.tsx`.
50. Why pass `key={review.id}` instead of array index when rendering lists?
51. How do `useEffect` cleanup functions prevent socket leaks in `RealtimeBridge`?
52. How does CSS custom property theming (`[data-theme='light']`) work without re-rendering components?
53. How does `prefers-reduced-motion` protect users in `apps/web/src/styles.css`?
54. Why include a `.skip-link`, `aria-label`, `role="status"`, and fallback HTML tables beside Recharts?
55. What is React reconciliation and how does Virtual DOM diffing decide updates?
56. Explain the JS event loop: call stack, microtasks (`Promise`), macrotasks (`setTimeout`), rendering frames.
57. Why use `encodeURIComponent` when building profile/query URLs?
58. Why avoid rendering arbitrary HTML via `dangerouslySetInnerHTML`?
59. Difference between client state (`useState`) and server state (TanStack Query).
60. How does `window.location.href` sharing work for public collections in `Collections.tsx`?

### Express, Node.js & APIs

61. Why `app.disable('x-powered-by')`?
62. Order of Express middleware matters — what happens if `errorHandler` is mounted before routes?
63. Express 5 async error forwarding vs Express 4 try/catch wrappers.
64. Difference between `401 Unauthorized` and `403 Forbidden` (give GameLog examples).
65. Difference between `409 Conflict` and `400 Bad Request` (give GameLog examples).
66. Difference between `PUT` (idempotent review upsert / like) and `POST` (create collection / report).
67. Why return `404` instead of `403` when accessing a blocked user's profile or private collection?
68. Why cap JSON body size at `32kb` in `apps/api/src/app.ts`?
69. How does `X-Request-Id` help debug production errors?
70. What does `server.listen` binding `0.0.0.0` vs `127.0.0.1` do inside Docker?
71. Why implement graceful shutdown on `SIGTERM` and `SIGINT`?
72. What is `.unref()` on the shutdown fallback timeout in `apps/api/src/server.ts`?
73. Difference between liveness (`/health`) and readiness (`/ready`) probes.
74. Why keep Swagger UI CSP relaxed only on `/api/v1/docs` instead of globally?
75. How does API versioning (`/api/v1`) protect existing clients?

### Databases & SQL

76. Explain 1NF, 2NF, 3NF using `Game`, `Genre`, and `GameGenre`.
77. Why is `GameGenre` a junction table instead of a text array column?
78. Explain ACID properties using a review submission + activity event transaction.
79. Dirty reads vs non-repeatable reads vs phantom reads vs write skew.
80. Why index `(userId, status, updatedAt)` on `LibraryEntry`?
81. Why index `(userId, createdAt, id)` on `ActivityEvent` for cursor pagination?
82. Why index `(entryId, playedAt)` on `PlaySession`?
83. Offset pagination vs cursor pagination — tradeoffs for feeds vs library search.
84. Difference between `INNER JOIN` and `LEFT JOIN` (e.g., `PlaySession` + `LibraryEntry`).
85. What is a covering index and when can PostgreSQL do an Index-Only Scan?
86. How do you read an `EXPLAIN ANALYZE` output (`Seq Scan` vs `Index Scan`, cost, actual rows)?
87. What is a deadlock and how does consistent lock ordering reduce it?
88. What does `prisma migrate deploy` do differently from `prisma migrate dev`?
89. Why never run `prisma migrate reset` in production?
90. Explain connection pooling and why serverless functions exhaust PostgreSQL connections quickly.

### Security & Networking

91. Trace a full HTTPS request: DNS → TCP 3-way handshake → TLS handshake → HTTP → response.
92. `HttpOnly`, `Secure`, and `SameSite=Lax` cookie attributes explained.
93. Why does CORS exist, and why doesn't `curl` enforce CORS?
94. Simple request vs CORS preflight (`OPTIONS`) request.
95. WebSocket upgrade handshake over HTTP (`ws://` / `wss://`).
96. How does Helmet protect against clickjacking, MIME sniffing, and downgrade attacks?
97. What is timing-attack resistance and how does `dummyHash` in `auth/service.ts` help?
98. What is horizontal privilege escalation (IDOR) and how does `where: { id, userId: req.auth!.userId }` block it?
99. What is vertical privilege escalation and how does `requireRole('ADMIN')` block it?
100.  Why validate `req.params`, `req.query`, AND `req.body` with Zod?
101.  What is SSRF and why is URL validation / fixed upstream host (`https://api.rawg.io/api`) important?
102.  What is formula injection in CSV exports and how does `csvValue()` neutralize it?
103.  Why validate `WEB_ORIGIN` starts with `https://` in production (`config.ts`)?
104.  Why guard `TEST_CATALOG === 'true'` so it throws outside `NODE_ENV=test`?
105.  How does reverse proxying `/api` in Vite/Nginx avoid third-party cookie problems?

### Data Structures & Algorithms

106. Time complexity of cosine similarity for sparse genre vectors: O(|G|).
107. Time complexity of building canonical cache keys: O(k log k) for k query params.
108. How does longest-streak computation work on sorted unique active dates? O(n) linear scan.
109. Why use a `Map` for in-flight deduplication and playtime totals? O(1) average lookup.
110. Why bound `daysInRange` to 1096 days in `Analytics.tsx`? Prevent client OOM on huge date spans.
111. Why use a diversity penalty during recommendation ranking? Greedy re-ranking avoids homogeneous results.
112. Hash map vs Set vs Priority Queue — where each fits in social/recommendation systems.
113. Why bound query page sizes (`max(40)`, `take: 100`)? Prevent memory and bandwidth exhaustion.

### DevOps, Testing & Operations

114. Multi-stage Docker builds — why build in one stage and copy artifacts to a smaller runtime stage?
115. Why run containers as non-root users?
116. Why `pnpm install --frozen-lockfile` in CI?
117. Why isolate integration tests against a dedicated `*_test` database and refuse other names?
118. Unit vs integration vs frontend component vs E2E vs concurrency tests — what each catches.
119. Why mock RAWG in automated tests instead of calling the live API?
120. What does `docker compose down -v` destroy that `docker compose down` preserves?
121. Explain blue/green vs rolling deployment and zero-downtime additive migrations.
122. Why test backup _restores_, not just backup creation?
123. What metrics matter in a k6 load test (RPS, P50/P95/P99 latency, error rate, cache hit rate)?
124. Difference between cache hit rate and origin offload ratio.
125. CAP theorem applied to Redis cache (AP/ephemeral) vs PostgreSQL primary (CP/consistent).

### Behavioral & Project Ownership

126. Tell me about a bug you discovered while testing. _(Reference the search/navigation race and Docker `127.0.0.1` web health probe fix documented in `PROGRESS.md`/`PROJECT_STATE.md`.)_
127. Tell me about a security mistake you avoided. _(Never storing RAWG key in browser, never keeping JWTs in localStorage, never running synthetic catalog outside `NODE_ENV=test`.)_
128. How do you handle incomplete third-party integrations? _(Fail fast with `503`, keep explicit attribution, use labeled test-only synthetic fixtures.)_
129. What trade-off did you knowingly accept to ship? _(Process-local Socket.IO bus and auth rate limiter, single-tab refresh rotation, scheduled cleanup script instead of paid always-on worker.)_
130. How do you verify your own code isn't lying? _(No fabricated metrics/screenshots, dedicated `_test` DB checks, `typecheck` + `lint` + `build` + Playwright E2E.)_

---

## 4. System Design Evolution Exercise

Sketch this whiteboard flow during interviews:

```text
Client (React PWA on CDN)
   │ HTTPS (Same-site reverse proxy / custom domain)
   ▼
Load Balancer / API Gateway
   ├── Stateless API Replicas (Express + Prisma + Socket.IO w/ Redis Adapter)
   │      ├── PostgreSQL Primary (Writes) + Read Replicas (Analytics / Feeds)
   │      ├── Redis Cluster (Cache-aside + Rate Limiting + Pub/Sub + BullMQ)
   │      └── External APIs (RAWG via circuit breaker, Cloudinary, SMTP, OAuth)
   └── Worker Pool (BullMQ: emails, release alerts, batch recs, analytics rollups)
```

Emphasize which pieces are **implemented today** (single API + PostgreSQL + optional Redis cache + Socket.IO + cleanup script) versus **planned horizontal scale-out**.
