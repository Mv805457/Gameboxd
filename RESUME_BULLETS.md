# GameLog Resume & Portfolio Material

Every number below is verified directly against this repository. Do not add unverified live-user counts, cloud URLs, or latency benchmarks.

## Verified Metrics & Reproducible Commands

| Metric                                                                                                                                       | Value                                                                       | How to Reproduce                                                                                                                                                                                                                                             |
| -------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Documented OpenAPI paths / operations                                                                                                        | 64 paths, 78 HTTP operations                                                | `pnpm --filter @gamelog/api exec tsx -e "import { openapi } from './src/openapi'; const p = Object.keys(openapi.paths); console.log({ paths: p.length, ops: p.reduce((n, k) => n + Object.keys((openapi.paths as Record<string, object>)[k]).length, 0) })"` |
| Prisma schema models                                                                                                                         | 20 models, 4 migrations                                                     | Inspect `apps/api/prisma/schema.prisma` and `apps/api/prisma/migrations/`                                                                                                                                                                                    |
| API unit + PostgreSQL integration tests                                                                                                      | 25 passed (6 files)                                                         | Set `TEST_DATABASE_URL` to local `*_test` DB and run `pnpm test:coverage`                                                                                                                                                                                    |
| Core backend V8 coverage (`vitest.config.ts`: auth, security, library, reviews, social, notifications, realtime, recommendations, analytics) | 86.6% stmts / 69.72% branches / 87.37% funcs / 92.64% lines                 | `pnpm test:coverage`                                                                                                                                                                                                                                         |
| Whole-API V8 coverage (`src/**/*.ts` excluding `*.test.ts`, `types.d.ts`)                                                                    | 81.14% stmts / 64.6% branches / 82.03% funcs / 87.54% lines                 | `pnpm --filter @gamelog/api exec vitest run --coverage --coverage.include="src/**/*.ts" --coverage.exclude="**/*.test.ts" --coverage.exclude="src/types.d.ts"`                                                                                               |
| Web component tests                                                                                                                          | 15 passed (3 files)                                                         | `pnpm --filter @gamelog/web test`                                                                                                                                                                                                                            |
| Playwright E2E journey                                                                                                                       | 1 passed (24.2s, 13-step SPEC 21D flow, synthetic test catalogue + Mailpit) | `pnpm test:e2e`                                                                                                                                                                                                                                              |
| Production build & quality gates                                                                                                             | `typecheck`, `lint`, `build` passed                                         | `pnpm typecheck && pnpm lint && pnpm build`                                                                                                                                                                                                                  |

---

## Three ATS-Friendly Resume Bullets

- **Engineered GameLog**, a full-stack social gaming platform (React 19, TypeScript, Express 5, Prisma, PostgreSQL, Redis, Socket.IO) exposing 78 versioned OpenAPI operations across 20 normalized database models for libraries, play sessions, reviews, collections, social feeds, analytics, and RBAC moderation.
- **Implemented session-backed authentication and concurrency controls** using Argon2id hashing, 15-minute in-memory JWTs, rotating HttpOnly refresh cookies with replay revocation, optimistic locking (`409 STALE_OR_MISSING`), `Serializable` follow/block transactions, and `RepeatableRead` review/export snapshots.
- **Built Redis cache-aside caching, real-time notifications, and automated testing**, achieving 86.6% statement coverage on core API modules (81.14% whole-API) with 25 passing Vitest/Supertest tests, 15 React Testing Library tests, and an end-to-end Playwright + Mailpit browser journey.

---

## Five Alternative Technical Resume Bullets

1. Designed a privacy-aware cursor-paginated activity feed and collection visibility system enforcing blocks, suspension, and `PRIVATE`/`FOLLOWERS`/`PUBLIC` permissions directly inside PostgreSQL queries.
2. Developed a content-based game recommendation engine using weighted genre preference vectors, cosine similarity, a diversity penalty, and evidence-backed explanations, paired with a labeled synthetic evaluation harness.
3. Implemented timezone- and DST-aware gaming analytics using `@js-temporal/polyfill` and PostgreSQL `AT TIME ZONE` aggregations, visualized with Recharts and accessible HTML tables plus JSON and formula-injection-safe CSV exports.
4. Added optional Redis cache-aside caching for external RAWG catalogue calls with canonicalized keys, bounded TTLs, singleflight in-flight deduplication to prevent stampedes, and automatic graceful fallthrough when Redis is unavailable.
5. Containerized the full stack (web, API, PostgreSQL, Redis, Mailpit) with multi-stage non-root Dockerfiles, health/readiness probes, graceful `SIGTERM` shutdown, Pino header redaction, and an idempotent expired-session cleanup script.

---

## Role-Tailored Versions

### Backend-Focused

> Built the GameLog REST + WebSocket API (Node.js, Express 5, TypeScript, Prisma, PostgreSQL, Redis, Socket.IO) with 78 documented OpenAPI operations and 20 relational models. Implemented Argon2id auth with rotating refresh cookies and replay detection, RBAC moderation with immutable audit logs, optimistic concurrency on library writes, Redis cache-aside singleflight caching, and an automated Vitest/Supertest suite achieving 86.6% statement coverage on core modules (81.14% whole-API).

### Full-Stack-Focused

> Architected and built GameLog, a React 19 + Express 5 + PostgreSQL social gaming journal with code-split TypeScript pages, TanStack Query optimistic updates, Recharts analytics, real-time Socket.IO notification hints, custom public/private collections, review sorting, and an RBAC moderation console. Verified end-to-end with Playwright against isolated PostgreSQL and Mailpit services.

### DevOps-Focused

> Containerized GameLog's multi-service stack (Nginx SPA, Express API, PostgreSQL 17, Redis 7.4, Mailpit) using multi-stage non-root Docker builds, persistent volumes, health/readiness checks, structured Pino logging with secret redaction, graceful shutdown handling, GitHub Actions CI workflows, and an idempotent scheduled cleanup job for expired sessions and tokens.

### ML / Data-Focused

> Implemented GameLog's content-based recommendation engine and analytics pipeline: constructed weighted genre preference vectors from user libraries, ranked candidate games via cosine similarity with diversity re-ranking and evidence-backed explanations, built a labeled synthetic leave-last-out evaluation script, and added DST-safe PostgreSQL time-zone aggregations for gaming streaks and monthly activity.

---

## Short Descriptions

### GitHub Description

> Full-stack social gaming platform built with React, TypeScript, Express, Prisma, PostgreSQL, Redis, and Socket.IO — featuring session-backed auth, play-session tracking, collections, reviews, privacy-aware feeds, content-based recommendations, analytics, and RBAC moderation.

### LinkedIn Project Summary

> GameLog is my flagship B.Tech CS portfolio project (local development complete; public deployment pending credentials/authorization). I built it as a strict TypeScript modular monolith to practice real production engineering: Argon2id + rotating refresh token auth, PostgreSQL concurrency and isolation levels, Redis cache-aside singleflight caching, Socket.IO persistence-first notifications, timezone-safe analytics, RBAC moderation with audit logs, and automated unit, integration, and Playwright E2E testing.

### Portfolio Website Description

> A social gaming journal where players catalogue games, log play sessions, curate collections, review titles, follow friends safely, and track gaming habits. Engineered with React 19, Express 5, Prisma, PostgreSQL, Redis, Socket.IO, and Docker — verified by 25 API tests, 15 component tests, and an automated two-user Playwright E2E journey.
