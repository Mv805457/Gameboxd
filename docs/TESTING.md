# Testing

## Test layers

| Layer                               | Tool                                          | Location                                         | Latest observed result                                             |
| ----------------------------------- | --------------------------------------------- | ------------------------------------------------ | ------------------------------------------------------------------ |
| API unit + integration + edge cases | Vitest, Supertest, real PostgreSQL            | `apps/api/src/**/*.test.ts`                      | 58 passed (11 files)                                               |
| Core coverage                       | Vitest V8                                     | `apps/api/vitest.config.ts` include list         | 95.62% statements, 86.93% branches, 96.13% functions, 96.71% lines |
| Frontend component/unit             | Vitest + React Testing Library                | `apps/web/src/**/*.test.tsx`                     | 24 passed (3 files)                                                |
| End-to-end                          | Playwright (Chromium on Linux, Edge on win32) | `apps/api/e2e/*.e2e.ts`                          | 11 passed (existing 13-step journey + 10 feature scenarios)        |
| Visual/overflow audit               | Playwright screenshots                        | `scripts/ui-audit.mjs`, `docs/screenshots/`      | 96 screenshots (16 pages × 6 viewports), 0 findings on second run  |
| Recommendation evaluation           | tsx script                                    | `apps/api/scripts/evaluate-recommendations.ts`   | Synthetic metrics verified                                         |
| Benchmark                           | tsx script                                    | `apps/api/scripts/bench-run.ts`, `bench-seed.ts` | See `docs/PERFORMANCE.md`                                          |

Re-run these counts after changes; do not copy old numbers into new claims without running the commands.

## Test database

Integration tests use an isolated local PostgreSQL database whose name ends in `_test`; the suite throws if the URL is not local or does not end in `_test`. Never point `TEST_DATABASE_URL` at development, benchmark, or production data.

```bash
# Example local setup (PostgreSQL on 55432 from docker compose)
# Create the test DB once (do not reset existing DBs):
#   CREATE DATABASE gamelog_test OWNER gamelog;
DATABASE_URL='postgresql://gamelog:gamelog@localhost:55432/gamelog_test?schema=public' \
DIRECT_URL='postgresql://gamelog:gamelog@localhost:55432/gamelog_test?schema=public' \
  pnpm --filter @gamelog/api exec prisma migrate deploy

export TEST_DATABASE_URL='postgresql://gamelog:gamelog@localhost:55432/gamelog_test?schema=public'
export NODE_ENV=test
export PORT=3101
export HOST=127.0.0.1
export WEB_ORIGIN=http://localhost:5173
export ACCESS_TOKEN_SECRET='test-only-secret-with-more-than-thirty-two-characters'
export DATABASE_URL="$TEST_DATABASE_URL"
export DIRECT_URL="$TEST_DATABASE_URL"

pnpm --filter @gamelog/api test            # tests
pnpm --filter @gamelog/api test:coverage   # tests + coverage summary/json/html
pnpm --filter @gamelog/web test
```

PowerShell equivalents use `$env:NAME = 'value'`.

## What the API tests cover

- `app.integration.test.ts` — auth lifecycle, refresh rotation/replay, unique library entries, optimistic versions, sessions CRUD, derived playtime, reviews/likes/Comments/mentions, private follow requests, blocking, notification visibility, socket auth/revocation, RBAC moderation + audit, collections, concurrency (duplicate library adds, stale updates, concurrent reviews, duplicate likes, concurrent cleanup), exports, account deletion cascade.
- `features.integration.test.ts` — OAuth login/link/reauth/deletion, avatar/banner uploads, favorite genres/platforms, notification preferences, mute, autocomplete/filters/saved searches/history, journal/calendar/milestones, release alerts, job processor/runner/schedules, Redis URL parsing.
- `edge.integration.test.ts` — OAuth error/state/cancel/exchange paths, login edge profiles (missing/unverified email, existing email, suspended), link conflicts, reauth failures, passwordless deletion token checks, action-token/session/login edge cases, social search/profile/follow/mute/block/list branches, library filters/bulk/sessions/milestones, notification pagination/preferences, feed cursors, CSV escaping, socket handshake rejection.
- Unit files: `security`/auth validation, `errors`/provider mapping, `cache` keys/singleflight/degradation, `analytics/time` DST, recommendation engine/collaborative/evaluation, notification creation, OAuth client against a local mock HTTP server.

## E2E scenarios (`apps/api/e2e/`)

`journey.e2e.ts` follows the SPEC 21D order: register → verify via Mailpit → login → search → wishlist → playing → session → complete → review → analytics JSON/CSV → follow → notification → logout.

`features.e2e.ts` adds 10 independent scenarios: journal/milestones, saved searches/history/autocomplete, profile favorites/avatar, mute/feed, private follow request/accept, notification preferences, collections, review likes/comments notifications, password change, password-confirmed account deletion.

Playwright starts its own API (3101) and Vite (5174) with `reuseExistingServer: false`, so free those ports before running. It cleans up created users and fixture game afterwards.

```bash
TEST_DATABASE_URL='postgresql://gamelog:gamelog@localhost:55432/gamelog_test?schema=public' pnpm test:e2e
```

## Visual audit

```bash
# Seed test DB only (script refuses non-test DBs)
DATABASE_URL='postgresql://gamelog:gamelog@localhost:55432/gamelog_test?schema=public' \
  pnpm --filter @gamelog/api exec tsx scripts/visual-seed.ts
node scripts/ui-audit.mjs   # requires API on 3101 and web on 5174; writes docs/screenshots and .local/ui-audit.json
```

`docs/UI_AUDIT.md` records the first-run findings (tablet horizontal overflow from the header, clipped Discover tabs at 375 px, hero stamp overlap under 420 px) and the CSS fixes in `apps/web/src/styles.css`, plus the clean second run.

## Performance and recommendation tests

```bash
# Synthetic recommendation evaluation (deterministic, no DB)
pnpm --filter @gamelog/api exec tsx scripts/evaluate-recommendations.ts

# Bench database (separate from test/dev): migrate, seed, run API on 3111, then bench-run.ts
BENCH_DATABASE_URL='postgresql://gamelog:gamelog@localhost:55432/gamelog_bench?schema=public' \
  pnpm --filter @gamelog/api exec tsx scripts/bench-seed.ts
pnpm --filter @gamelog/api exec tsx scripts/bench-run.ts
```

See `docs/PERFORMANCE.md` for the exact environment, token setup, results, and limitations.

## Quality gates

```bash
pnpm format:check
pnpm lint
pnpm typecheck
pnpm build
pnpm audit --audit-level high
```

CI runs these plus coverage upload, Docker image builds/Trivy scans, and E2E (`.github/workflows/ci.yml`). Remote CI has not been observed in this workspace because pushing is not authorized.

## Limitations

- Live RAWG, live OAuth, Cloudinary, and SMTP delivery are not verified with real credentials.
- k6 is not installed; benchmarks use a Node fetch runner with sequential samples and no CPU pinning.
- No automated accessibility audit (axe) is wired; ARIA/keyboard/reduced-motion patterns are checked manually and via screenshots.
- Recommendation evaluation is synthetic.
