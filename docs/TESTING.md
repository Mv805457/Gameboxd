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

The test suite exercises validation, Argon2id, verification and reset token reuse, refresh rotation and revocation, protected admin access, duplicate library additions, stale updates, session totals, review and comment ownership, duplicate helpful votes, private follow requests, blocking, notification persistence and socket authentication. The browser journey covers the currently implemented account-to-review path. It does not yet cover the entire requested social and notification journey, accessibility auditing, comprehensive race conditions, load testing or measured coverage.
