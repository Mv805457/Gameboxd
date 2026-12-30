# GameLog API

Base URL: `/api/v1`. Interactive docs: `/api/v1/docs` (Swagger UI). Machine-readable spec: `/api/v1/openapi.json` (generated from `apps/api/src/openapi.ts`). Health: `/api/v1/health` (liveness) and `/api/v1/ready` (database, Redis, worker heartbeat).

## Conventions

- Success envelope: `{ "data": ... }`. Errors: `{ "error": { "code": "MACHINE_CODE", "message": "Human readable" } }`.
- State-changing requests (POST/PUT/PATCH/DELETE) must send `X-GameLog-Request: 1` and an `Origin` matching `WEB_ORIGIN` (when the client sends `Origin`).
- Authentication: `Authorization: Bearer <15-minute access token>`. Refresh uses the HttpOnly `gamelog_refresh` cookie on `/api/v1/auth`.
- Request IDs: every response has `X-Request-Id`.
- JSON body limit: 32 KB. Uploads use multipart/form-data (`image` field), max 5 MB, types JPEG/PNG/WebP/GIF.
- Common errors: `400` validation, `401 UNAUTHENTICATED`, `403 FORBIDDEN`/`CSRF_CHECK_FAILED`/`ORIGIN_FORBIDDEN`, `404 NOT_FOUND`, `409` conflicts (`STALE_OR_MISSING`, duplicates), `503` dependency/config unavailable.

## Endpoint summary

The table below lists implemented route families. Parameter details and examples are in `/api/v1/docs` and `apps/api/src/openapi.ts`.

### Authentication and account

| Method | Path                                 | Notes                                                                    |
| ------ | ------------------------------------ | ------------------------------------------------------------------------ |
| GET    | `/auth/username-available?username=` | Lowercased 3–30 char username check                                      |
| POST   | `/auth/register`                     | email, username, password (≥12 chars); sends verification mail           |
| POST   | `/auth/verify-email`                 | single-use token                                                         |
| POST   | `/auth/resend-verification`          | email; always generic response                                           |
| POST   | `/auth/forgot-password`              | email; generic response                                                  |
| POST   | `/auth/reset-password`               | token + new password; revokes sessions                                   |
| POST   | `/auth/login`                        | returns user + access token, sets refresh cookie                         |
| POST   | `/auth/refresh`                      | rotates refresh cookie; reuse revokes session                            |
| POST   | `/auth/logout`                       | revokes current session, clears cookie                                   |
| POST   | `/auth/logout-all`                   | revokes all sessions of the user                                         |
| GET    | `/auth/me`                           | profile + `hasPassword` + `oauthProviders`                               |
| POST   | `/auth/change-password`              | keeps current session, revokes others                                    |
| GET    | `/auth/sessions`                     | active sessions with `isCurrent`                                         |
| DELETE | `/auth/sessions/:id`                 | revoke one session (404 if not active/mine)                              |
| DELETE | `/auth/me`                           | password or OAuth reauth token/cookie required                           |
| GET    | `/auth/oauth/providers`              | `{ google: boolean, github: boolean }`                                   |
| GET    | `/auth/oauth/:provider/start`        | `provider` = google\|github; redirects to provider                       |
| POST   | `/auth/oauth/:provider/start`        | signed-in; body `{ mode: 'link' \| 'reauth' }`; returns `{ url }`        |
| GET    | `/auth/oauth/:provider/callback`     | validates state/nonce, exchanges code, links/creates/signs in, redirects |

### Games, search, and journal

