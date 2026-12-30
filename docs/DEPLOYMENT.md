# Deployment status and decisions

No public deployment has been performed. The application is not ready to be represented as production-complete: several requested features, privacy controls, operational checks and tests remain open in `TASKS.md`. Provider accounts, a RAWG key, SMTP credentials, production secrets and the owner's deployment authorization are required. Never use the Compose development password or sample token secret in production.

## Provider research (checked 2026-12-30)

- [Render free services](https://render.com/docs/free) can spin down after inactivity, have ephemeral filesystems, and are explicitly not recommended by Render for production. A sleeping process cannot reliably run scheduled work. WebSocket support and quotas must be checked again at deployment time.
- [Neon plans](https://neon.com/docs/introduction/plans) describe a free tier with usage limits and scale-to-zero. Use a pooled URL for application traffic and a direct URL for migrations where the selected provider supports both; verify SSL, connection limits, backup and restore before relying on it.
- [Vercel's terms](https://vercel.com/legal/terms) limit Hobby to personal/non-commercial use. A same-site `/api` reverse proxy is needed for the current cookie design; a concrete, tested hosting configuration is still to be supplied.
- [RAWG's API page](https://rawg.io/apidocs) lists the free plan as non-commercial and places some features on paid plans. Its [terms](https://rawg.io/tos_api) describe commercial eligibility differently. Confirm the agreement, permitted caching, attribution and quotas before deployment.
- [BullMQ's production guidance](https://docs.bullmq.io/guide/going-to-production) requires durable queue storage and a no-eviction policy. No worker or managed Redis provider has yet been selected.

Before deployment: finish security and privacy work, configure a real TLS-enabled SMTP provider, create isolated managed services, set unique secrets and exact allowed origin, apply reviewed migrations with a direct database connection, test backups and restore, configure a same-site proxy including WebSocket upgrades, verify health/readiness and rollback, and run the complete post-deployment checklist. Do not create paid resources or publish without authorization.
