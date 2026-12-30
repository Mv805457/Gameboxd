# GameLog master guide — living draft

This guide currently covers implemented foundations. The full beginner-to-advanced guide requested in the project plan is not complete; future sections must refer to real code and tests rather than hypothetical features.

## A request's journey

The browser renders React components in `apps/web/src`. A component calls the `useAuth` context's `call` function, which uses `fetch`, attaches an in-memory bearer token when needed and sends cookies to the same-site `/api/v1` proxy. Express middleware in `apps/api/src/app.ts` assigns a request ID, checks origin and mutation headers, parses JSON, then invokes a route. The route validates input with Zod and uses Prisma to query PostgreSQL. Errors are translated by `apps/api/src/errors.ts` into a stable JSON envelope.

React state controls the visible interface; TanStack Query caches server responses and invalidates them after writes. A library status change optimistically updates the cached page, then restores the previous value if the request fails. The server also requires a version number, so a stale client cannot silently overwrite a newer database change. See `apps/web/src/pages/Library.tsx` and `apps/api/src/library/routes.ts`.

## Sessions and refresh rotation

An access token is a short-lived signed credential. A refresh token is a high-entropy opaque value in an HttpOnly cookie; the database stores only its digest. Refresh consumes the old digest and creates a new one in a transaction. Reusing a consumed token revokes the session. The server checks the session on every protected request, so a revoked session cannot continue using an otherwise unexpired access token. See `apps/api/src/auth/service.ts`, `security.ts` and `docs/AUTHENTICATION.md`.

Interview explanation: “I used a database-backed session plus short-lived access tokens. Rotation limits the useful lifetime of a leaked refresh token, and replay detection revokes the session. The tradeoff is an extra session lookup and a need to coordinate refreshes across browser tabs.”

## Data and consistency

The unique `(userId, gameId)` constraint prevents duplicate library entries, even when two requests race. A single play session is the authoritative record for its duration; totals are summed from sessions instead of maintained as a counter. Review likes use a composite key and idempotent inserts. See `docs/DATABASE.md` and the PostgreSQL integration tests in `apps/api/src/app.integration.test.ts`.

## Real-time delivery

Notifications are written to PostgreSQL in the same transaction as the action that caused them. After commit, a process-local event asks Socket.IO to send a generic change hint to the recipient's authenticated connections. The browser fetches the actual inbox on a hint or reconnection, so an offline client can recover missed events. This implementation is for one API process; multiple instances need a shared adapter or outbox. It is not yet a complete notification system.

## Redis cache-aside and stampede control

External catalogue requests in `apps/api/src/games/routes.ts` are wrapped with `apps/api/src/cache.ts`. Keys follow `gamelog:v1:<namespace>:<sorted-params>` (or a SHA-256 digest when long). On concurrent misses for the exact same key, `wrap()` checks the in-flight promise `Map` **before** calling `await get()`, so simultaneous requests collapse into a single Redis read / upstream fetch instead of triggering a microtask race. If Redis is omitted or unreachable, reads fall through cleanly to the loader and `/api/v1/ready` reports `redis: "unavailable"` without taking PostgreSQL-healthy API instances out of rotation.

## Collections, moderation, and auditability

Custom collections (`apps/api/src/collections/routes.ts`) reuse Prisma's `Collection` and `CollectionGame` models with `PRIVATE`, `FOLLOWERS`, and `PUBLIC` visibility enforced alongside profile privacy and mutual blocks. Missing, private, and blocked collections all return `404` to avoid leaking resource existence. Moderation routes (`apps/api/src/moderation/routes.ts`) and the protected UI (`apps/web/src/pages/Admin.tsx`) separate `MODERATOR` and `ADMIN` permissions server-side and write immutable `AuditLog` entries inside the same transaction as report decisions, suspensions, restorations, and content removals.

## What remains to learn and implement

Remaining unimplemented areas include OAuth providers, image uploads, multi-instance Socket.IO Redis adapter, cross-tab Web Locks refresh coordination, BullMQ worker queues, real-user recommendation evaluation, k6 load benchmarks, remote CI verification, and live cloud deployment. See `GAMELOG_INTERVIEW_PREP.md` and `RESUME_BULLETS.md` for interview walkthroughs grounded strictly in the implemented code.
