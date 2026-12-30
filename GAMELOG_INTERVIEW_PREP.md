# GameLog Interview & Placement Preparation Guide

All answers describe **what is implemented in this repository**, with honest limits. Do not claim live users, production deployment, or real-user metrics. Synthetic evaluation and benchmark numbers must be labelled synthetic/local.

---

## 1. Project explanations

### 30-Second Explanation

> "GameLog is a full-stack social gaming journal built with React 19, TypeScript, Express 5, Prisma, PostgreSQL, Redis, and Socket.IO. Players track games across seven library statuses, log play sessions and milestones, write half-star reviews, curate public/private collections, follow, mute, block, get explained recommendations and timezone-aware analytics, and receive persisted real-time notifications. I focused on production fundamentals: Argon2id auth with rotating refresh tokens and replay detection, OAuth linking with reauth-protected deletion, optimistic concurrency, transactional writes, RBAC moderation with audit logs, a BullMQ worker, and automated unit, integration, and Playwright tests."

### 60-Second Explanation

> "GameLog is a pnpm monorepo with a React/Vite/TanStack Query frontend, an Express API, and a BullMQ worker sharing PostgreSQL through Prisma. Authentication uses 15-minute in-memory JWTs backed by database sessions and HttpOnly rotating refresh cookies hashed as SHA-256 digests; replaying a consumed refresh token revokes the session and disconnects sockets. Library updates use optimistic version checks and derived playtime from session rows. Social features enforce blocks, mutes, private profiles, and suspension inside database queries. Notifications are written transactionally with preference checks and dedupe keys, then delivered as authenticated Socket.IO hints. A content-based recommendation engine combines weighted genre/tag/platform/developer vectors, cosine similarity, a collaborative co-occurrence boost, diversity re-ranking, and evidence-backed explanations, evaluated only on a labelled synthetic dataset. The repository includes Docker Compose, CI, Render/Vercel blueprints, 20 Prisma models across 7 migrations, and 58 API tests at 95.6% statement coverage on core modules."

### 2-Minute Technical Walkthrough

1. **Architecture** — modular monolith: `apps/web` (React 19, Vite, React Router 7, TanStack Query, Recharts), `apps/api` (Express 5, Zod, Prisma, Socket.IO, Pino), `apps/api/src/worker.ts` (BullMQ), PostgreSQL 17, optional Redis cache, Cloudinary or local uploads.
2. **Auth** — Argon2id passwords; email verification and password reset via single-use hashed `ActionToken`s; 15-minute HS256 JWT in memory; 30-day rotating refresh token in HttpOnly cookie; every request loads the session row so revocation is immediate; OAuth Google/GitHub with signed state + nonce cookie, verified-email requirement, no auto-link by email, and a reauth token before deleting passwordless accounts.
3. **Data integrity** — 20 models, unique `(userId, gameId)` for library and reviews, composite keys for likes/follows/blocks/mutes, optimistic `version` locking on library edits, `Serializable` follow/block, `RepeatableRead` review list/export, derived playtime, and transactional activity/notification/audit writes.
4. **Social and realtime** — privacy-aware read-time feed with validated cursors; mute/block/suspension filters; persisted notifications with preference mapping and dedupe keys; authenticated Socket.IO rooms per user/session that emit change hints and disconnect on revocation.
5. **Recommendations and analytics** — multi-feature user vectors from likes/favorites/profile; hybrid score `0.85*cosine + 0.15*collaborative`; diversity penalty; explanations from real matched features; synthetic 30-user/80-game evaluation with training-only popularity baseline. Analytics use Temporal-based timezone bounds, PostgreSQL `AT TIME ZONE` grouping, JSON/CSV exports with formula-injection protection.
6. **Ops and testing** — Docker Compose with Postgres/Redis/Mailpit/API/worker/web, BullMQ repeatable jobs with retries, idempotency and health/heartbeat, 58 API tests (95.62% stmts / 86.93% branches on core modules), 24 web tests, 11 Playwright tests, 96 screenshots across 6 viewports, benchmark scripts with documented limits, Render/Vercel configs and a manual deploy workflow (not deployed).

### 5-Minute Deep Walkthrough

**Minute 1 — Product and architecture.** GameLog is a social gaming journal: discover games, track a library with seven statuses, log sessions and milestones, review with half stars, curate collections, follow/block/mute, receive notifications, get recommendations and analytics, moderate content. It is a TypeScript pnpm monorepo: React 19 + Vite + TanStack Query + Recharts on the front, Express 5 + Zod + Prisma + Socket.IO + Pino on the API, a BullMQ worker, PostgreSQL 17, Redis 7 cache, optional Cloudinary. `docs/ARCHITECTURE.md` has component and sequence diagrams.

