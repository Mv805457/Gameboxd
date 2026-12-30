# Testing

Tests must use a separate local PostgreSQL database whose name ends in `_test`; the test code refuses other hosts or names. The following commands create only a database named `gamelog_test` in this project's local Compose PostgreSQL service. If it already exists, do not recreate or reset it; inspect it first.

PowerShell:

```powershell
docker compose up -d postgres mailpit
docker compose exec -T postgres createdb -U gamelog gamelog_test
$env:TEST_DATABASE_URL = 'postgresql://gamelog:gamelog@localhost:55432/gamelog_test?schema=public'
$env:DATABASE_URL = $env:TEST_DATABASE_URL
$env:DIRECT_URL = $env:TEST_DATABASE_URL
pnpm db:deploy
pnpm test
pnpm test:e2e
```

WSL/Linux:

```bash
docker compose up -d postgres mailpit
docker compose exec -T postgres createdb -U gamelog gamelog_test
export TEST_DATABASE_URL='postgresql://gamelog:gamelog@localhost:55432/gamelog_test?schema=public'
export DATABASE_URL="$TEST_DATABASE_URL" DIRECT_URL="$TEST_DATABASE_URL"
pnpm db:deploy
pnpm test
pnpm exec playwright install chromium
pnpm test:e2e
```

If `createdb` reports that the test database exists, use it only after confirming it is disposable. On Windows the browser test uses the installed Microsoft Edge; on Linux Playwright uses its installed Chromium. The end-to-end test starts isolated API and web servers on ports 3101 and 5174, uses Mailpit, and enables a fictional catalogue only in `NODE_ENV=test`. It creates uniquely named test users and deletes only its own test records.

The test suite exercises validation, Argon2id, verification and reset token reuse, refresh rotation and revocation, protected admin access, duplicate library additions, stale updates, session totals, review and comment ownership, duplicate helpful votes, private follow requests, blocking, notification persistence and socket authentication. The Playwright journey (1 test) runs the full 13-step SPEC 21D flow in order: register, verify through Mailpit, sign in, search, add to wishlist, set playing, log a 30-minute session, complete, submit a review, inspect analytics and download both JSON and CSV exports, follow from a second browser context, read the follow notification, and sign out. Backend coverage is measured with V8 (`pnpm test:coverage` for the core module include list in `apps/api/vitest.config.ts`, and a separate whole-API command documented in `RESUME_BULLETS.md`). Not yet covered: accessibility auditing with axe, load testing with k6, and real OAuth/browser-storage login flows.
