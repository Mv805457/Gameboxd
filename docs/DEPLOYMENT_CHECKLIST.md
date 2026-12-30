# GameLog Deployment Checklist

Status: **prepared, not deployed.** No cloud account, credential, or payment authorization exists in this workspace. This checklist records every step needed to deploy when the owner supplies them. It does not claim a deployment or a successful remote workflow.

Provider free-tier details were last checked on 2026-12-30 during the earlier research pass (`docs/DEPLOYMENT.md`). On the day this checklist was written, outbound web search and page fetch were unavailable, so **re-check current prices and limits at the links below before creating resources**. Do not enable a paid plan without explicit approval.

## 1. Target topology (zero-cost where possible)

| Component                          | Provider                                              | Plan                              | Notes                                                                                            |
| ---------------------------------- | ----------------------------------------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------ |
| Web (React + Nginx/Vite build)     | Vercel                                                | Hobby (personal/non-commercial)   | `vercel.json` at repo root. Vercel Hobby limits use to personal, non-commercial projects.        |
| API (Express + Socket.IO + Prisma) | Render                                                | Free web service                  | `render.yaml`, `gamelog-api`. Free instances spin down after inactivity and have ephemeral disk. |
| Worker (BullMQ)                    | Render                                                | Starter (paid) **or** own machine | Render background workers are not on the free web-service tier. See §7 for the free alternative. |
| PostgreSQL                         | Neon                                                  | Free                              | Pooled `DATABASE_URL`; direct `DIRECT_URL` for migrations; scale-to-zero.                        |
| Redis                              | Upstash                                               | Free                              | TLS `rediss://` URL. Must allow BullMQ keys without eviction.                                    |
| Images                             | Cloudinary                                            | Free                              | Set all three Cloudinary values; local disk is ephemeral on Render.                              |
| Email                              | Brevo / Resend / Postmark SMTP (or any SMTP over TLS) | Free tier                         | Required for verification and password reset.                                                    |
| Error tracking                     | Sentry                                                | Free (optional)                   | Not wired in this repo yet; the API uses Pino JSON logs.                                         |
| CI/CD                              | GitHub Actions                                        | Free for public repos             | `.github/workflows/ci.yml` and manual `deploy.yml`.                                              |

Registration links:

- Render: https://dashboard.render.com/register — docs https://render.com/docs/free
- Vercel: https://vercel.com/signup — limits https://vercel.com/docs/limits
- Neon: https://console.neon.tech/signup — plans https://neon.com/docs/introduction/plans
- Upstash: https://console.upstash.com/ — pricing https://upstash.com/docs/redis/overall/pricing
- Cloudinary: https://cloudinary.com/users/register_free — free plan https://cloudinary.com/pricing
- Sentry: https://sentry.io/signup/ — pricing https://sentry.io/pricing/
- RAWG: https://rawg.io/apidocs — API key at https://rawg.io/apidocs (free plan is non-commercial; check terms https://rawg.io/tos_api)
- Google OAuth: https://console.cloud.google.com/apis/credentials
- GitHub OAuth: https://github.com/settings/developers

## 2. Required credentials and where each goes

Never commit these values. Put them in Render's environment UI or GitHub environment secrets.

| Variable                                              | Where               | How to get it                                                                                                     |
| ----------------------------------------------------- | ------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                                        | Render API + worker | Neon pooled connection string (`sslmode=require`).                                                                |
| `DIRECT_URL`                                          | Render API + worker | Neon direct connection string (migrations).                                                                       |
| `ACCESS_TOKEN_SECRET`                                 | Render API + worker | Random ≥32 chars (`openssl rand -base64 48`). Render can generate it.                                             |
| `WEB_ORIGIN`                                          | Render API + worker | Exact HTTPS web origin, e.g. `https://gamelog.vercel.app`. Must match `Origin` header.                            |
| `REDIS_URL`                                           | Render API + worker | Upstash TLS URL (`rediss://...`).                                                                                 |
| `RAWG_API_KEY`                                        | Render API + worker | RAWG dashboard.                                                                                                   |
| `SMTP_HOST/PORT/SECURE/USER/PASSWORD/MAIL_FROM`       | Render API + worker | SMTP provider; use port 465 with `SMTP_SECURE=true`.                                                              |
| `GOOGLE_CLIENT_ID/SECRET`                             | Render API          | Google Cloud OAuth web client. Authorized redirect URI: `https://<web-domain>/api/v1/auth/oauth/google/callback`. |
| `GITHUB_CLIENT_ID/SECRET`                             | Render API          | GitHub OAuth app. Callback URL: `https://<web-domain>/api/v1/auth/oauth/github/callback`.                         |
| `CLOUDINARY_CLOUD_NAME/API_KEY/API_SECRET`            | Render API          | Cloudinary dashboard.                                                                                             |
| `RENDER_API_DEPLOY_HOOK`, `RENDER_WORKER_DEPLOY_HOOK` | GitHub secrets      | Render service → Settings → Deploy Hook.                                                                          |
| `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`  | GitHub secrets      | Vercel account settings and project settings.                                                                     |
| `PRODUCTION_API_BASE_URL`                             | GitHub secret       | Render API URL, e.g. `https://gamelog-api.onrender.com`.                                                          |

