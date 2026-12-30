# Caching Strategy

Implemented in `apps/api/src/cache.ts`, wired into `apps/api/src/games/routes.ts` and `apps/api/src/app.ts` (`/api/v1/ready`). Tests: `apps/api/src/cache.test.ts`, `apps/api/src/app.integration.test.ts` (Redis status and fallback).

## What is cached

| Namespace            | Key inputs                                                                 | TTL   | Endpoint                         |
| -------------------- | -------------------------------------------------------------------------- | ----- | -------------------------------- |
| `games:list`         | sorted query parameters after validation (search, page, filters, ordering) | 300 s | `GET /api/v1/games`              |
| `games:autocomplete` | lowercased `q`                                                             | 60 s  | `GET /api/v1/games/autocomplete` |
| `games:similar`      | game id                                                                    | 900 s | `GET /api/v1/games/:id/similar`  |
| `games:detail`       | game id                                                                    | 900 s | `GET /api/v1/games/:id`          |

Only public RAWG catalogue data is cached. User-specific data (library, reviews, feed, notifications, analytics, recommendations) is always read from PostgreSQL so privacy, blocks, suspensions, and writes take effect immediately.

## Key format

`gamelog:v1:<namespace>:<k=v&k=v...>` with keys sorted and `undefined` values removed. If the canonical string exceeds 120 characters, the key becomes `gamelog:v1:<namespace>:h:<first 24 hex chars of SHA-256>`. The `v1` prefix allows invalidating all keys by bumping the namespace version after provider contract changes.

## Cache-aside flow with stampede control

```mermaid
sequenceDiagram
  participant R as Request A
  participant S as Request B
  participant C as Cache.wrap
  participant Redis
  participant P as Provider/loader
  R->>C: wrap(key, ttl, loader)
  C->>C: inflight.get(key) -> miss
  C->>Redis: GET key
  Redis-->>C: null
  B->>C: wrap(same key)
  C->>C: inflight.get(key) -> existing Promise
  C->>P: loader() (once)
  P-->>C: value
  C->>Redis: SET key value EX ttl
  C-->>R: value
  C-->>B: same value
```

`inflight` is a `Map<key, Promise>` checked before the `await get()`, so concurrent misses collapse into one loader call. The map is per process; multiple API instances can still each miss once (acceptable for a cache of public reads).

## Failure behavior

- No `REDIS_URL`: cache object exists in disabled mode; reads call the loader directly; `/ready` reports `redis: "disabled"`.
- Redis unreachable or command timeout: `get` returns `null`, `set`/`del` ignore errors, loader still serves the request; the first error is logged at most once per 30 seconds; `/ready` reports `"unavailable"`.
- Client config: lazy connect, 2 s connect timeout, 1 s command timeout, offline queue disabled, retry backoff capped at 15 s.
- Tests prove: concurrent misses call the loader once (`cache.test.ts`); stopping Redis in Compose leaves `/ready` at 200 with `redis: "unavailable"` and catalogue requests still respond (documented in `docs/PERFORMANCE.md` and audit).

## What is not cached yet (future work)

- Recommendation responses per user (worker currently counts active preference rows; a cached snapshot table is planned).
- Analytics summaries (candidate for materialized views or short TTL cache keyed by user + date range).
- HTTP response `Cache-Control` for API JSON. Static uploads are served with `maxAge: 7d`; frontend assets are hashed by Vite/Nginx.

## Invalidation

Catalogue data is upstream-owned; TTL expiry is the invalidation mechanism. If a stale entry must be removed immediately, delete keys matching `gamelog:v1:games:*` with Redis `SCAN`/`DEL` or bump the version prefix in `buildCacheKey`.
