# GameLog Resume & Portfolio Material

Every number below was verified directly against this repository in the latest local run. Do not add unverified live-user counts, cloud URLs, or production latency claims.

## Verified Metrics & Reproducible Commands

| Metric                                                                                                                                                    | Value                                                                                                                                                                    | How to Reproduce                                                                                                                                                                                                                    |
| --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Documented OpenAPI paths / operations                                                                                                                     | **78 paths, 98 HTTP operations**                                                                                                                                         | `pnpm --filter @gamelog/api exec tsx -e "import { openapi } from './src/openapi'; const p = Object.keys(openapi.paths); console.log({ paths: p.length, ops: p.reduce((n,k)=>n+Object.keys((openapi.paths as any)[k]).length,0) })"` |
| Prisma schema models / migrations                                                                                                                         | **20 models, 7 migrations**                                                                                                                                              | Inspect `apps/api/prisma/schema.prisma` and `apps/api/prisma/migrations/`                                                                                                                                                           |
| API unit + PostgreSQL integration tests                                                                                                                   | **58 passed (11 files)**                                                                                                                                                 | Set `TEST_DATABASE_URL` to local `*_test` DB and run `pnpm --filter @gamelog/api test`                                                                                                                                              |
| Core backend V8 coverage (`vitest.config.ts` include list: auth, security, library, reviews, social, notifications, realtime, recommendations, analytics) | **95.62% statements / 86.93% branches / 96.13% functions / 96.72% lines**                                                                                                | `pnpm --filter @gamelog/api test:coverage`                                                                                                                                                                                          |
| Web component/unit tests                                                                                                                                  | **24 passed (4 files)**                                                                                                                                                  | `pnpm --filter @gamelog/web test`                                                                                                                                                                                                   |
| Playwright E2E                                                                                                                                            | **11 passed (1.4m)** — 13-step SPEC 21D journey + 10 feature scenarios, synthetic catalogue + Mailpit                                                                    | `TEST_DATABASE_URL=... pnpm test:e2e`                                                                                                                                                                                               |
| Quality gates                                                                                                                                             | `format:check`, `lint`, `typecheck`, `build`, `pnpm audit --audit-level high` all passed                                                                                 | `pnpm format:check && pnpm lint && pnpm typecheck && pnpm build && pnpm audit --audit-level high`                                                                                                                                   |
| Visual audit                                                                                                                                              | **96 screenshots** (16 pages × 6 viewports), second run **0 findings**                                                                                                   | `scripts/ui-audit.mjs` + `docs/UI_AUDIT.md`                                                                                                                                                                                         |
| Docker stack                                                                                                                                              | **6/6 healthy** after rebuild; `/api/v1/ready` database+redis+worker connected                                                                                           | `docker compose up --build -d`, `GET /api/v1/ready`                                                                                                                                                                                 |
| Synthetic recommendation evaluation (NOT real users)                                                                                                      | Engine P@10 **0.1867**, R@10 **0.5028**, NDCG@10 **0.4019**, coverage **0.95**; popularity baseline (training-only counts) **0.0633 / 0.1639 / 0.1339 / 0.1875**         | `pnpm --filter @gamelog/api exec tsx scripts/evaluate-recommendations.ts`                                                                                                                                                           |
| Local synthetic benchmark (100 samples, 10 warm-up)                                                                                                       | See `docs/PERFORMANCE.md`: sequential c1 e.g. cached search avg 1.63 ms vs uncached 2.69 ms, library 11.84 ms, analytics avg 11.61 ms; c4 analytics outlier investigated | `apps/api/scripts/bench-run.ts`                                                                                                                                                                                                     |

Status: local development complete; **public deployment prepared but not performed** (needs credentials/accounts/authorization). No live demo URL is claimed.

---

## Three ATS-Friendly Resume Bullets

- **Engineered GameLog**, a full-stack social gaming journal (React 19, TypeScript, Express 5, Prisma, PostgreSQL, Redis, BullMQ, Socket.IO) with **78 documented OpenAPI operations across 20 normalized models**, covering libraries, sessions, reviews, collections, social feed, recommendations, analytics, moderation, and a background worker.
- **Implemented secure authentication and concurrency controls**: Argon2id passwords, rotating HttpOnly refresh cookies with replay revocation, Google/GitHub OAuth with state+nonce verifications and reauth-protected deletion, optimistic library versioning, `Serializable` follow/block transactions, `RepeatableRead` review/export snapshots, and transactional notifications/audit logs.
- **Built a tested, deployable system**: **58 API tests at 95.62% statement / 86.93% branch coverage** on core modules, 24 React Testing Library tests, 11 Playwright E2E scenarios, 96-screenshot responsive audit, Redis cache-aside with singleflight, BullMQ worker with retries/health, Docker Compose stack, CI workflow, and Render/Vercel deployment blueprints.

