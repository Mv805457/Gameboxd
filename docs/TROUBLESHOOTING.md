# Troubleshooting

## Services and ports

| Symptom                                                                            | Cause                                          | Fix                                                                                                                                                          |
| ---------------------------------------------------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET /api/v1/ready` returns `database: disconnected` or `503 DATABASE_UNAVAILABLE` | PostgreSQL not running or wrong `DATABASE_URL` | In WSL: `docker compose ps`; check port 55432 mapping; `pnpm db:deploy` against the right DB.                                                                |
| `/ready` shows `redis: "unavailable"`                                              | Redis stopped/unreachable or wrong `REDIS_URL` | Start `redis` service; verify `redis-cli -p 56379 ping`; API still serves uncached reads by design.                                                          |
| `/ready` shows `worker: "unavailable"`                                             | Worker not running or Redis heartbeat expired  | Start worker (`pnpm --filter @gamelog/api worker` or Compose `worker`); check worker `/health` on port 3002; worker exits if `REDIS_URL` is missing.         |
| `/ready` shows `redis: "disabled"`                                                 | `REDIS_URL` not configured for the API         | Expected without Redis; set `REDIS_URL` to enable cache and worker status.                                                                                   |
| Port 3002 already in use                                                           | A previous worker is still running             | Verify the process command line before stopping: `Get-CimInstance Win32_Process -Filter "ProcessId=<pid>"`, then stop only if it is this repo's `worker.ts`. |
| Playwright E2E fails to start servers                                              | Ports 3101 or 5174 busy                        | Find the listener (`Get-NetTCPConnection -State Listen`) and stop the stale process; Playwright uses `reuseExistingServer: false`.                           |
| Docker health check fails for web                                                  | Container probe hitting wrong host             | Web probe uses `127.0.0.1:8080` inside the container (Nginx listens on 8080); API probe uses `/api/v1/ready`.                                                |
| Docker changes not reflected                                                       | Images predate source edits                    | Rebuild: `wsl.exe -d Ubuntu-24.04 -- bash -lc 'cd /mnt/c/.../Gamesboxd && docker compose up --build -d'` (or `docker compose up --build -d` in WSL).         |

## API errors

| Error code                         | Meaning                                                                                    | Action                                                                                                             |
| ---------------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| `ORIGIN_FORBIDDEN`                 | Request `Origin` differs from `WEB_ORIGIN`                                                 | Use the configured origin or update `WEB_ORIGIN` (HTTPS in production).                                            |
| `CSRF_CHECK_FAILED`                | Missing `X-GameLog-Request: 1` on a mutation                                               | Send the header from API clients; the web client sets it automatically.                                            |
| `UNAUTHENTICATED`                  | Missing/invalid/expired access token, revoked session, unverified email, or suspended user | Refresh the token/login; check session row; verify email.                                                          |
| `GAME_PROVIDER_UNCONFIGURED`       | No `RAWG_API_KEY` and `TEST_CATALOG` not enabled                                           | Set `RAWG_API_KEY` in `apps/api/.env`; in tests set `TEST_CATALOG=true` with `NODE_ENV=test`.                      |
| `GAME_PROVIDER_UNAVAILABLE`        | RAWG timeout/5xx/429 after retries                                                         | Check network/RAWG status; cached entries still serve until TTL.                                                   |
| `OAUTH_NOT_CONFIGURED`             | Provider client id/secret missing                                                          | Set both values for Google and/or GitHub; callback URL must be `WEB_ORIGIN/api/v1/auth/oauth/<provider>/callback`. |
| `INVALID_OAUTH_STATE`              | State JWT expired/mismatched, nonce cookie missing, or mode missing user                   | Complete sign-in within 10 minutes in the same browser; check cookie settings/proxy.                               |
| `ACCOUNT_EXISTS_LINK_REQUIRED`     | Provider email matches an existing account                                                 | Sign in with the password account and link the provider in Settings.                                               |
| `REAUTH_REQUIRED`                  | OAuth-only account deletion without fresh reauth                                           | Use Settings → reauthenticate with provider (sets `gamelog_reauth` cookie), then delete.                           |
| `IMAGE_REQUIRED` / `INVALID_IMAGE` | Missing file or non-image content                                                          | Send multipart field `image` with JPEG/PNG/WebP/GIF under 5 MB.                                                    |
| `STALE_OR_MISSING` (409)           | Library entry changed or version missing                                                   | Refetch the library entry and retry with its new `version`.                                                        |
| `DATABASE_UNAVAILABLE`             | `/ready` database ping failed                                                              | Check PostgreSQL connectivity and pool limits (Neon serverless connection limit).                                  |

## Email and verification

- Local emails: Mailpit at http://localhost:8025 (SMTP 1025).
- Production: `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, and `MAIL_FROM` are required. Port 465 requires `SMTP_SECURE=true`.
- No verification email: check API logs for SMTP errors, spam, provider sender-domain verification, and `MAIL_FROM` address.

## Database and migrations

- `prisma migrate deploy` uses `DIRECT_URL`/`DATABASE_URL`. On Neon, the pooled URL can fail for DDL; use the direct URL.
- Integration tests require `TEST_DATABASE_URL` pointing to a local database ending in `_test`; otherwise they are skipped.
- If a migration failed, read the error and fix forward; never `prisma migrate reset` on shared data.
- Duplicate key errors during concurrent tests are handled in routes; unexpected P2002 in logs should be investigated.

## Frontend

- API calls go to same-origin `/api`; Vite dev proxies to `VITE_API_TARGET` (default `http://localhost:3001`) with WebSocket enabled.
- On Vercel, update the `/api/*` rewrite destination in `vercel.json` to the real Render URL. If Socket.IO hints do not arrive through the proxy, use the Render static web service or a custom-domain reverse proxy (WebSocket support).
- Search input requires the `X-GameLog-Request` helper handled by `call()` in `apps/web/src/auth.tsx`; direct `fetch` calls without it will get 403 on mutations.
- Blank page after deploy: check the SPA rewrite to `/index.html` and console for mixed-content/blocked requests.

## Build/tooling

- `pnpm` version is pinned via `packageManager`; use `corepack enable` if missing.
- Node must be 22.12+ or 24+ (see root `package.json` engines).
- If Prettier check fails, run `pnpm exec prettier --write .` (ignore generated files in `.prettierignore`).
- Typecheck web uses `tsc -b`; delete stale `*.tsbuildinfo` only if build caching causes confusing errors.
- Prisma client missing after schema change: `pnpm db:generate`.

## Benchmarks and evaluation

- Benchmark database must be separate (`gamelog_bench`); never run seed on production.
- `bench-run.ts` needs `BENCH_TOKEN` signed with the same `ACCESS_TOKEN_SECRET` as the bench API and a valid session row for subject/sid in `gamelog_bench`.
- Recommendation evaluation is deterministic (seed 20261230); changed output means code/data changed, not random variation.
