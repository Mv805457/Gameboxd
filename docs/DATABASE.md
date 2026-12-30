# Database Design

Schema: `apps/api/prisma/schema.prisma`. Migrations: `apps/api/prisma/migrations/`. Seed: `apps/api/prisma/seed.ts` and `apps/api/scripts/bench-seed.ts`. Tests use isolated local databases whose names end in `_test`.

## 1. Models and normalization

20 models and 8 enums:

- **Identity**: `User` (profile, privacy, favorite genres/platforms arrays, notification preference booleans), `OAuthAccount` (unique `(provider, providerAccountId)` and `(userId, provider)`), `Session`, `RefreshToken` (digest unique), `ActionToken` (purpose `VERIFY_EMAIL` / `RESET_PASSWORD` / `REAUTH_DELETE`), `Mute`, `SavedSearch`, `SearchHistory`.
- **Catalogue**: `Game` (`rawgId` unique), `Genre` (int id from catalogue), `GameGenre` (composite PK junction).
- **Play**: `LibraryEntry` (unique `(userId, gameId)`, optimistic `version`, `LibraryStatus`, `Visibility`), `PlaySession` (duration, progress, milestone), `Collection` + `CollectionGame` (composite PK).
- **Social content**: `Review` (unique `(userId, gameId)`), `ReviewLike` (composite PK), `Comment` (self-relation replies).
- **Social graph**: `Follow` (composite PK, status `PENDING`/`ACCEPTED`), `Block` (composite PK), `Notification` (unique `dedupeKey`), `ActivityEvent`, `Report`, `AuditLog`, `JobRun` (unique `jobId`).

Normalization: `GameGenre` is a junction table (1NF/2NF/3NF) instead of a comma-separated column; each fact depends on its full key. User preference arrays (`favoriteGenres`, `favoritePlatforms`) are deliberate bounded denormalized lists (max 10 validated) for profile display.

## 2. ER diagram

```mermaid
erDiagram
  User ||--o{ Session : has
  Session ||--o{ RefreshToken : rotates
  User ||--o{ ActionToken : requests
  User ||--o{ OAuthAccount : links
  User ||--o{ LibraryEntry : owns
  User ||--o{ Review : writes
  User ||--o{ Collection : curates
  User ||--o{ Notification : receives
  User ||--o{ ActivityEvent : creates
  User ||--o{ Follow : "follower/followed"
  User ||--o{ Block : "blocker/blocked"
  User ||--o{ Mute : "muter/muted"
  LibraryEntry }o--|| Game : references
  LibraryEntry ||--o{ PlaySession : logs
  Review }o--|| Game : rates
  Review ||--o{ ReviewLike : receives
  Review ||--o{ Comment : receives
  Comment ||--o{ Comment : replies
  Collection ||--o{ CollectionGame : contains
  Game ||--o{ CollectionGame : included
  Game ||--o{ GameGenre : tagged
  Genre ||--o{ GameGenre : classifies
  User ||--o{ Report : files
  User ||--o{ AuditLog : performs
  Review ||--o{ ActivityEvent : publishes
  LibraryEntry ||--o{ ActivityEvent : records
```

## 3. Constraints and cascades

- **Unique**: `User.email`, `User.username`, `Game.rawgId`, `Genre.slug`, `RefreshToken.digest`, `ActionToken.digest`, `LibraryEntry(userId, gameId)`, `Review(userId, gameId)`, `Notification.dedupeKey`, `Notification` dedupe, `JobRun.jobId`, `OAuthAccount(provider, providerAccountId)`, `OAuthAccount(userId, provider)`.
- **Composite keys**: `GameGenre`, `CollectionGame`, `ReviewLike`, `Follow`, `Block`, `Mute`.
- **Cascade**: owned rows (`Session`, `RefreshToken`, `ActionToken`, `LibraryEntry`, `Review`, `Comment`, `Collection`, `Notification`, `ActivityEvent`, preferences) delete with their user; `ReviewLike` and `CollectionGame` delete with parent; `Game` relations are `Restrict` so deleting a game cannot silently erase history; `Report.reporterId`, `Report.resolvedById`, `AuditLog.actorId`, `Notification.actorId` use `SetNull` to preserve records.
- No PostgreSQL `CHECK` constraints are declared; range checks (rating 1–10, progress 0–100, duration 1–1440, date formats) are enforced in Zod at the API boundary.

## 4. Indexes and rationale

