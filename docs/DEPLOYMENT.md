# Deployment

GameLog is **prepared for deployment but not deployed**. `docs/DEPLOYMENT_CHECKLIST.md` is the authoritative step-by-step guide (providers, free tiers, credentials, registration links, smoke checks, rollback). This page summarizes the deployment artifacts and decisions.

## Artifacts in the repository

| File                                                               | Purpose                                                                                                                                   |
| ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `render.yaml`                                                      | Render Blueprint: `gamelog-api` web service, `gamelog-worker` background worker, optional `gamelog-web` static site with `/api/*` rewrite |
| `vercel.json`                                                      | Vercel build settings, `/api/*` rewrite to the Render API, SPA fallback, cache/security headers                                           |
| `deploy/production.env.example`                                    | Production environment template with required variables and placeholders                                                                  |
| `.github/workflows/ci.yml`                                         | CI on push/PR (format, lint, typecheck, migrations, API/web/E2E tests, build, audit, Docker builds, Trivy scans)                          |
| `.github/workflows/deploy.yml`                                     | Manual `workflow_dispatch` deploy with protected `production` environment (Render hooks + Vercel CLI)                                     |
| `docker-compose.yml`, `apps/api/Dockerfile`, `apps/web/Dockerfile` | Local multi-service stack and multi-stage images                                                                                          |
| `docs/DEPLOYMENT_CHECKLIST.md`                                     | Exact setup instructions and required credentials                                                                                         |
| `docs/BACKUP_AND_RECOVERY.md`                                      | Backup, restore drills, rollback                                                                                                          |

## Provider notes (verify current limits at signup)

Outbound web fetch was unavailable when this checklist was finalized, so re-check current pricing/limits from the official links before creating resources:

- **Render** (https://render.com/docs/free): free web services sleep after inactivity and have ephemeral disks; background workers are a paid service type. Plan `starter` is used for the worker in `render.yaml`.
- **Vercel** (https://vercel.com/docs/limits): Hobby is for personal, non-commercial use. External `/api/*` rewrites proxy REST; Socket.IO WebSocket upgrades through that rewrite must be verified. The Render static web service is an alternative with a same-origin rewrite.
- **Neon** (https://neon.com/docs/introduction/plans): pooled URL for runtime, direct URL for migrations, scale-to-zero; test restore/branching.
- **Upstash** (https://upstash.com/docs/redis/overall/pricing): TLS URL; BullMQ needs no-eviction behavior for queue keys.
- **Cloudinary** (https://cloudinary.com/pricing): required for durable uploads on ephemeral hosts.
- **SMTP**: any transactional provider with TLS (port 465 / `SMTP_SECURE=true`).
- **RAWG** (https://rawg.io/apidocs): free plan is non-commercial; verify terms and caching/attribution.

## Required actions from the owner

1. Create accounts: Render, Vercel, Neon, Upstash, Cloudinary, SMTP provider, RAWG; optional Google/GitHub OAuth apps and Sentry.
2. Supply credentials in Render environment variables and GitHub secrets as listed in `docs/DEPLOYMENT_CHECKLIST.md` §2.
3. Replace `https://gamelog-api.onrender.com` in `vercel.json` with the real Render URL (or use a custom domain).
4. Set `WEB_ORIGIN` to the exact HTTPS frontend origin and OAuth redirect URIs accordingly.
5. Push the repository (not done in this workspace), verify GitHub Actions CI passes, configure branch protection, then run the manual Deploy workflow or deploy from provider dashboards.
6. Execute post-deploy smoke checks and one backup/restore drill.

No paid resources should be created without explicit approval. Do not use Compose development passwords or the sample token secret in production.
