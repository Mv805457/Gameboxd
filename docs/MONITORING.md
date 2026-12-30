# Monitoring & Reliability

## Health & Readiness Probes

- **Liveness**: `GET /api/v1/health` returns `{ "data": { "status": "ok" } }` as long as the Express process can serve HTTP requests.
- **Readiness**: `GET /api/v1/ready` verifies PostgreSQL connectivity (`SELECT 1`) and reports optional Redis state (`connected`, `disabled`, or `unavailable`). Returns HTTP `503` only when PostgreSQL is unreachable; Redis degradation does not take the API out of rotation.

## Structured Logging & Redaction

GameLog uses **Pino** (`pino-http` in `apps/api/src/app.ts`). Every request receives a UUID `X-Request-Id` header and matching log field so errors reported by users map directly to server logs.

Sensitive headers are redacted before serialization:

- `req.headers.authorization`
- `req.headers.cookie`
- `res.headers.set-cookie`

## Graceful Shutdown

`apps/api/src/server.ts` handles `SIGTERM` and `SIGINT` with a 10-second safety deadline:

1. Closes Socket.IO and stops accepting new traffic.
2. Closes the Redis client connection.
3. Disconnects Prisma cleanly.
4. Exits with code `0` (or `1` on shutdown failure or timeout).

## Error Envelope

All errors flow through `apps/api/src/errors.ts` and return:

```json
{
  "error": {
    "code": "STALE_OR_MISSING",
    "message": "This entry changed or no longer exists. Refresh and try again.",
    "requestId": "..."
  }
}
```

Stack traces and raw database error messages are never sent to clients.