**Minute 2 — Auth and security.** Passwords use Argon2id. Access JWTs last 15 minutes and live only in memory. Refresh tokens are random 256-bit values in HttpOnly SameSite=Lax cookies; the database stores SHA-256 digests. Every refresh rotates inside a transaction; presenting a consumed digest revokes the session and disconnects its sockets. Every protected request verifies the JWT and checks the session row for revocation, expiry, suspension, and verified email. CSRF uses Origin checks plus `X-GameLog-Request: 1`. OAuth uses signed state JWTs plus a nonce cookie; a matching existing email is never auto-linked; OAuth-only accounts need a fresh reauth token to delete. Uploads are MIME-sniffed, size-limited, and sent to Cloudinary or local disk. Pino redacts credentials; CSV exports neutralize formula injection.

**Minute 3 — Data and concurrency.** The schema has 20 models across 7 migrations. Duplicate library entries and reviews are blocked by unique constraints; concurrent requests return `[201, 409]`. Library edits use an integer `version` in `updateMany` to return `409 STALE_OR_MISSING`. Follow/block use `Serializable`; review lists with average/distribution and JSON exports use `RepeatableRead`. Playtime is never stored as a mutable total — it is summed from `PlaySession` rows, so edits and deletes stay consistent. Activity events, notifications, and audit logs are written in the same transaction as their trigger.

**Minute 4 — Features.** The feed is read-time with cursor pagination validated against the viewer's visibility filter; blocks, mutes, private profiles, and suspensions are enforced in SQL. Notifications map kinds to preference columns, use unique dedupe keys, and support pagination, unread counts, read-all, and preference updates. The worker runs repeatable BullMQ jobs for release alerts, cleanup, analytics snapshots, and recommendation counts, records every run in `JobRun` with idempotent `jobId`, exposes `/health`, writes a Redis heartbeat, and shuts down gracefully. The recommendation engine builds genre/tag/platform/developer vectors, scores with cosine plus collaborative boost, re-ranks for diversity, and explains only matched signals; evaluation is synthetic with a training-only popularity baseline. Analytics uses Temporal for DST-safe day boundaries and PostgreSQL `AT TIME ZONE`, with JSON/CSV exports.

**Minute 5 — Quality, performance, limits.** Tests: 58 API tests (unit + real PostgreSQL integration + edge-case branches), core coverage 95.62% statements / 86.93% branches; 24 React Testing Library tests; 11 Playwright E2E tests; a 96-screenshot visual audit across six viewports with a clean second run after CSS fixes. Performance: synthetic benchmark on 1,000 users/5,000 games; cached catalogue reads faster than uncached in the fixture setup; one analytics P99 outlier (~2.1 s vs ~13 ms median) documented honestly, not hidden; a trial feed index made queries slower and was removed. Limits: no production deployment, no live RAWG/OAuth/Cloudinary/SMTP verification, no remote CI run, multi-instance Socket.IO and distributed rate limiting pending, cross-tab refresh lock pending. Deployment blueprints and a checklist for Render, Vercel, Neon, Upstash, and Cloudinary are ready for credentials.

---

## 2. 160 Project-Specific Questions and Answers

### A. Architecture and stack (1–14)

1. **Why a modular monolith instead of microservices?** One PostgreSQL transaction covers review + activity + mentions, follow + notification, and moderation + audit; modules under `apps/api/src/<domain>` keep boundaries clear and could be extracted later.
2. **Why PostgreSQL instead of a document store?** GameLog is relational: composite keys, foreign keys, cascades, transactions, isolation levels, and SQL aggregations (`GROUP BY`, `AT TIME ZONE`) enforce invariants and support analytics.
3. **Why TypeScript strict mode on both apps?** Shared response shapes and nullability are checked at compile time; Zod provides runtime validation at HTTP boundaries.
4. **Why Express 5 instead of Next.js API routes or NestJS?** Explicit middleware order is easy to trace and test, and Express shares one Node HTTP server with Socket.IO. Express 5 forwards async rejections to the error handler.
5. **Why Prisma ORM?** Typed queries, declarative schema, reproducible migrations, and transactions, while still allowing parameterized `$queryRaw` for timezone SQL.
6. **Why TanStack Query on the frontend?** Server-state cache, cancellation via `AbortSignal`, invalidation after mutations, optimistic updates with rollback, and background refetching.
7. **Why Vite?** Fast dev server, native TS, code splitting via `React.lazy`, and a static build served by Nginx or a CDN.
8. **Why Recharts?** Composable SVG charts with accessible fallback HTML tables in `Analytics.tsx`.
9. **Why Redis only for caching/queues, not sessions?** PostgreSQL stays the source of truth so revocation and privacy changes are immediate; Redis failure degrades cache and worker status without losing user data.
10. **Why keep `apps/api` and `apps/web` in a pnpm monorepo?** One lockfile, shared tooling, atomic cross-stack commits, and `pnpm -r` scripts.
11. **How is the repo structured?** `apps/web`, `apps/api` (routes by domain, jobs, prisma, scripts, e2e), `docs/`, `deploy/`, `.github/workflows/`, root configs.
12. **What does `apps/api/src/app.ts` do in order?** Pino request ID + redaction, Helmet, Origin check, CORS, 32 KB JSON parser, cookie parser, CSRF header guard, rate limiters, route mounting, 404, error handler.
13. **How is the worker separated from the API?** `apps/api/src/worker.ts` runs a BullMQ worker with its own `/health` on `WORKER_PORT` (3002), Redis heartbeat, repeatable schedulers, and graceful shutdown; Compose runs it as a separate service.
14. **What is explicitly NOT built?** Cross-tab refresh lock, multi-instance Socket.IO adapter, distributed rate limiting, persisted recommendation snapshots, live email/OAuth/RAWG/Cloudinary verification, production deployment.

