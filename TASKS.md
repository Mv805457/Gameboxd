# Task checklist

An unchecked item is not complete, regardless of whether scaffolding or a schema exists. Latest local verification: 2026-12-30.

- [x] Phase 0: inspect existing checkout and runtime; create plan, architecture, decisions and progress documents.
- [x] Phase 1: workspace and lockfile; formatting, lint, typecheck, build passing.
- [x] Phase 2: schema (20 models), 7 migrations applied to isolated databases; integrity, indexes, and concurrency documented.
- [x] Phase 3: email authentication, refresh rotation/replay, change password, session listing/revocation, account deletion, Google/GitHub OAuth (mock-tested), reauth deletion, uploads, notification preferences.
- [x] Phase 4: responsive accessible design system, routing, lazy pages, visual audit of 96 screenshots with 0 findings after CSS fixes.
- [x] Phase 5: RAWG discovery proxy, validation, attribution, Redis cache-aside, filters, autocomplete, saved searches, search history; live RAWG key verification remains blocked by credentials.
- [x] Phase 6: game details (background, tags, screenshots, stores, similar), library with optimistic concurrency and bulk updates, custom collections, avatar/banner uploads.
- [x] Phase 7: library/journal with sessions, calendar, milestones, derived statistics, timezone handling.
- [x] Phase 8: reviews, half-star ratings, sorting/filtering, likes, comments, replies, mentions, moderation reporting.
- [x] Phase 9: follow requests, mutual status, followers/following, privacy, blocking, mute, richer activity events, cursor feed.
- [x] Phase 10: persisted inbox, authenticated Socket.IO hints, preferences, mentions, release alerts; multi-instance Redis adapter remains.
- [x] Phase 11: multi-feature content engine, collaborative boost, diversity, explanations, synthetic evaluation with fixed baseline; real-data evaluation remains.
- [x] Phase 12: full analytics summary, monthly/daily activity, heatmap, streaks, rating distribution, JSON/CSV exports; recap image export remains partial.
- [x] Phase 13: protected admin API/UI, reports, suspension/restore, content removal, job monitoring, audit logs.
- [x] Phase 14: Redis cache-aside singleflight, BullMQ worker/queues/schedules/retries/health/heartbeat/graceful shutdown, cleanup job.
- [x] Phase 15: security and reliability review (`docs/SECURITY.md`); shared Redis rate limit adapter remains.
- [x] Phase 16: unit, integration, edge, frontend, E2E (11), visual audit, concurrency tests; core coverage 95.62% stmts / 86.93% branches.
- [x] Phase 17: containerization (multi-stage non-root API/web/worker), Compose stack, health checks, persistent volume; rebuilt 6/6 healthy.
- [x] Phase 18: CI workflow, Dependabot, manual deploy workflow, dependency audit (no known high vulnerabilities); remote CI run blocked by push authorization.
- [ ] Phase 19: deployment configuration complete (render.yaml, vercel.json, env template, checklist); actual provider deployment blocked by credentials and authorization; provider free-tier re-verification blocked today (web tools unavailable).
- [x] Phase 20: reproducible benchmarks with warm-up/larger samples/concurrency, outlier investigation, recommendation evaluation verification.
- [ ] Phase 21: optional scale features remaining (hybrid feed, persisted recommendation snapshots, cross-tab refresh lock, multi-instance Socket.IO adapter, k6 load test, Postman collection).
- [x] Phase 22: API, architecture, system design, auth, caching, jobs, database, monitoring, troubleshooting, backup, deployment, testing, security docs; actual screenshots in `docs/screenshots/` and README.
- [x] Phase 23: expanded `GAMELOG_MASTER_GUIDE.md`; `GAMELOG_INTERVIEW_PREP.md` with 160 Q&As + 30s/60s/2m/5m explanations; updated `RESUME_BULLETS.md`.
- [x] Phase 24: final verification run (Prettier, lint, typecheck, build, API/web/E2E, coverage, Docker rebuild, health, persistence, secrets scan) and final acceptance audit; local commits created; push/deploy not performed.