If OAuth or Cloudinary values are omitted, those routes return `503 OAUTH_NOT_CONFIGURED` and uploads fall back to local disk (not durable on Render free). If `RAWG_API_KEY` is omitted, `/api/v1/games` returns `503 GAME_PROVIDER_UNCONFIGURED`; the rest of the app still works.

## 3. Database setup (Neon)

1. Create a Neon project and copy both connection strings into `DATABASE_URL` (pooled) and `DIRECT_URL` (direct).
2. Locally, test migrations against the empty production database:
   ```bash
   DATABASE_URL='<direct-url>' DIRECT_URL='<direct-url>' pnpm --filter @gamelog/api exec prisma migrate deploy
   ```
   Never run `prisma migrate reset` on this database.
3. Verify the expected tables exist:
   ```sql
   SELECT migration_name FROM "_prisma_migrations" ORDER BY finished_at;
   ```
   Expected migrations: `20261230052948_init`, `20261230061714_notification_actor`, `20261230063500_activity_relations`, `20261230065000_moderation`, `20261230105807_core_features`, `20261230121453_perf_indexes`, `20261230121733_drop_unused_activity_index`.
4. Optional seed: `pnpm db:seed` only if you intentionally want the demo catalogue rows. Never seed demo users in production.

## 4. Redis setup (Upstash)

1. Create a database near the Render region (e.g. Singapore) and copy the TLS URL into `REDIS_URL`.
2. BullMQ needs persistent, non-evicted keys. Check the Upstash configuration for eviction; if the free tier cannot guarantee `noeviction`, run the worker only on Redis you control or accept that job state may be lost. Cache traffic alone is safe to evict (cache degrades gracefully).
3. Health check: `GET /api/v1/ready` reports `redis: "connected"` and worker state from the heartbeat key `gamelog:worker:heartbeat`.

## 5. Backend deploy (Render Blueprint)

1. Push the repository to GitHub (`main`). CI must pass first.
2. Render Dashboard → **New → Blueprint** → select the repository. Render reads `render.yaml`.
3. Enter every `sync: false` value from §2. Set `WEB_ORIGIN` to the final frontend origin before the browser tests.
4. Apply. Render builds `@gamelog/api`, runs `prisma migrate deploy` from `apps/api`, and starts `node dist/server.js`.
5. Confirm health:
   ```bash
   curl -fsS https://<api>.onrender.com/api/v1/health
   curl -fsS https://<api>.onrender.com/api/v1/ready
   ```
   Expect `{"data":{"status":"ready","database":"connected","redis":"connected","worker":"connected"}}` when both worker and Redis are live. `worker: "unavailable"` is expected if no worker runs.
6. Because free Render web services sleep, the first request after idle can take tens of seconds. A sleeping service cannot run cron or keep WebSockets alive.

## 6. Frontend deploy (Vercel)