| Method | Path                                 | Notes                                                                                                                                                                                         |
| ------ | ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/games`                             | Search/discovery proxy with filters (`search`, `genres`, `platforms`, `dates`, `minRating`, `maxRating`, `developers`, `publishers`, `tags`, `ordering`, `page`, `page_size`) and Redis cache |
| GET    | `/games/autocomplete?q=`             | Lightweight list for autocomplete                                                                                                                                                             |
| GET    | `/games/:id`                         | RAWG detail with similar/background/tags/screenshots/stores                                                                                                                                   |
| GET    | `/games/:id/similar`                 | Similar games                                                                                                                                                                                 |
| GET    | `/search/history`                    | auth; latest 20 queries                                                                                                                                                                       |
| POST   | `/search/history`                    | auth; body `{ query }`; upsert-like dedupe, keeps 20                                                                                                                                          |
| DELETE | `/search/history`                    | auth; clears history                                                                                                                                                                          |
| GET    | `/search/saved`                      | auth; latest 50 saved searches                                                                                                                                                                |
| POST   | `/search/saved`                      | auth; `{ name, query }`                                                                                                                                                                       |
| DELETE | `/search/saved/:id`                  | auth; 404 when missing/not owned                                                                                                                                                              |
| GET    | `/journal?from=&to=&timeZone=`       | auth; sessions, milestones, day/month buckets, totals                                                                                                                                         |
| GET    | `/journal/calendar?month=&timeZone=` | auth; month grid data (`firstWeekday`, `daysInMonth`, per-day totals)                                                                                                                         |

### Library and gameplay sessions

| Method | Path                           | Notes                                                                                                                                    |
| ------ | ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/library`                     | auth; filters `status`, `search`, `externalId`; `sort=updated\|rating\|name\|status`; `page` (50/page); returns `totalMinutes` per entry |
| POST   | `/library`                     | auth; `{ externalId, status }`; duplicate → 409; creates `GAME_STARTED`/`GAME_COMPLETED` events                                          |
| PATCH  | `/library/bulk`                | auth; `{ ids: string[], status }`; atomic; 404 if none match                                                                             |
| PATCH  | `/library/:id`                 | auth; requires `version`; optimistic lock; rating/favorite/notes/platform/dates; emits activity                                          |
| DELETE | `/library/:id`                 | auth; 404 if not owned                                                                                                                   |
| GET    | `/library/:id/sessions`        | auth; last 100 sessions                                                                                                                  |
| POST   | `/library/:id/sessions`        | auth; playedAt (not future), durationMin 1–1440, notes, platform, progress, milestone                                                    |
| PATCH  | `/library/sessions/:sessionId` | auth; partial update; at least one field                                                                                                 |
| DELETE | `/library/sessions/:sessionId` | auth                                                                                                                                     |

### Reviews and comments

