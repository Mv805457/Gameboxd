# GameLog System Design

This document separates what is implemented today from hypothetical scale-out plans.

## 1. Implemented design (single instance, measured locally)

```mermaid
flowchart LR
  C[React SPA] -->|REST| API[Express API]
  C <-->|Socket.IO hints| API
  API --> P[(PostgreSQL)]
  API --> R[(Redis cache)]
  W[BullMQ worker] --> P
  W --> R
  W --> SMTP[SMTP]
```

- Stateless HTTP handlers read/write PostgreSQL through Prisma.
- Auth state is DB-backed sessions plus short-lived JWTs; the database is checked on every authenticated request.
- Catalogue reads use optional Redis cache-aside with TTLs and per-process singleflight.
- Activity feed is a read-time query over accepted follows with visibility, block, mute, and suspension predicates.
- Recommendations use content vectors over genres, tags, platforms, and developers, plus a collaborative co-occurrence boost, diversity re-ranking, and explanations.
- Analytics use SQL aggregation (`GROUP BY`, `SUM`, `AT TIME ZONE`) and `@js-temporal/polyfill` for timezone-correct day boundaries.
- Background work runs in a separate Node worker consuming BullMQ repeatable jobs; each run is recorded in `JobRun` with an idempotency key.
- Moderation writes immutable `AuditLog` rows inside the same transaction as the action.

## 2. Key design questions

### Feed: read-time vs write-time

Implemented: read-time. `GET /api/v1/feed` selects `ActivityEvent` rows for the viewer or accepted followees, filtering blocked/muted/suspended users and visibility at query time, using keyset cursor pagination on `(createdAt, id)`.

- Pros: no fan-out writes; privacy/block/mute changes apply immediately; simpler and adequate at small/medium scale.
- Cons: cost grows with number of followees and events; expensive at celebrity scale; pagination query can become complex.
- Evolution: hybrid fan-out — push regular users' events into per-follower timelines, keep celebrity accounts pull-based; or a dedicated timeline service.

### Notifications: hints, not payloads

Notifications are persisted transactionally with the triggering action. After commit, a process-local emitter tells Socket.IO to send `notifications:changed` to the recipient's sockets. Clients refetch `GET /api/v1/notifications`.

- Pros: offline clients recover; no missed data; re-authentication of sockets before hints.
- Cons: single-process emitter only. Multi-instance requires `@socket.io/redis-adapter` or a BullMQ outbox consumer.

### Cache consistency

Cache only public RAWG catalogue reads (`gamelog:v1:...`) with TTLs (5 minutes list, 15 minutes detail). User data is never cached in Redis, so privacy changes are immediate.

### Recommendations

Offline/batch generation is a worker job (`recommendations-generated`), and the API computes recommendations per request from the viewer's library and profile favorites with a bounded candidates list. Collaborative scores activate only with at least two neighbours sharing liked games. All evaluation uses a deterministic **synthetic** dataset.

### Analytics

Summary metrics are computed per request with indexed aggregate queries. The activity endpoint uses timezone-aware SQL. The 2-second outlier observed in one local benchmark run is reported in `docs/PERFORMANCE.md`; the summary query is a known candidate for materialization at larger scale.

### Consistency and concurrency

Optimistic concurrency for library edits, serializable transactions for follow/block, repeatable-read transactions for review lists and exports, unique constraints for duplicates, and idempotency keys for likes, notifications, and jobs. See `docs/DATABASE.md`.

## 3. Scale path (hypothetical, not measured)

| Users | Expected pressure                                                                                     | Changes                                                                                                                                                                                                                   |
| ----- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1k    | None; single API + PostgreSQL + Redis is comfortable.                                                 | Current architecture.                                                                                                                                                                                                     |
| 10k   | API CPU, feed/recommendation queries, image bandwidth, email latency.                                 | 2+ API replicas behind a load balancer; shared Redis adapter for Socket.IO; Redis-backed rate limiting; Cloudinary CDN; connection pooler (PgBouncer/Neon pooler); worker queue monitoring.                               |
| 100k  | DB write contention (likes, follows, sessions), feed fan-out, analytics cost, recommendation compute. | Read replica for analytics/feed; hybrid feed fan-out; counter tables or batched writes for likes; pre-aggregated analytics; partition `ActivityEvent`/`Notification` by time; dedicated worker pool; object storage; CDN. |
| 1M    | Primary write saturation, storage size, recommendation training, hotspot keys, multi-region.          | Shard/partition hot tables; dedicated search service (OpenSearch/Meilisearch); CDC to warehouse; precomputed recommendation batches per segment; multi-region replicas with failover; edge cache; autoscaled workers.     |

Every change at scale must be measured again with warm-up runs, enough samples, and controlled concurrency. Synthetic benchmark numbers from this repository are not production claims.

## 4. Failure modes and behavior

| Failure                   | Behavior                                                                                                                                           |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| PostgreSQL down           | `/api/v1/ready` returns `503 DATABASE_UNAVAILABLE`; API errors return `500`/`503` through the error handler.                                       |
| Redis down                | API cache falls through to provider; `/ready` reports `redis: "unavailable"`; worker health degrades and `/ready` reports `worker: "unavailable"`. |
| RAWG missing key          | `503 GAME_PROVIDER_UNCONFIGURED`.                                                                                                                  |
| RAWG timeout/5xx/429      | Retry with exponential backoff (up to 3 tries, 6s timeout), then `503 GAME_PROVIDER_UNAVAILABLE`.                                                  |
| Worker down               | Emails triggered synchronously by routes still send; queued repeatable jobs pause; `/ready` shows `worker: "unavailable"`.                         |
| OAuth not configured      | Provider endpoints return `503 OAUTH_NOT_CONFIGURED`; providers endpoint reports `false`.                                                          |
| Email/SMTP down           | Registration/verification request errors surface; retry via worker queue where applicable.                                                         |
| Render free service sleep | First request is slow; WebSockets drop. Keep-alive pings or a paid instance if that matters.                                                       |
