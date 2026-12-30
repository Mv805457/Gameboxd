# CI/CD

## Continuous integration

`.github/workflows/ci.yml` runs on every push and pull request. It is a single `verify` job on `ubuntu-latest` with a 30-minute timeout and these service containers:

- PostgreSQL 17 (`gamelog_test` database on port 5432)
- Redis 7.4 (port 6379; the API uses it as an optional cache and reports it from `/ready`)
- Mailpit (SMTP 1025, HTTP 8025; used by the Playwright journey to read verification mail)

Environment variables set for the job: `DATABASE_URL`, `DIRECT_URL`, `TEST_DATABASE_URL` (all pointing at the service PostgreSQL `gamelog_test`), `ACCESS_TOKEN_SECRET` (CI-only value), `REDIS_URL=redis://localhost:6379`, and `WEB_ORIGIN=http://localhost:5173`.

Steps, in order:

1. Checkout, pnpm (version from `packageManager`), Node 22 with pnpm cache.
2. `pnpm install --frozen-lockfile`.
3. `pnpm db:generate`, `prisma validate`, `pnpm db:deploy` (applies migrations to the CI test database).
4. `pnpm format:check` (Prettier), `pnpm lint` (ESLint), `pnpm typecheck`.
5. `pnpm test:coverage` (API Vitest + PostgreSQL integration tests with V8 coverage, uploaded as `backend-coverage`).
6. `pnpm --filter @gamelog/web test` (React Testing Library).
7. Install Chromium with Playwright, then `pnpm test:e2e` (13-step SPEC 21D journey on ports 3101/5174 using Mailpit and a synthetic test catalogue).
8. `pnpm build`, `pnpm audit --audit-level high`.
9. Build the API and web Docker images, then Trivy scan both for HIGH/CRITICAL fixable vulnerabilities (`exit-code: 1`, `ignore-unfixed: true`).
10. On failure, upload `test-results/` (Playwright context, screenshots, traces) as `playwright-results`.

`dependabot.yml` is present for dependency update pull requests.

## What is verified locally vs. remotely

Local verification has run every non-Docker and Docker command above except a remote GitHub Actions execution. No workflow run has been observed on GitHub because pushing is not authorized in this workspace; the workflow YAML itself is the only unverified part of CI.

## Continuous delivery

There is no deploy workflow. Deployment is blocked on provider accounts, credentials and authorization. When those exist, add a separate workflow that:

- builds and pushes images tagged with the commit SHA to a registry,
- deploys API and web separately,
- runs `prisma migrate deploy` as a release step against the production database (never reset),
- passes production secrets through the provider's secret store (never `.env` in git),
- waits for `/api/v1/health` and `/api/v1/ready` after rollout and supports rollback.

Do not add deploy steps that assume credentials that are not configured.