---

## Five Alternative Technical Resume Bullets

1. Designed a privacy-aware cursor-paginated activity feed and collection visibility system enforcing blocks, mutes, private profiles, and suspensions directly in PostgreSQL queries, with OAuth linking and reauth-protected passwordless account deletion.
2. Developed a hybrid content/collaborative recommendation engine using weighted genre/tag/platform/developer vectors, cosine similarity, co-occurrence boosts, diversity re-ranking, and evidence-backed explanations, paired with a deterministic synthetic evaluation harness whose popularity baseline was corrected for held-out leakage.
3. Implemented timezone- and DST-aware analytics and journal/calendar aggregation using `@js-temporal/polyfill` and PostgreSQL `AT TIME ZONE`, with Recharts visualizations, accessible HTML tables, JSON export, and formula-injection-safe CSV export.
4. Added optional Redis cache-aside caching for RAWG catalogue calls with canonicalized keys, bounded TTLs, singleflight stampede control, graceful degradation, and a BullMQ worker running scheduled release alerts, cleanup, analytics snapshots, and recommendation counts with idempotent `JobRun` tracking, health heartbeat, and graceful shutdown.
5. Containerized the full stack (web, API, worker, PostgreSQL 17, Redis 7.4, Mailpit) with multi-stage non-root Dockerfiles, health/readiness probes, structured Pino logging with secret redaction, CI with Trivy scanning, and deployment/backup/rollback documentation.

---

## Role-Tailored Versions

### Backend-Focused

> Built the GameLog REST + WebSocket API (Express 5, TypeScript, Prisma, PostgreSQL, Redis, BullMQ, Socket.IO) with 78 OpenAPI operations and 20 models. Implemented Argon2id auth with rotating refresh cookies and replay detection, OAuth login/link/reauth, RBAC moderation with immutable audit logs, optimistic concurrency, Redis cache-aside singleflight caching, a tracked BullMQ worker, and **58 automated tests achieving 95.62% statement / 86.93% branch coverage** on core modules.

### Full-Stack-Focused

> Architected GameLog, a React 19 + Express 5 + PostgreSQL social gaming journal with code-split TypeScript pages, TanStack Query optimistic updates, Recharts analytics, journal calendar, OAuth-linked profiles, avatar uploads, custom collections, review filters, notification preferences, real-time Socket.IO hints, and an RBAC admin console. Verified with 58 API tests, 24 web tests, and 11 Playwright E2E scenarios.

### DevOps-Focused

> Containerized GameLog's six-service stack (Nginx SPA, Express API, BullMQ worker, PostgreSQL 17, Redis 7.4, Mailpit) with multi-stage non-root images, persistent volumes, health/readiness probes, graceful shutdown, Pino redaction, GitHub Actions CI with Trivy scans, Render/Vercel/Neon/Upstash deployment blueprints, backup/restore and rollback runbooks.

### ML / Data-Focused

> Implemented GameLog's recommendation and analytics pipeline: multi-feature preference vectors, cosine similarity, collaborative co-occurrence boost, diversity re-ranking, evidence-based explanations, a synthetic 70/30 evaluation harness with a leakage-free popularity baseline, and DST-safe PostgreSQL timezone aggregations for streaks, calendars, and monthly activity.

---

## Short Descriptions

### GitHub Description

> Full-stack social gaming journal built with React, TypeScript, Express, Prisma, PostgreSQL, Redis, BullMQ, and Socket.IO — session-backed auth with OAuth, play-session journal, collections, reviews, privacy-aware feed, recommendations, analytics, RBAC moderation, worker jobs, and deployment blueprints.

### LinkedIn Project Summary

> GameLog is my flagship B.Tech CS portfolio project (local development verified; public deployment pending credentials/authorization). It is a strict TypeScript modular monolith practicing production engineering: Argon2id + rotating refresh tokens, OAuth linking, PostgreSQL concurrency and isolation levels, Redis cache-aside singleflight caching, BullMQ jobs with idempotency, Socket.IO persistence-first notifications, timezone-safe analytics, RBAC moderation with audit logs, and automated unit, integration, and Playwright E2E testing.

### Portfolio Website Description

> A social gaming journal where players track library statuses, log sessions and milestones, review with half stars, curate collections, follow friends safely, and view analytics and recommendations. Built with React 19, Express 5, Prisma, PostgreSQL, Redis, BullMQ, Socket.IO, and Docker — verified by 58 API tests, 24 component tests, and 11 Playwright E2E scenarios.