### B. Authentication and security (15–36)

15. **How does login work end to end?** Verify email/Argon2id hash (dummy hash for unknown email), require verified email and not suspended, create `Session` + refresh digest, set HttpOnly cookie, return 15-minute JWT + public user.
16. **Why Argon2id?** Memory-hard, resists GPU and side-channel attacks; SHA-256 is too fast for passwords.
17. **Why store SHA-256 digests of tokens?** Tokens are 256-bit random values; a digest protects against replay if the database leaks, without expensive hashing on every request.
18. **How does refresh rotation work?** In a transaction, find digest, reject if consumed/expired/revoked/suspended/unverified, conditionally set `consumedAt`, insert a new digest for the same session, return new access token and cookie.
19. **How is token reuse detected?** A consumed digest (or losing the `count !== 1` race) revokes the session and emits `session-revoked`, disconnecting sockets.
20. **Why check the session row on every request?** JWTs are stateless until expiry; the session check gives immediate revocation for logout, logout-all, password change/reset, suspension, and deletion.
21. **How do you prevent CSRF?** `SameSite=Lax` HttpOnly cookie, strict Origin match against `WEB_ORIGIN`, and required `X-GameLog-Request: 1` on non-GET/HEAD/OPTIONS API requests.
22. **How are XSS and injection mitigated?** React escapes text, no `dangerouslySetInnerHTML`, Helmet headers, Zod validation, Prisma parameterized queries, and `$queryRaw` tagged templates; external links restricted to http/https.
23. **How do password resets stay safe?** Single-use hashed token with 1-hour expiry, consumed transactionally, revokes all sessions, generic responses that do not reveal account existence.
24. **How do OAuth state and nonce work?** State is a signed 10-minute JWT `{provider, mode, userId?, nonce}`; the nonce is also in an HttpOnly cookie; callback verifies signature and both values before exchanging the code.
25. **Why not auto-link OAuth by email?** An attacker controlling a provider identity with the same email could take over an existing account; requiring sign-in then explicit link prevents that (`ACCOUNT_EXISTS_LINK_REQUIRED`).
26. **How does OAuth account deletion work?** Passwordless accounts request `mode: 'reauth'`, provider callback verifies the identity belongs to the signed-in user, sets a 10-minute single-use `REAUTH_DELETE` action token cookie, and `DELETE /auth/me` consumes it.
27. **How are GitHub private emails handled?** If `/user` has no email, the client fetches `/user/emails` and selects a primary+verified or verified address; unverified/missing email cannot create an account.
28. **How are usernames generated for OAuth users?** Lowercase alphanumeric/underscore slug up to 26 chars, padded to 3; tries suffixes `_1..._29` then random hex.
29. **How are uploads validated?** Multer memory storage limits 5 MB and one file; MIME allowlist; local storage sniffs magic bytes (JPEG/PNG/GIF/WebP); UUID filenames; Cloudinary stream with allowed formats and size cap.
30. **How are secrets kept out of logs and git?** Pino redacts authorization/cookie/set-cookie; `.gitignore` excludes env files; templates use placeholders; production config rejects HTTP origin and default secret.
31. **How is RBAC enforced?** `requireRole('MODERATOR','ADMIN')` / `requireRole('ADMIN')` on admin routes; integration tests assert 401/403 and audit action entries.
32. **How is ownership enforced?** Queries include `userId: req.auth.userId` for library, sessions, reviews, comments, collections, saved searches; tests verify others get 404/403/409.
33. **What rate limits exist?** General `/api/v1`: 600 per 15 min per IP (10,000 in test); `/api/v1/auth`: 60 per 15 min (1,000 in test); in-process only.
34. **How does suspension work?** Admin sets `suspendedAt`, revokes sessions; login fails with invalid credentials, OAuth callback returns `ACCOUNT_SUSPENDED`, auth middleware rejects tokens, and queries hide suspended users.
35. **What is the `TEST_CATALOG` guard?** `config.ts` throws if `TEST_CATALOG=true` outside `NODE_ENV=test`, preventing the synthetic catalogue from appearing in production.
36. **What security gaps remain?** In-process rate limits, single-process Socket.IO, no cross-tab refresh lock, no 2FA/email change, no Sentry, no main-app CSP header beyond platform defaults.