| Index                                                    | Table                                        | Purpose                                                                          |
| -------------------------------------------------------- | -------------------------------------------- | -------------------------------------------------------------------------------- |
| `(userId, status, updatedAt)`                            | `LibraryEntry`                               | library filter + sort                                                            |
| `(userId, updatedAt)`                                    | `LibraryEntry`                               | default library sort without scanning/sorting all rows (added in `perf_indexes`) |
| `(userId, createdAt)` / `(userId, readAt)` / `(actorId)` | `Notification`                               | inbox page and unread count                                                      |
| `(userId, createdAt, id)`                                | `ActivityEvent`                              | feed cursor pagination                                                           |
| `(gameId, createdAt)`                                    | `Review`                                     | game review listing/sorting                                                      |
| `(entryId, playedAt)`                                    | `PlaySession`                                | session history and date ranges                                                  |
| `(entryId)`                                              | `PlaySession`                                | totals group-by                                                                  |
| `(userId, createdAt)`                                    | `Collection`, `SavedSearch`, `SearchHistory` | user list ordering                                                               |
| `(createdAt)` / `(targetType, targetId)`                 | `AuditLog`                                   | admin audit listing                                                              |
| `(status, createdAt)`                                    | `Report`                                     | report queue                                                                     |
| `(name, startedAt)` / `(status)`                         | `JobRun`                                     | job monitoring                                                                   |
| `(expiresAt)` etc.                                       | sessions/tokens                              | cleanup job                                                                      |

Migrations: `20261230052948_init`, `20261230061714_notification_actor`, `20261230063500_activity_relations`, `20261230065000_moderation`, `20261230105807_core_features`, `20261230121453_perf_indexes`, `20261230121733_drop_unused_activity_index`.

A trial index `ActivityEvent(userId, visibility, createdAt, id)` made the feed slower at 5,000 events (0.529 ms → 2.176 ms, planner chose a sequential scan) and was removed by migration `drop_unused_activity_index`. This negative result is documented in `docs/PERFORMANCE.md`.

## 5. Transactions, isolation, and concurrency

| Path                                         | Isolation / mechanism                 | Why                                             |
| -------------------------------------------- | ------------------------------------- | ----------------------------------------------- |
| Review upsert + activity + mentions          | default ReadCommitted transaction     | consistent writes                               |
| `GET /reviews` list + average + distribution | `RepeatableRead`                      | items and aggregate see one snapshot            |
| `GET /analytics/export.json`                 | `RepeatableRead`                      | consistent export                               |
| Follow / block / accept request              | `Serializable`                        | prevents write skew across two-direction checks |
| Library update                               | conditional `updateMany` on `version` | optimistic concurrency (`409 STALE_OR_MISSING`) |
| Refresh rotation                             | conditional consume of digest         | replay detection                                |
| Likes, follows, notifications                | unique keys + `skipDuplicates`        | idempotent under races                          |
| Jobs                                         | unique `JobRun.jobId`                 | duplicate execution guard                       |

Concurrency tests in `app.integration.test.ts` prove: duplicate library adds return `[201, 409]`; stale update returns 409; simultaneous review upserts leave one row; duplicate helpful votes leave one like and one notification; concurrent profile updates both succeed; concurrent cleanup runs are safe.

## 6. Derived data

Playtime is never stored as a mutable counter. `LibraryEntry` totals are computed from `PlaySession.durationMin` with `groupBy` in library listing and `aggregate` in analytics, so editing or deleting a session immediately updates every view. Rating averages are computed from `Review.ratingHalf`. Bookmark counters are not stored; counts use relation `_count`.

## 7. Example queries and EXPLAIN ANALYZE

See `docs/PERFORMANCE.md` §3 for plans and timings on the synthetic `gamelog_bench` database (1,000 users, 5,000 games, 20,000 library entries). Key results:

- Library sort uses `LibraryEntry_userId_updatedAt_idx` after the migration; at 20 rows the timing difference was noise (0.176 ms vs 0.206 ms), and the index is kept for growth.
- Review list uses `Review_gameId_createdAt_idx` (0.108 ms).
- Feed uses per-followee bitmap index scans on the existing `(userId, createdAt, id)` index (0.529 ms).

Example manual SQL (safe read-only):

```sql
-- Playtime per game for a user
SELECT g.name, SUM(s."durationMin") AS minutes
FROM "PlaySession" s
JOIN "LibraryEntry" e ON e.id = s."entryId"
JOIN "Game" g ON g.id = e."gameId"
WHERE e."userId" = '<user-id>'
GROUP BY g.name
ORDER BY minutes DESC;

-- Feed cursor page
SELECT id, kind, "createdAt"
FROM "ActivityEvent"
WHERE "userId" = ANY($1) AND (kind <> 'GAME_STARTED' OR visibility IN ('PUBLIC','FOLLOWERS'))
  AND ("createdAt", id) < ($2, $3)
ORDER BY "createdAt" DESC, id DESC
LIMIT 20;
```

## 8. Migrations and operations

- Local/dev: `pnpm db:migrate` (creates a migration). CI/production: `pnpm db:deploy` or `prisma migrate deploy` with a direct connection.
- Never run `prisma migrate reset` against a shared or production database.
- Seed: `pnpm db:seed` is idempotent for the demo catalogue; demo user only when `SEED_DEMO_PASSWORD` is set.
- Cleanup: `cleanupExpired` / `jobs:cleanup` removes expired sessions, refresh tokens, and action tokens.
- Backup/restore: see `docs/BACKUP_AND_RECOVERY.md`.
