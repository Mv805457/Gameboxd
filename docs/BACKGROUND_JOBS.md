# Background Jobs and Worker

Code: `apps/api/src/jobs/queues.ts`, `processors.ts`, `runner.ts`, `apps/api/src/worker.ts`, `apps/api/src/worker.ts` tests in `features.integration.test.ts` and `app.integration.test.ts`. Docker Compose service: `worker` (`node dist/worker.js`).

## Architecture

```mermaid
flowchart LR
  S[Repeatable schedulers] --> Q[(BullMQ queue gamelog-jobs on Redis)]
  Q --> W[Worker process concurrency 2]
  W --> R[runTrackedJob -> JobRun row]
  R --> P[Processors]
  P --> DB[(PostgreSQL)]
  P --> M[SMTP mailer]
  P --> RAWG[RAWG provider]
  W --> H[Health HTTP :3002]
  W --> HB[Redis heartbeat key every 10s]
```

- Redis URL is required for the worker (`REDIS_URL`); the worker exits with a fatal log if missing.
- Queue default job options: 5 attempts, exponential backoff starting at 2 s, keep last 100 completed and 200 failed jobs.
- Schedules use `upsertJobScheduler` so restarts do not duplicate schedules.

## Scheduled jobs

| Scheduler id                         | Job name                    | Interval       | What it does                                                                                                                                                                              | Idempotency                                                     |
| ------------------------------------ | --------------------------- | -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| `schedule-release-alerts`            | `release-alerts`            | every 1 hour   | Scans up to 5000 `WISHLIST` entries whose game releases from today through `today + RELEASE_ALERT_DAYS` (default 7) and creates a `RELEASE_ALERT` notification per user/game/release date | `dedupeKey = release:<userId>:<gameId>:<day>`; preference-aware |
| `schedule-cleanup-expired`           | `cleanup-expired`           | every 6 hours  | `cleanupExpired(db)`: deletes expired sessions, consumed/expired refresh tokens, and expired/used action tokens                                                                           | Deletes by condition; safe to run concurrently (tested)         |
| `schedule-analytics-aggregate`       | `analytics-aggregate`       | every 24 hours | Counts users, games, library entries, reviews, activity events, notifications (snapshot metrics for monitoring)                                                                           | Read-only                                                       |
| `schedule-recommendations-generated` | `recommendations-generated` | every 24 hours | Counts users with favorite or ≥3.5-star library entries (up to 1000); placeholder for future snapshot table                                                                               | Read-only                                                       |

On-demand job names supported by `createJobProcessor`:

- `metadata-refresh` — refreshes up to 3 recently updated games from RAWG when `RAWG_API_KEY` is set; otherwise returns `{ refreshed: 0, skipped: 'provider-not-configured' }`. Failures keep existing metadata.
- `email-delivery` — requires `{ to, subject, text }`; sends through the mailer; throws if `to` or `subject` is missing.

## Execution tracking and retries

`runTrackedJob(db, name, { jobId, attempts }, handler)`:

1. Inserts a `JobRun` row with status `RUNNING` and unique `jobId` (`<jobName>:<jobId>:attempt-<n>` from BullMQ).
2. If the insert hits unique violation `P2002`, returns `{ skipped: true }` (duplicate delivery protection).
3. On success updates status `COMPLETED`, `finishedAt`, and JSON `meta` with the result.
4. On failure updates status `FAILED`, `finishedAt`, truncated error (2000 chars), then rethrows so BullMQ retries with backoff.

Admins can inspect recent runs at `GET /api/v1/admin/jobs` (last 50) and in the Admin UI. `JobRun` rows do not include partial results from failed attempts beyond the error message.

## Health and graceful shutdown

- Health server listens on `WORKER_PORT` (default 3002) and responds to `/health`.
- Healthy (`200 ok`) when the last Redis heartbeat was written within 60 seconds and no Redis heartbeat error occurred in the last 15 seconds; otherwise `503 degraded` with `worker: "unavailable"`.
- Heartbeat key: `gamelog:worker:heartbeat`, value `{ at, pid }`, TTL 30 s, written every 10 s. The API `/api/v1/ready` reports `worker: "connected"` when the key is fresh (<60 s) and `"unavailable"` otherwise.
- `SIGTERM`/`SIGINT`: stops heartbeat timer, closes health server, waits for `worker.close()` and `queue.close()`, deletes the heartbeat key, disconnects Redis and Prisma, exits 0. A 15 s fallback timer forces exit 1.

Verified manually in this workspace: worker `/health` returned `{"status":"ok","worker":"connected","schedules":true,...}`, `/ready` reflected connected/unavailable transitions when Redis was stopped/started, and the lingering host worker on port 3002 was identified by its command line (`src/worker.ts`) before being stopped.

## Local run and test

```bash
# Local host process (needs REDIS_URL, DATABASE_URL)
pnpm --filter @gamelog/api worker

# Built process
pnpm --filter @gamelog/api worker:start

# One-off cleanup script
pnpm --filter @gamelog/api jobs:cleanup
```

Tests in `features.integration.test.ts` cover release alert creation/dedupe, preference suppression, processor outputs, unknown job errors, `runTrackedJob` success/skip/failure, schedule registration count, and Redis URL parsing (including TLS/password/db).

## Deployment note

Render background workers are a paid service type; `render.yaml` defines `gamelog-worker` with `plan: starter`. On a strictly free budget, remove the worker service and run cleanup/release jobs from a scheduled GitHub Actions workflow or a machine you control against production `REDIS_URL`/`DATABASE_URL` (see `docs/DEPLOYMENT_CHECKLIST.md` §7). Without a worker, `/api/v1/ready` reports `worker: "unavailable"` and queued repeatable work does not run.
