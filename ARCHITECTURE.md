# GameLog Architecture (overview)

The canonical architecture document is [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md). It contains Mermaid diagrams for the system context, request lifecycle, authentication flows, database ER model, and deployment view.

Quick summary:

- **Monorepo**: `apps/web` (React 19, Vite, TanStack Query, Recharts), `apps/api` (Express 5, Zod, Prisma, Socket.IO, Pino, BullMQ worker), shared root tooling.
- **Data**: PostgreSQL 17 via Prisma (20 models, 7 migrations); Redis 7.4 optional cache for public RAWG reads plus queue/heartbeat; Cloudinary or local disk for uploads.
- **Runtime**: same-origin `/api` proxy (Vite dev, Nginx in Compose, Vercel/Render rewrite in production); HttpOnly refresh cookie + in-memory access JWT; Socket.IO hints on `/api/v1/socket.io`.
- **Worker**: `apps/api/src/worker.ts` runs repeatable BullMQ jobs (release alerts, cleanup, analytics snapshot, recommendation count) with `JobRun` tracking, retries/backoff, `/health`, Redis heartbeat, graceful shutdown.

Related docs: [`docs/SYSTEM_DESIGN.md`](docs/SYSTEM_DESIGN.md), [`docs/DATABASE.md`](docs/DATABASE.md), [`docs/AUTHENTICATION.md`](docs/AUTHENTICATION.md), [`docs/CACHING.md`](docs/CACHING.md), [`docs/BACKGROUND_JOBS.md`](docs/BACKGROUND_JOBS.md), [`docs/DEPLOYMENT_CHECKLIST.md`](docs/DEPLOYMENT_CHECKLIST.md).