### C. Database and concurrency (37–55)

37. **Explain 1NF/2NF/3NF using GameLog.** Atomic columns, no partial dependency (`GameGenre` keyed by gameId+genreId with attributes depending on the full key), and no transitive dependency (genre name lives in `Genre`, not repeated per game).
38. **Why a `GameGenre` junction table?** Many-to-many genres, indexed by genreId, referential integrity to `Genre`, and easy aggregates for favorite genres.
39. **Why is `Game.rawgId` unique?** Stable external identifier; `persistGame` upserts by `rawgId`, preventing duplicate catalogue rows.
40. **What unique constraints prevent duplicates?** `LibraryEntry(userId, gameId)`, `Review(userId, gameId)`, `ReviewLike(userId, reviewId)` PK, `Follow`/`Block`/`Mute` composite PKs, `CollectionGame` PK, `Notification.dedupeKey`, `JobRun.jobId`, OAuth account keys.
41. **How does optimistic concurrency work on library updates?** Client sends `version`; update includes it in `where`; 0 rows → `409 STALE_OR_MISSING`; successful update increments version. Concurrent test yields `[200, 409]`.
42. **Why commit `persistGame` before inserting a library entry?** Avoids holding a shared game row lock across competing library inserts in the transaction.
43. **How do playtime totals stay consistent?** No stored total; summed from `PlaySession` with `groupBy`/`aggregate`; deleting or editing a session changes totals immediately (tested 75→90→0).
44. **Why `Serializable` for follow/block/accept?** Two-direction checks can suffer write skew at lower isolation (A follows B while B blocks A); Serializable prevents that anomaly.
45. **Why `RepeatableRead` for review listing and export?** Multiple reads (items, average, distribution, or export sections) must come from one snapshot.
46. **How do idempotent likes work?** Composite PK plus `createMany({ skipDuplicates: true })`; notification only when count created and review author differs.
47. **How are notifications deduplicated?** Unique `dedupeKey` computed from actor/entity/time or user/game/release date; `createMany({ skipDuplicates: true })`.
48. **Which cascades exist?** Owned rows cascade from `User`; likes/comments/collection items cascade from parents; `Game` uses `Restrict`; report/audit actors use `SetNull`.
49. **Which indexes were added and why?** `LibraryEntry(userId, updatedAt)` for default sort; existing `(userId, status, updatedAt)`, `ActivityEvent(userId, createdAt, id)`, `Review(gameId, createdAt)`, `PlaySession(entryId, playedAt)`, notification/monitoring indexes.
50. **What happened with the trial feed index?** `ActivityEvent(userId, visibility, createdAt, id)` made 5,000-row feed queries slower (0.529 ms → 2.176 ms, planner chose Seq Scan) and was removed in `drop_unused_activity_index`.
51. **Did the library index demonstrate a speedup?** No; at 20 rows per user it was 0.176 ms before vs 0.206 ms after (noise). It is kept because it avoids sorting the full library as it grows.
52. **How is N+1 avoided?** Prisma `include`/`select`, batched `groupBy` for totals, `Promise.all` independent aggregates.
53. **What are transaction isolation levels here?** Default ReadCommitted elsewhere, `RepeatableRead` for snapshot reads, `Serializable` for follow/block. PostgreSQL default is ReadCommitted.
54. **How does the cleanup job avoid deleting active data?** It deletes sessions/tokens where expiresAt is in the past (and consumed tokens), using conditional deletes; concurrent runs tested.
55. **How do migrations work?** `prisma migrate dev` locally creates SQL; `prisma migrate deploy` applies committed migrations in CI/production; 7 migrations exist; never reset shared data.

### D. Social, notifications, realtime (56–70)