1. Vercel → **Add New → Project** → import the repository. Root directory is the repo root; `vercel.json` supplies install/build/output and rewrites.
2. Replace `https://gamelog-api.onrender.com` in `vercel.json` with the real Render API URL before deploying (or use a custom domain).
3. Set `WEB_ORIGIN` on Render to the final Vercel URL (custom domain recommended). Redeploy Render after changing the origin.
4. **WebSocket caveat:** Vercel external rewrites proxy HTTP `/api/*` requests for same-site cookies, but Socket.IO WebSocket upgrades through that rewrite are not guaranteed to work. Hosting the static site on Render instead (`gamelog-web` in `render.yaml`) supports proxying `/api/*` including WebSockets. For Vercel, verify realtime hints in the browser; if they fail, the inbox still works through polling/refetch, or route `https://<domain>/api/*` and websockets through Cloudflare/Render with a custom domain.
5. OAuth callbacks are built from `WEB_ORIGIN` as `https://<web-domain>/api/v1/auth/oauth/<provider>/callback`; they must match the provider console exactly.

## 7. Worker and free-tier fallback

- **Recommended paid option:** keep the `gamelog-worker` Render service (`plan: starter`, check current price). It runs `node apps/api/dist/worker.js`, exposes `/health` on `WORKER_PORT` (3002) inside Render, registers BullMQ repeatable schedules, and writes the Redis heartbeat.
- **Free alternative:** remove the worker service and run cleanup/release checks from a scheduled GitHub Actions workflow or a machine you control against the production `DATABASE_URL` / `REDIS_URL`. Without a worker:
  - queued jobs (verification email retries, release alerts, recommendation snapshots) are not processed,
  - `/api/v1/ready` reports `worker: "unavailable"`,
  - synchronous emails sent by the API routes still work because the mailer is called directly for verification/reset.
- Verify the worker after deploy:
  ```bash
  curl -fsS https://<worker-internal-or-public>/health
  ```
  and check `GET /api/v1/ready` from the API.

## 8. CI/CD and branch protection

1. GitHub → Settings → Secrets and variables → Actions: add the secrets in §2.
2. Create a protected Environment named `production` with required reviewers. `deploy.yml` uses it for both deploy jobs.
3. Protect `main`: require `verify` from `.github/workflows/ci.yml`, require PR review, disallow force pushes.
4. Run `CI` first (push/PR). Then run `Deploy` manually with `workflow_dispatch`.
5. Remote CI has **not** been observed here because pushing is not authorized. Do not mark it as passed until GitHub shows green checks.

## 9. Post-deploy smoke checks

```bash
WEB=https://<web-domain>
API=https://<api-domain>
curl -fsS "$API/api/v1/health"
curl -fsS "$API/api/v1/ready"
curl -fsS "$API/api/v1/openapi.json" | head -c 80
curl -fsS -o /dev/null -w '%{http_code}\n' "$WEB/"
curl -fsS -X POST "$API/api/v1/auth/register" \
  -H 'Content-Type: application/json' -H 'X-GameLog-Request: 1' -H "Origin: $WEB" \
  -d '{"email":"smoke@example.test","username":"smoke_user","password":"a-long-smoke-password-123"}'
```

Manual browser checks: register → receive verification mail → verify → login → search a game → add to library → log a session → write a review → update preferences → upload avatar → sign out. Check realtime notifications between two accounts. Confirm `https://<web-domain>/api/v1/health` reaches the API through the rewrite.

## 10. Rollback

1. **Render:** Deployments → select previous healthy deploy → **Redeploy**. For schema changes, roll forward with a new migration; do not reverse migrations on live data unless the migration is explicitly reversible and backed up.
2. **Vercel:** Deployments → previous deployment → **Promote to Production**.
3. **Worker:** scale down or redeploy the previous image; remove queued jobs only after inspecting `JobRun` rows.
4. **Database:** use Neon point-in-time restore/branch to recover; see `docs/BACKUP_AND_RECOVERY.md`.

## 11. Security checks before going public

- `ACCESS_TOKEN_SECRET` unique and ≥32 characters; no default secret from Compose.
- `WEB_ORIGIN` is the exact HTTPS origin; production config rejects `http://`.
- No `.env` or secrets in git (`git grep` for keys; check `.gitignore`).
- Compose development passwords are not reused.
- SMTP uses TLS; RAWG key only on the server; Cloudinary secrets only on the server.
- Rate limits are in-process; add a shared Redis store if you run multiple API instances.
- Review `docs/SECURITY.md` for remaining gaps (multi-instance Socket.IO adapter, Web Locks refresh coordination, distributed rate limiting).
