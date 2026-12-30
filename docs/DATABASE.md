# Database design — implemented subset

PostgreSQL is the source of truth. The Prisma schema is `apps/api/prisma/schema.prisma`; ordered migrations are in `apps/api/prisma/migrations`. Migrations are applied with `pnpm db:deploy`. They do not reset existing data.

```mermaid
erDiagram
  User ||--o{ Session : owns
  Session ||--o{ RefreshToken : rotates
  User ||--o{ ActionToken : receives
  User ||--o{ LibraryEntry : owns
  Game ||--o{ LibraryEntry : tracked_in
  LibraryEntry ||--o{ PlaySession : contains
  User ||--o{ Review : writes
  Game ||--o{ Review : receives
  Review ||--o{ Comment : has
  Review ||--o{ ReviewLike : receives
  User ||--o{ Follow : follower
  User ||--o{ Notification : receives
  User ||--o{ Notification : acts_in
  Game ||--o{ GameGenre : categorized
  Genre ||--o{ GameGenre : categorizes
```

## Integrity and normalization

Each library entry has a unique `(userId, gameId)` pair, each review a unique `(userId, gameId)` pair, and a helpful vote uses `(userId, reviewId)` as its primary key. Those constraints remain effective when requests arrive concurrently. Foreign keys prevent dangling references. User-owned records cascade on account deletion (implemented at `DELETE /api/v1/auth/me` with password confirmation). Games referenced by entries or reviews are restricted from deletion.

`GameGenre`, `Follow`, `Block`, `ReviewLike` and `CollectionGame` are join tables. They model many-to-many relationships without storing lists of IDs in one field. The schema uses atomic scalar columns (first normal form), keys join rows by their full composite key (second normal form), and separates genres and games so a genre name is not repeated for each game (third normal form). The current schema is not a complete final data dictionary: platforms, developers and publishers are not yet normalized into database tables.

Playtime is **not** stored as a mutable total. The API sums `PlaySession.durationMin` for an entry or user. Editing or deleting a session therefore changes the next aggregate without requiring a second counter update. Range and business validations (positive durations, 1–10 half-star ratings, 0–100 progress, non-negative replay counts, no self-follow/block) are enforced by Zod input schemas in the API; PostgreSQL enforces primary keys, unique composite keys, foreign keys and enum valid values. There are no `CHECK` constraints in the migrations, so direct SQL writes bypass the range rules.

## Transactions and concurrency

Refresh-token consumption uses a conditional update inside a transaction; a reused token revokes the session. Follow/block operations use serializable transactions and return a retryable conflict if PostgreSQL detects a serialization race. Library updates require a version and update only when it matches, preventing a stale client from silently overwriting another change. The catalogue game upsert commits before a library insert; an unsuccessful insert can leave a harmless shared catalogue record but cannot create a duplicate library entry.

ACID means a transaction is atomic, preserves declared consistency rules, isolates concurrent work according to its isolation level, and remains durable after commit. Isolation does not remove the need to handle retries. Indexes support lookups by user/status, game/review date, session/played date, social graph direction and notification owner/date. No `EXPLAIN ANALYZE` comparison has yet been measured; do not claim an optimization result until a representative, safe development benchmark is recorded.

## Known limits

Session-history and social-list responses currently cap results at 100. There is no query-plan benchmark, production pooling configuration, backup automation or tested restore procedure yet. An idempotent seed script (`pnpm db:seed`) inserts two genres, three demo games and, only when `SEED_DEMO_PASSWORD` is set, a demo user. Redis is not a source of truth.