56. **How does the feed enforce privacy?** SQL predicate: own events OR accepted followees who are not suspended, blocked either way, or muted by viewer, and entry is PUBLIC/FOLLOWERS or the event has a review.
57. **How is feed pagination implemented?** Cursor on `(createdAt, id)` with `take: 21`; cursor is validated with the same `where` filter; 20 items + `nextCursor`.
58. **Why read-time feed?** Immediate privacy/block correctness, no write amplification; scales via hybrid fan-out later.
59. **How do follow requests work?** Private target → `PENDING` + `FOLLOW_REQUEST` notification; accept sets `ACCEPTED` + `FOLLOW_ACCEPTED`; duplicate follow idempotent; notification only on new insert.
60. **How do blocks differ from mutes?** Blocks are symmetric for visibility/follow and hide profiles (404); mutes only hide feed content and show `isMuted` on profile.
61. **How are private profiles protected?** Profile returns `canView:false` without bio/counts; followers/following lists return 403 unless owner or accepted follower; reviews/collections also filter.
62. **How does the notification inbox filter hidden actors?** `visibleNotificationWhere` includes actor null or actor not suspended/blocked; applied to list, unread count, read-all, and mark-read (404 for hidden).
63. **How do notification preferences work?** `createNotification` maps kind to boolean user column; disabled preference skips insert; GET/PATCH `/notifications/preferences`.
64. **Which notification kinds exist?** FOLLOW, FOLLOW_REQUEST, FOLLOW_ACCEPTED, REVIEW_LIKE, COMMENT, REPLY, MENTION, RELEASE_ALERT.
65. **How do mentions work?** Regex `@username` in review/comment bodies; find visible non-suspended non-blocked users excluding actor; MENTION notification with dedupe; realtime hint after commit.
66. **How are sockets authenticated?** Handshake `auth.token` verified with `authenticateAccessToken`; invalid → `unauthorized`; sockets join `user:<id>` and `session:<id>`.
67. **What realtime events exist?** `notifications:changed` hint, `auth:revoked`, `auth:expired`, and server disconnects on session/user revocation.
68. **Why hints instead of payloads?** Keeps PostgreSQL authoritative, avoids missed data offline, and allows refetch after reconnect.
69. **What breaks with multiple API instances?** The `realtimeEvents` emitter is process-local; need Redis Socket.IO adapter or outbox. Documented gap.
70. **How are release alerts generated?** Worker `release-alerts` scans wishlist entries releasing within `RELEASE_ALERT_DAYS` (default 7) and creates preference-aware `RELEASE_ALERT` notifications with dedupe per user/game/day.

### E. Recommendations and analytics (71–84)

71. **What features does the recommendation engine use?** Genres 1.0, tags 0.6, platforms 0.7, developers 0.5, plus profile favorite genres 1.2 and platforms 0.8.
72. **How are evidence weights computed?** `max(0, ratingHalf/10 - 0.3) + favorite`; low ratings without favorite contribute nothing.
73. **How does cosine similarity work?** Dot product of sparse feature maps divided by product of norms; returns 0 if either vector is empty.
74. **How is collaborative filtering implemented?** User-based co-occurrence: liked games → neighbours with shared likes (min 2, up to 50) → counts of their liked games excluding viewer's library → normalized count/max.
75. **How is the final score combined?** `0.85 * cosine + 0.15 * collaborative`.
76. **How is diversity achieved?** Greedy re-ranking subtracts `0.12 * times primary genre already selected`.
77. **How are explanations kept honest?** Only matched features generate text, sorted by contribution, max 3 signals; collaborative-only and popularity fallbacks explicit.
78. **How is cold start handled?** No evidence no profile → `coldStart: true`, fallback explanation; collaborative returns empty with fewer than 2 neighbours.
79. **What evaluation metrics are used?** Precision@K, Recall@K, NDCG@K, catalogue coverage; K=10.
80. **What is the dataset and split?** Deterministic synthetic seed 20261230: 30 users, 80 games, 70/30 chronological per user; held-out items excluded from training.
81. **What were the verified results?** Engine: P@10 0.1867, R@10 0.5028, NDCG@10 0.4019, coverage 0.95. Popularity (training-only counts): 0.0633, 0.1639, 0.1339, 0.1875.
82. **What baseline bug was fixed?** The earlier popularity baseline counted all interactions including held-out ones; it now counts training interactions only, removing leakage.
83. **How is analytics timezone-safe?** `dateBounds` uses Temporal to convert local dates in an IANA timezone to UTC bounds; SQL uses `AT TIME ZONE`; tests cover DST.
84. **How are exports protected?** JSON omits secrets and runs in RepeatableRead; CSV prefixes cells starting with = + - @ tab CR with `'`, doubles quotes, adds UTF-8 BOM.

### F. Background jobs and caching (85–96)

