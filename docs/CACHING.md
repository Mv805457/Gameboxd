# Caching Strategy

GameLog uses an optional **Redis cache-aside** layer implemented in `apps/api/src/cache.ts` and wired into the catalogue endpoints in `apps/api/src/games/routes.ts`.

## Design Goals

1. **Protect external API quotas**: RAWG list and detail responses are cached so repeated discovery browsing avoids redundant upstream HTTP calls.
2. **Prevent cache stampedes**: Concurrent misses for the exact same canonical cache key share a single in-flight promise (`inflight` map) inside each Node.js process.
3. **Graceful degradation**: Redis is strictly an acceleration layer, never a source of truth. If `REDIS_URL` is omitted or Redis disconnects, reads transparently fall through to the upstream loader without throwing 500s.

## Key Convention

```text
gamelog:v1:<namespace>:<canonical-params>
```

Parameters are sorted alphabetically so `?page=2&ordering=-rating` and `?ordering=-rating&page=2` share the same slot. Parameter strings longer than 120 characters are hashed with SHA-256 (first 24 hex characters) to keep Redis keys bounded.

| Namespace      | Example TTL   | Purpose                            |
| -------------- | ------------- | ---------------------------------- |
| `games:list`   | 300s (5 min)  | Discovery/search pages from RAWG   |
| `games:detail` | 900s (15 min) | Individual game metadata from RAWG |

## Failure & Timeout Controls

- `connectTimeout: 2000ms`
- `commandTimeout: 1000ms`
- `maxRetriesPerRequest: 1`
- `enableOfflineQueue: false` (commands fail fast rather than piling up in memory)
- Error logs are rate-limited to once every 30 seconds to avoid log storms during an outage.

## Invalidation Tradeoffs

Catalogue data from RAWG changes infrequently, so bounded TTLs avoid complex manual invalidation. User-specific data (library entries, reviews, notifications, sessions) is **not** stored in Redis so PostgreSQL remains strictly authoritative and authorization/privacy rules cannot serve stale cross-user data.
