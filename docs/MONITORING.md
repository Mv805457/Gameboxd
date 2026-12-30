# Monitoring and Operations

## Health endpoints

| Endpoint                              | Service | Meaning                                                                                                                                                                                                                       |
| ------------------------------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/v1/health`                  | API     | Liveness only: `{ data: { status: "ok" } }`. Skips rate limiting.                                                                                                                                                             |
| `GET /api/v1/ready`                   | API     | Readiness: database ping (`SELECT 1`), Redis status (`connected`/`disabled`/`unavailable`), worker status from heartbeat (`connected`/`unavailable`/`disabled`). Returns 503 `DATABASE_UNAVAILABLE` if PostgreSQL ping fails. |
| `GET /health` on `WORKER_PORT` (3002) | Worker  | 200 when Redis heartbeat <60 s old and no heartbeat error in the last 15 s; 503 degraded otherwise. Reports `schedules` and `lastHeartbeat`.                                                                                  |

Docker Compose health checks: API uses `/api/v1/ready` via Node fetch; web uses `wget http://127.0.0.1:8080/`; worker uses `/health`; PostgreSQL uses `pg_isready`; Redis uses `redis-cli ping`.

## Logs

- API uses Pino HTTP with a generated request ID (`X-Request-Id` response header) and redacts `authorization`, `cookie`, and `set-cookie`.
- Worker uses Pino with events for completed/failed jobs, schedule registration, shutdown, and heartbeat errors.
- Cache logs Redis unavailability at most once per 30 seconds.
- Logs are JSON to stdout/stderr suitable for Render/Docker log capture. Sentry is not wired in this repository.

## What to watch

| Signal                          | Source                                 | Action                                                                        |
| ------------------------------- | -------------------------------------- | ----------------------------------------------------------------------------- |
| `/ready` database not connected | API                                    | Check PostgreSQL/Neon status, connection string, pool limits.                 |
| `/ready` redis unavailable      | API                                    | Redis down or wrong URL; cache degrades, worker heartbeat will fail too.      |
| `/ready` worker unavailable     | API                                    | Worker not running or Redis heartbeat expired; release alerts/cleanup paused. |
| Worker `/health` 503            | Worker                                 | Check Redis connectivity and worker logs; restart if stuck.                   |
| `JobRun` FAILED rows            | `GET /api/v1/admin/jobs`, Admin UI, DB | Inspect `error`, fix cause, BullMQ retries up to 5 attempts.                  |
| `AuditLog`                      | `GET /api/v1/admin/audit`, Admin UI    | Review moderation/suspension actions.                                         |
| API 5xx rate                    | platform logs                          | Pino logs include request IDs; correlate with `X-Request-Id`.                 |
| Render free service sleep       | platform                               | First request latency after idle; keep-alive or paid instance if needed.      |

## Useful queries

```sql
-- Recent job failures
SELECT name, status, attempts, "startedAt", "finishedAt", left(error, 120)
FROM "JobRun" WHERE status = 'FAILED' ORDER BY "startedAt" DESC LIMIT 20;

-- Active sessions and refresh token counts
SELECT count(*) FROM "Session" WHERE "revokedAt" IS NULL AND "expiresAt" > now();
SELECT count(*) FROM "RefreshToken" WHERE "consumedAt" IS NULL AND "expiresAt" > now();

-- Notification volume by kind (last 24h)
SELECT kind, count(*) FROM "Notification" WHERE "createdAt" > now() - interval '24 hours' GROUP BY kind;

-- Open reports
SELECT count(*) FROM "Report" WHERE status = 'OPEN';
```

## Admin monitoring UI

`/admin` (ADMIN/MODERATOR) shows overview counts, report queue, user directory with suspend/restore, content removal, and audit log. `GET /api/v1/admin/jobs` (ADMIN) returns the last 50 `JobRun` rows.

## Benchmarks as monitoring

Repeatable scripts for performance checks: `scripts/bench-seed.ts`, `scripts/bench-run.ts`, `scripts/evaluate-recommendations.ts`. See `docs/PERFORMANCE.md` for expected output ranges and limitations. Always use the isolated `gamelog_bench` database.

## Alerting suggestions (future)

- Healthcheck failure alerts from the hosting provider for API `/ready` and worker `/health`.
- Log-based alert on 5xx count and worker `Job failed`.
- Database storage/connection alerts from Neon; Upstash Redis command/eviction alerts.
- Queue backlog alert by querying BullMQ counts or failed `JobRun` rows.