85. **Why BullMQ?** Redis-backed durable queue with retries, exponential backoff, schedulers, and worker separation.
86. **Which jobs are scheduled?** Release alerts hourly, cleanup every 6 hours, analytics aggregate daily, recommendation snapshot daily.
87. **How are jobs idempotent?** `JobRun.jobId` unique per name/job/attempt; release alerts use dedupe keys; cleanup uses conditional deletes.
88. **How are failures recorded?** `runTrackedJob` sets `FAILED`, truncated error, `finishedAt`, rethrows for retry; admin can read `/admin/jobs`.
89. **How does the worker report health?** HTTP `/health` on port 3002: 200 when heartbeat <60 s old and no recent Redis error, else 503; heartbeat key TTL 30 s refreshed every 10 s.
90. **How does graceful shutdown work?** Close health server, stop timer, close worker/queue, delete heartbeat, disconnect Redis/Prisma, exit 0; 15 s fallback exit 1.
91. **What happens without a worker?** API still works for synchronous emails; scheduled jobs and release alerts pause; `/ready` shows worker unavailable.
92. **How does cache key generation work?** Sort keys, drop undefined, join `k=v`, prefix `gamelog:v1:<namespace>`; if >120 chars use SHA-256 prefix hash.
93. **What TTLs are used?** Catalogue list 300 s, autocomplete 60 s, detail and similar 900 s.
94. **How is cache stampede prevented?** In-flight promise Map checked before awaiting Redis, so concurrent misses share one loader; per-process only.
95. **How does Redis failure behave?** Reads fall through to loader, writes ignored, log throttled to 30 s, `/ready` reports `unavailable`; missing URL reports `disabled`.
96. **Why doesn't Razor... why doesn't GameLog cache user data?** Privacy and correctness: blocks, privacy, deletions must apply immediately; Redis is limited to public catalogue data and worker state.

### G. Testing, performance, and DevOps (97–110)

97. **What test layers exist?** Unit (pure logic), API integration/edge against real PostgreSQL, React Testing Library, Playwright E2E, visual screenshot audit, benchmark, recommendation evaluation.
98. **How are integration tests isolated?** They refuse non-local database URLs or names not ending in `_test`; separate `gamelog_test` and `gamelog_bench`.
99. **How was core coverage raised?** Added unit tests for engine/collaborative/evaluation/notifications and integration edge tests for OAuth errors, social lists, library branches, notification pagination, feed cursors, CSV escaping; no exclusions changed. Result: 95.62% stmts / 86.93% branches.
100.  **How many API/web/E2E tests pass?** 58 API (11 files), 24 web (3 files), 11 Playwright (journey + 10 feature scenarios) as of the latest local run.
101.  **What does the E2E journey cover?** Register → verify via Mailpit → login → search → wishlist → playing → session → complete → review → analytics JSON/CSV → follow → notification → logout.
102.  **What do the 10 feature E2E tests cover?** Journal/milestones, saved searches/history/autocomplete, profile favorites/avatar, mute/feed, private follow request/accept, notification preferences, collections, review likes/comments, password change, account deletion.
103.  **What did the visual audit find and fix?** 96 screenshots (16 pages × 6 viewports): tablet header overflow (322 px at 768x1024), clipped Discover tabs at 375 px, hero stamp overlap <420 px; fixed in `styles.css`; second run had 0 overflow/broken images/errors.
104.  **What benchmark data exists?** Synthetic `gamelog_bench`: 1,000 users/5,000 games/20,000 entries/10,000 reviews/30,000 likes/20,000 follows/5,000 activity; measured via `bench-run.ts`; see `docs/PERFORMANCE.md`.
105.  **What was the analytics latency outlier?** One sample ~2.1 s (P99 2112 ms) against ~13 ms median; treated as cold/scheduling outlier; recommendations to improve documented, not hidden.
106.  **What did EXPLAIN ANALYZE show?** Library index timing within noise at 20 rows; review list uses `(gameId, createdAt)`; trial feed index made plan worse and was removed.
107.  **What Docker services exist?** web (Nginx), api, worker, postgres (persistent volume), redis, mailpit; health checks for all; multi-stage non-root images.
108.  **What is in CI?** Format, lint, typecheck, Prisma validate/deploy, API tests+coverage, web tests, Playwright E2E, build, audit, Docker builds, Trivy scans, artifact uploads. Remote run not observed.
109.  **What is in the deploy workflow?** Manual `workflow_dispatch`, protected `production` environment, verify job, Render deploy hooks + readiness polling, Vercel CLI deploy; requires secrets.
110.  **What free-tier caveats matter?** Render free sleeps/ephemeral disk, workers paid; Vercel Hobby personal/non-commercial; Neon/Upstash/Cloudinary limits; RAWG non-commercial; Vercel external rewrite WebSocket caveat.

