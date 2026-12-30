# CI/CD

## Workflows

### `.github/workflows/ci.yml` (CI on push and pull request)

Single `verify` job on `ubuntu-latest`, 30-minute timeout, concurrency group cancels superseded runs, `permissions: contents: read`. Service containers:

- PostgreSQL 17 (`gamelog_test`)
- Redis 7.4
- Mailpit v1.27 (SMTP 1025, HTTP 8025)

Steps:

1. Checkout, pnpm (version from `packageManager`), Node 22 with pnpm cache.
2. `pnpm install --frozen-lockfile`.
3. `pnpm db:generate`, `prisma validate`, `pnpm db:deploy`.
4. `pnpm format:check`, `pnpm lint`, `pnpm typecheck`.
5. `pnpm test:coverage` (API Vitest + PostgreSQL integration/edge tests, V8 coverage) and upload `apps/api/coverage/` artifact.
6. `pnpm --filter @gamelog/web test`.
7. Install Chromium and run `pnpm test:e2e` (API on 3101, web on 5174, synthetic catalogue, Mailpit).
8. `pnpm build`, `pnpm audit --audit-level high`.
9. Build API and web Docker images.
10. Trivy scan both images for HIGH/CRITICAL fixable vulnerabilities (`ignore-unfixed: true`).
11. Upload `test-results/` on failure as `playwright-results`.

Dependabot config exists at `.github/dependabot.yml`.

### `.github/workflows/deploy.yml` (manual deployment)

Triggered only by `workflow_dispatch` with inputs `deploy_frontend` and `deploy_backend`. Jobs:

- `verify`: install, generate Prisma client, typecheck, lint, build (does not run integration tests because deploy workflow does not currently spin up service containers; CI must already be green).
- `deploy-backend`: protected `production` environment; POSTs `RENDER_API_DEPLOY_HOOK` and optionally `RENDER_WORKER_DEPLOY_HOOK`, then polls `PRODUCTION_API_BASE_URL/api/v1/ready` for up to ~5 minutes.
- `deploy-frontend`: protected `production` environment; Vercel CLI pull/build/deploy with `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`.

Required GitHub secrets are listed in `docs/DEPLOYMENT_CHECKLIST.md` §2. The workflow has never executed against real infrastructure. Do not claim a deploy succeeded until the GitHub run and the smoke checks pass.

## Local equivalents

Run the same checks locally:

```bash
pnpm db:generate
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test:coverage          # requires local *_test PostgreSQL and TEST_DATABASE_URL
pnpm --filter @gamelog/web test
pnpm test:e2e               # requires Mailpit and free ports 3101/5174
pnpm build
pnpm audit --audit-level high
docker build -f apps/api/Dockerfile -t gamelog-api:local .
docker build -f apps/web/Dockerfile -t gamelog-web:local .
```

## Verified locally vs remotely

- Locally executed in this workspace: format, lint, typecheck, API tests with coverage, web tests, E2E, build, audit, Docker builds/Compose health, benchmark, evaluation, visual audit.
- **Not run remotely:** GitHub Actions CI and deploy workflows. Pushing is not authorized in this workspace, so workflow YAML is the only unverified part of CI/CD. GitHub branch protection and the `production` environment must be configured in repository settings by the owner.

## Notes and limits

- API rate limits are in-process; tests set high limits (`NODE_ENV=test`) so E2E does not hit them.
- Playwright uses `channel: msedge` on win32 and bundled Chromium on Linux (see `playwright.config.ts`).
- The deploy workflow does not push Docker images to a registry; Render builds from the repository and Vercel builds the frontend.
- Rollback steps: `docs/DEPLOYMENT_CHECKLIST.md` §10.