| Method | Path                    | Notes                                                                                                                                                                                                                                     |
| ------ | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/reviews`              | public/optional auth; `externalId` required; filters `minRating`, `maxRating`, `spoilers=include\|exclude\|only`, `friends=true` (auth), `sort=recent\|liked\|highest\|lowest`, `page`; returns average, count, distribution, `likedByMe` |
| PUT    | `/reviews`              | auth; upsert one review per user/game (`externalId`, `ratingHalf` 1–10, `body`, `spoiler`)                                                                                                                                                |
| DELETE | `/reviews/:id`          | owner only                                                                                                                                                                                                                                |
| PUT    | `/reviews/:id/like`     | idempotent helpful vote; notifies review author                                                                                                                                                                                           |
| DELETE | `/reviews/:id/like`     | removes vote                                                                                                                                                                                                                              |
| GET    | `/reviews/:id/comments` | visible users only                                                                                                                                                                                                                        |
| POST   | `/reviews/:id/comments` | auth; `{ body, parentId? }`; notifies author/parent; `@mentions`                                                                                                                                                                          |
| PATCH  | `/comments/:id`         | owner only                                                                                                                                                                                                                                |
| DELETE | `/comments/:id`         | owner only                                                                                                                                                                                                                                |

### Users, social, collections, feed

| Method | Path                                 | Notes                                                                                             |
| ------ | ------------------------------------ | ------------------------------------------------------------------------------------------------- |
| GET    | `/users?search=`                     | optional auth; min 2 chars; excludes blocked users and suspended accounts                         |
| PATCH  | `/users/me`                          | auth; displayName, bio, isPrivate, favoriteGenres (slug list, max 10), favoritePlatforms (max 10) |
| POST   | `/users/me/avatar`                   | auth; multipart `image`; returns `{ user, url, provider }`                                        |
| POST   | `/users/me/banner`                   | auth; multipart `image`                                                                           |
| GET    | `/users/:username`                   | optional auth; privacy-aware profile, follow status, `isMuted`, counts, `isMutual`                |
| GET    | `/users/:username/followers`         | optional auth; 403 for private profile without accepted follow                                    |
| GET    | `/users/:username/following`         | same                                                                                              |
| PUT    | `/users/:id/mute`                    | auth; idempotent; cannot mute self                                                                |
| DELETE | `/users/:id/mute`                    | auth                                                                                              |
| PUT    | `/users/:id/follow`                  | auth; PENDING for private target, ACCEPTED otherwise; serializable; notifies                      |
| DELETE | `/users/:id/follow`                  | auth                                                                                              |
| PUT    | `/users/:id/block`                   | auth; blocks and removes follows both ways                                                        |
| DELETE | `/users/:id/block`                   | auth                                                                                              |
| GET    | `/users/:username/collections`       | optional auth; public or own collections                                                          |
| GET    | `/collections`                       | auth; own collections                                                                             |
| POST   | `/collections`                       | auth; name, description, visibility                                                               |
| GET    | `/collections/:id`                   | optional auth; private/blocked → 404                                                              |
| PATCH  | `/collections/:id`                   | owner                                                                                             |
| DELETE | `/collections/:id`                   | owner                                                                                             |
| PUT    | `/collections/:id/games`             | owner; `{ externalId }` idempotent                                                                |
| DELETE | `/collections/:id/games/:externalId` | owner                                                                                             |
| GET    | `/social/requests`                   | auth; pending incoming follow requests                                                            |
| POST   | `/social/requests/:id/accept`        | auth; `:id` is follower user id; notifies                                                         |
| POST   | `/social/requests/:id/reject`        | auth                                                                                              |
| GET    | `/social/blocks`                     | auth                                                                                              |
| GET    | `/social/mutes`                      | auth                                                                                              |
| GET    | `/feed?cursor=`                      | auth; cursor pagination; hides muted, blocked, suspended, and non-visible entries                 |

### Notifications, recommendations, analytics

| Method | Path                                      | Notes                                                                                                              |
| ------ | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| GET    | `/notifications?cursor=`                  | auth; 20/page, unread count, hides blocked/suspended actors                                                        |
| POST   | `/notifications/read-all`                 | auth                                                                                                               |
| PATCH  | `/notifications/:id/read`                 | auth; 404 when not visible/mine                                                                                    |
| GET    | `/notifications/preferences`              | auth; follow, followRequest, reviewLike, comment, reply, mention, releaseAlert                                     |
| PATCH  | `/notifications/preferences`              | auth; at least one boolean; affects future notifications                                                           |
| GET    | `/recommendations`                        | auth; `items` with score/explanation/signals, `personalized`, `coldStart`, `evidenceGames`, `collaborativeSignals` |
| GET    | `/analytics/summary`                      | auth; counts, completion %, playtime, average rating, top genres/platforms/games, review activity                  |
| GET    | `/analytics/activity?from=&to=&timeZone=` | auth; daily/monthly minutes, sessions, longest streak, rating distribution                                         |
| GET    | `/analytics/export.json`                  | auth; profile, library with sessions, reviews (no secrets)                                                         |
| GET    | `/analytics/library.csv`                  | auth; formula-safe CSV with BOM                                                                                    |

### Moderation and administration

| Method | Path                       | Access          | Notes                                                   |
| ------ | -------------------------- | --------------- | ------------------------------------------------------- |
| POST   | `/reports`                 | auth            | report USER/REVIEW/COMMENT; duplicate open report → 409 |
| GET    | `/admin/overview`          | ADMIN           | counts of users, games, reviews                         |
| GET    | `/admin/jobs`              | ADMIN           | last 50 `JobRun` rows                                   |
| GET    | `/admin/reports?status=`   | MODERATOR/ADMIN | report queue                                            |
| PATCH  | `/admin/reports/:id`       | MODERATOR/ADMIN | RESOLVED/DISMISSED; audit log                           |
| GET    | `/admin/users?search=`     | ADMIN           | user directory                                          |
| POST   | `/admin/users/:id/suspend` | ADMIN           | revokes sessions, audit log                             |
| POST   | `/admin/users/:id/restore` | ADMIN           | audit log                                               |
| DELETE | `/admin/reviews/:id`       | MODERATOR/ADMIN | audit log                                               |
| DELETE | `/admin/comments/:id`      | MODERATOR/ADMIN | audit log                                               |
| GET    | `/admin/audit`             | ADMIN           | immutable audit log                                     |

## Examples

Login:

```bash
curl -i -X POST http://localhost:3001/api/v1/auth/login \
  -H 'Content-Type: application/json' -H 'X-GameLog-Request: 1' \
  -d '{"email":"player@example.test","password":"correct-horse-battery-staple"}'
```

Add a game, then log a session:

```bash
curl -X POST http://localhost:3001/api/v1/library \
  -H 'Authorization: Bearer <token>' -H 'X-GameLog-Request: 1' -H 'Content-Type: application/json' \
  -d '{"externalId":326243,"status":"PLAYING"}'

curl -X POST http://localhost:3001/api/v1/library/<entryId>/sessions \
  -H 'Authorization: Bearer <token>' -H 'X-GameLog-Request: 1' -H 'Content-Type: application/json' \
  -d '{"playedAt":"2026-12-30T10:00:00Z","durationMin":60,"progress":25,"milestone":"First boss"}'
```

See `docs/RECOMMENDATION_ENGINE.md`, `docs/AUTHENTICATION.md`, and `docs/DATABASE.md` for deeper behavior.