### H. Frontend and UX (111–122)

111. **How does the app keep access tokens safe?** Memory only (`AuthProvider`); refresh cookie is HttpOnly; no localStorage.
112. **How does the app refresh sessions?** On load and on 401, calls `/auth/refresh` with credentials; updates token; logs out on failure.
113. **How are searches debounced and cancelled?** Discover debounces input (~350 ms) and passes TanStack Query's `AbortSignal` to fetch.
114. **How do optimistic updates work in Library?** `onMutate` updates cached pages, `onError` restores previous data and shows an error; server version check protects consistency.
115. **How are URL filters handled?** `useSearchParams` synchronizes search/filter/tab state so links are shareable (E2E asserts `q=Test`).
116. **How are loading/empty/error states handled?** Skeletons, empty-state cards, error notices with retry, `role="status"` announcements.
117. **How is accessibility handled?** Labels, landmarks, skip link, keyboard-focusable controls, ARIA labels on charts/tables, `prefers-reduced-motion`, contrast in the dark theme.
118. **How are charts made accessible?** Recharts tooltips plus HTML tables adjacent in Analytics.
119. **How are uploads shown?** Settings uploads avatar/banner; Profile displays avatar, banner, favorite genres/platforms; URL returned by API.
120. **How does realtime update the UI?** `RealtimeBridge` listens for `notifications:changed` and invalidates notification queries; `auth:revoked` clears session.
121. **How is theming done?** CSS variables with `[data-theme]` and persisted preference; no component re-render needed.
122. **What is lazy loaded?** Page components via `React.lazy` in `App.tsx`, splitting route bundles.

### I. Behavioral and ownership (123–135)

123. **Tell me about a bug you found while testing.** The optional-auth route hung on an invalid bearer token; fixed `optionalAuth` to await and propagate 401, added a regression test. Also found and fixed missing notification visibility filter on mark-read.
124. **A security mistake you avoided.** Never storing JWTs in localStorage, never auto-linking OAuth by email, never exposing RAWG key to the browser, forbidding `TEST_CATALOG` outside tests.
125. **How do you handle incomplete third-party integrations?** Fail with clear 503 codes, keep attribution, test with local mocks and labelled synthetic fixtures, document credential requirements.
126. **A tradeoff you accepted to ship.** Process-local Socket.IO and rate limits, single-tab refresh rotation, read-time feed, scheduled cleanup/worker separation.
127. **How do you keep your claims honest?** Every metric comes from a command run in this workspace; synthetic data is labelled; blocked items are listed as blocked; no deployment URLs or live-user numbers claimed.
128. **How did you fix the visual audit issues?** Header breakpoint at 1100 px, horizontally scrollable mobile tabs, hide hero stamp under 420 px; reran audit to 0 findings and inspected key screenshots.
129. **Describe a performance investigation.** Benchmark showed 2.1 s analytics P99 outlier and 333 ms review P99; investigated cold path/plan, documented limitations, did not claim production numbers; removed a harmful index after EXPLAIN ANALYZE.
130. **How did you handle a test flake/duplicate?** Scoped Helpful button to `.review-item` because multiple reviews existed, used exact sign-out button label, made Enter record search history reliably.
131. **What would you improve first with more time?** Cross-tab refresh coordination, Redis Socket.IO adapter, distributed rate limiting, persisted recommendation snapshots, k6 concurrency benchmark, real-user evaluation.
132. **How do you prioritize when credentials are missing?** Build and test with injectable fakes/mocks, document setup and env vars, prepare deployment configs, continue independent work.
133. **How do you keep the database safe in tests and benchmarks?** Separate `_test`/`_bench` databases, URL guards, cleanup in `afterAll`, never reset shared DBs, never point tests at production.
134. **How do you explain a complex feature to a non-engineer?** For recommendations: "It compares the genres, tags, platforms, and studios of games you liked with candidate games and explains each suggestion; it avoids repeating one genre."
135. **What did you learn from this project?** Concurrency constraints belong in the database; auth needs revocation and browser-bound state; honest metrics and documented limitations matter more than flashy claims.

### J. Rapid-fire CS fundamentals applied to GameLog (136–160)

