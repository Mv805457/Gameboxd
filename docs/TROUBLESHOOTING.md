# Troubleshooting

## Database Connection Errors (`503 DATABASE_UNAVAILABLE`)

1. Confirm PostgreSQL is running (`docker compose ps` or managed provider dashboard).
2. Check `DATABASE_URL` and `DIRECT_URL` in `apps/api/.env`.
3. Local Docker Compose maps PostgreSQL to `127.0.0.1:55432` (not `5432`).
4. Verify pending migrations with `pnpm --filter @gamelog/api exec prisma migrate status`.

## CORS / Origin Errors (`403 ORIGIN_FORBIDDEN`)

- Ensure `WEB_ORIGIN` in the API environment matches the exact browser origin (scheme + host + port, no trailing slash).
- Example: `http://localhost:5173` vs `http://127.0.0.1:5173` are different origins.

## CSRF Header Failure (`403 CSRF_CHECK_FAILED`)

- All state-changing `/api/v1` requests (`POST`, `PUT`, `PATCH`, `DELETE`) require header `X-GameLog-Request: 1`.
- In Swagger UI (`/api/v1/docs/`), click **Authorize** and set `csrfHeader` to `1`.

## Authentication / Refresh Loop (`401 UNAUTHENTICATED`)

- Verify system clock accuracy (JWT expiry is 15 minutes).
- In production, confirm `WEB_ORIGIN` uses `https://` and cookies are sent over HTTPS (`secure: true`).
- Opening multiple tabs simultaneously can race a single-use refresh token and trigger replay protection, revoking the session. Sign back in; cross-tab Web Locks coordination is tracked as a follow-up improvement.

## RAWG Discovery Returns `503 GAME_PROVIDER_UNCONFIGURED`

- Set a valid `RAWG_API_KEY` in `apps/api/.env` (or Compose `.env`) and restart the API.
- GameLog intentionally never fabricates games in development or production when the key is missing.

## Redis Unavailable

- Check `GET /api/v1/ready` — `redis: "unavailable"` means caching is bypassed, not that the API is down.
- Confirm `REDIS_URL` (`redis://localhost:56379` locally, `redis://redis:6379` inside Docker Compose).

## Docker Rebuild Looks Stale

- Rebuild images explicitly: `docker compose up --build -d`.
- Do **not** run `docker compose down -v` unless you want to erase local database data.
