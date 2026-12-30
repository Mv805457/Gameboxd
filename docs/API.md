# API Reference

The GameLog REST API is versioned at `/api/v1`. Start the app and open `/api/v1/docs/` for interactive Swagger UI or `/api/v1/openapi.json` for the machine-readable OpenAPI 3.0.3 specification.

In Swagger UI, click **Authorize**, enter `1` for `X-GameLog-Request` (required on all `POST`, `PUT`, `PATCH`, and `DELETE` calls), and paste a bearer access token for protected endpoints. Refresh tokens are stored in HttpOnly cookies scoped to `/api/v1/auth`.

## Response Envelopes

Success:

```json
{ "data": { ... } }
```

Error:

```json
{ "error": { "code": "ERROR_CODE", "message": "Human-readable explanation", "requestId": "uuid" } }
```

Deletions typically return `204 No Content`.

## Implemented Endpoint Groups

| Group               | Base Path                                      | Notes                                                                                                                                                 |
| ------------------- | ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Health              | `/health`, `/ready`                            | Liveness and DB (+ optional Redis) readiness                                                                                                          |
| Authentication      | `/auth`                                        | Register, verify, resend, login, refresh, logout, logout-all, forgot/reset, change-password, sessions list/revoke, delete account (`DELETE /auth/me`) |
| Games               | `/games`                                       | RAWG proxy with timeout, retry, in-flight dedupe, and optional Redis cache-aside                                                                      |
| Library & Journal   | `/library`                                     | 7 statuses, optimistic `version` concurrency, play session CRUD, totals derived from sessions                                                         |
| Collections         | `/collections`, `/users/:username/collections` | Custom lists with `PRIVATE` / `FOLLOWERS` / `PUBLIC` visibility and shareable URLs                                                                    |
| Reviews & Comments  | `/reviews`, `/comments`                        | Half-star ratings (1–10), sorting (`recent`, `liked`, `highest`, `lowest`), spoilers, likes, threaded replies                                         |
| Social & Feed       | `/users`, `/social`, `/feed`                   | Profile privacy, search, follow requests, mutual status, followers/following lists, blocking, cursor-paginated feed                                   |
| Notifications       | `/notifications`                               | Persisted inbox, unread count, cursor pagination, mark read / read-all + Socket.IO hints                                                              |
| Recommendations     | `/recommendations`                             | Content-based genre cosine similarity with diversity penalty and evidence-backed explanations                                                         |
| Analytics & Exports | `/analytics`                                   | Summary counts, timezone-aware activity ranges, rating distribution, JSON & CSV exports                                                               |
| Moderation & Admin  | `/reports`, `/admin`                           | User reports, RBAC-protected queue, suspension/restoration, content removal, audit log                                                                |

## Notes

- A `409 STALE_OR_MISSING` on `PATCH /library/:id` indicates the entry version changed concurrently; reload and retry with the latest `version`.
- RAWG credentials stay strictly server-side; missing or unavailable RAWG returns `503` without inventing games.