136. **Time complexity of cosine similarity on sparse maps?** O(number of features in the smaller/left map).
137. **Why a Map for in-flight cache requests?** O(1) average lookup of pending promises by canonical key.
138. **How is longest streak computed?** Sort unique active day strings, linear scan counting consecutive days (compare with previous + 1 day).
139. **Why bound `page_size` ≤ 40 and library page ≤ 50?** Prevents memory/bandwidth abuse and unbounded queries.
140. **Difference between offset and cursor pagination?** Offset skips rows and degrades on large data; cursor compares `(createdAt, id)` and is stable for feeds/notifications.
141. **What is a composite index used for here?** `(userId, createdAt, id)` serves feed filtering + ordering; `(gameId, createdAt)` serves review lists.
142. **What is ACID in the review submission flow?** Review upsert, activity event, and mentions run in one transaction: atomic, consistent, isolated, durable.
143. **What is write skew and where could it occur?** Concurrent follow and block could both pass checks; Serializable transactions prevent it.
144. **What is an idempotency key in GameLog?** `Notification.dedupeKey`, `JobRun.jobId`, composite PKs for likes/follows.
145. **JWT vs opaque session token tradeoff?** JWT avoids signing lookup for stateless checks but GameLog still checks DB sessions for revocation; opaque tokens would always need DB lookup but reveal nothing.
146. **Why `HttpOnly` and `SameSite`?** HttpOnly blocks JavaScript theft; SameSite limits cross-site cookie sending; Secure forces HTTPS.
147. **What is CORS and why does the server still check Origin?** CORS is browser-enforced for reading responses; the Origin check also blocks cross-origin mutations and is tested with supertest.
148. **What is a cache stampede?** Many concurrent misses loading the same value; singleflight Map collapses them.
149. **What is a cold start in recommendations and in hosting?** ML: user without signals gets fallback; hosting: Render free instance wakes slowly after sleep.
150. **What is DST and how is it handled?** Day boundaries can be 23/25 hours; Temporal converts local dates to UTC instants correctly.
151. **Why use `RepeatableRead` for review aggregates?** A concurrent insert between the list, average, and distribution queries would make the response inconsistent.
152. **What is N+1 and how is it avoided?** Querying per row in a loop; avoided via Prisma includes and batched groupBy.
153. **What is the difference between hashing and encryption?** Hashing is one-way (passwords/tokens); encryption is reversible (not used for passwords).
154. **What is formula injection in CSV?** Spreadsheet execution of cells starting with =,+,-,@; neutralized by prefixing `'`.
155. **Why partition `ActivityEvent`/`Notification` at 100k+ users?** Large tables slow indexes/vacuum; time/user partitions allow pruning and parallel maintenance (hypothetical plan).
156. **What is a read replica and when to use it?** A read-only copy for analytics/feeds to offload the primary; replication lag must be acceptable.
157. **What is the CAP tradeoff for this design?** During a partition, PostgreSQL primary chooses consistency (CP); Redis cache is ephemeral/available (AP) and degrades gracefully.
158. **Explain failure/retry/backoff in BullMQ.** Failed jobs retry up to 5 times with exponential delay starting 2 s; each attempt records a `JobRun`.
159. **What is graceful shutdown?** Stop accepting work, finish in-flight jobs, close connections within a timeout, then exit; implemented in `worker.ts` and `server.ts`.
160. **How would you test a race condition here?** Fire concurrent requests with `Promise.all` against real PostgreSQL and assert allowed outcome sets: `[201,409]` adds, `[200,409]` updates, one like/one notification, one review row.

---

## 3. Whiteboard system design evolution

```text
Client (React SPA on CDN)
   │ HTTPS, same-site proxy
   ▼
Load Balancer / API Gateway
   ├── Stateless API Replicas (Express + Prisma + Socket.IO w/ Redis adapter)
   │      ├── PostgreSQL Primary (writes) + Read Replicas (analytics/feeds)
   │      ├── Redis (cache-aside + shared rate limits + Socket.IO adapter + BullMQ)
   │      └── External APIs (RAWG circuit breaker, Cloudinary, SMTP, OAuth)
   └── Worker Pool (BullMQ: emails, release alerts, recs snapshot, analytics rollups)
```

State clearly: implemented today = single API + worker + PostgreSQL + optional Redis cache + process-local Socket.IO + cleanup/release jobs. Planned = Redis adapter, shared rate-limit store, read replicas, hybrid feed, partitioning, search service, precomputed recommendations. Use `docs/SYSTEM_DESIGN.md` for the 1k/10k/100k/1M table.

---

## 4. Final honest status to mention in interviews

- Local quality gates executed: see final report in `docs/ACCEPTANCE_AUDIT.md` (format, lint, typecheck, build, API/web/E2E tests, coverage, Docker rebuild/health, secrets scan).
- **Not done:** public deployment, live RAWG key, live Google/GitHub OAuth, Cloudinary, production SMTP, remote GitHub Actions run, k6/VU load test, real-user recommendation evaluation.
- All performance and recommendation numbers are local/synthetic and labelled as such.
