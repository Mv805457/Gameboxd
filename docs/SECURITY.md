# Security

This document describes defensive controls implemented in the repository and the remaining gaps. It is not a certification. Report vulnerabilities privately to the repository owner; do not open a public issue with exploit details.

## Authentication and sessions

- Argon2id password hashing (`apps/api/src/security.ts`), minimum 12-character passwords.
- 15-minute HS256 access JWT held in memory by the React client (`apps/web/src/auth.tsx`), never `localStorage`.
- Opaque 32-byte refresh tokens in an HttpOnly, `SameSite=Lax`, `Secure`-in-production cookie; database stores only SHA-256 digests.
- Rotating refresh tokens with replay detection: reusing a consumed digest revokes the session and disconnects its sockets (`auth/service.ts`, `realtime/socket.ts`).
- Session row checked on every protected request, so logout, logout-all, password reset/change, admin suspension, and deletion take effect immediately.
- Password reset and email verification tokens are single-use, expiring, hashed, and consumed transactionally. Responses do not reveal account existence.
- OAuth (Google/GitHub): signed JWT state with random nonce cookie, HTTPS server-side exchanges with 8 s timeouts, verified-email requirement, no auto-linking by matching email, suspended-account block, and reauth token requirement before deleting a passwordless account.
- Rate limits on `/api/v1` (600/15 min per IP, 10,000 in test) and `/api/v1/auth` (60/15 min, 1,000 in test). In-process only.

## Request security

- `helmet()` security headers globally; tighter CSP on Swagger UI only (`/api/v1/docs`).
- Strict `Origin` check against `WEB_ORIGIN` — a mismatching Origin gets `403 ORIGIN_FORBIDDEN`.
- CORS limited to `WEB_ORIGIN` with credentials; allowed headers `Content-Type`, `Authorization`, `X-GameLog-Request`.
- CSRF defense in depth: `SameSite=Lax` cookie, Origin check, and required `X-GameLog-Request: 1` header on all non-GET/HEAD/OPTIONS API requests.
- JSON body limit 32 KB (`express.json({ limit: '32kb' })`).
- Zod validation on params, query, and body for every route; Prisma parameterized queries and tagged template `$queryRaw` for the analytics timezone query.
- Pino redacts `authorization`, `cookie`, and `set-cookie` headers. Production config rejects non-HTTPS `WEB_ORIGIN` and the placeholder token secret.
- Error responses use a stable envelope without stack traces; unexpected errors are logged with request ID.

## Authorization and privacy

- Roles `USER`, `MODERATOR`, `ADMIN`; `requireRole` on admin routes; moderation writes `AuditLog` inside the same transaction.
- Ownership enforced in queries for library entries, sessions, reviews, comments, collections, saved searches, and sessions (404/403 on others' resources).
- Blocks, mute, profile privacy (`isPrivate`), and suspension are applied in feed, profile, followers/following, user search, notifications, reviews, comments, collections, and recommendations:
  - Private profile details hidden until an accepted follow.
  - Blocked users' profiles/followers/following return 404; mutual follows removed on block.
  - Notifications from blocked or suspended actors excluded from list, unread count, read-all, and mark-read.
  - Feed excludes muted users and non-visible entries; cursor is validated against the same filter.
  - Review/comment visibility and mentions respect blocks and suspension.
- `PATCH /notifications/:id/read` uses the visible-notification filter (fixed earlier after audit) so hidden notifications cannot be marked read.

## Uploads and external content

- Avatar/banner upload accepts JPEG/PNG/WebP/GIF only, max 5 MB, one file (`social/routes.ts`).
- Local storage path is fixed under `UPLOAD_DIR` with `basename()` folder and UUID filename; MIME is sniffed from magic bytes (`storage.ts`).
- Cloudinary path uses `upload_stream` with allowed formats and dimension limit.
- Uploaded files are served with static middleware (`dotfiles: deny`, no directory index, `fallthrough`, 7-day cache).
- External website links in the UI are restricted to `http:`/`https:` before rendering.

## Data export and output encoding

- React escapes rendered text; no `dangerouslySetInnerHTML`.
- CSV export prefixes cells beginning with `=`, `+`, `-`, `@`, tab, or carriage return with `'` and quotes cells (formula injection defense, tested in `edge.integration.test.ts`).
- JSON export omits `passwordHash` and other secrets (tested).
- Account deletion cascades owned rows; OAuth-only accounts require a fresh reauth token.

## Secrets and dependencies

- `.gitignore` excludes `.env`, `.env.*` (except `.env.example`), coverage, local uploads, logs, test artifacts. Templates contain placeholders only.
- Never commit real credentials; `deploy/production.env.example` is a template.
- `pnpm audit --audit-level high` is part of local verification and CI. CI scans built Docker images with Trivy.
- `TEST_CATALOG=true` is rejected outside `NODE_ENV=test` so the synthetic catalogue cannot be exposed in production.

## Known gaps / hardening backlog

- Rate limiting is per-process; use a shared Redis store for multiple instances.
- Socket.IO uses a process-local event emitter; multi-instance deployments need the Redis adapter.
- No cross-tab refresh lock (Web Locks API); simultaneous tab refreshes can trigger replay revocation.
- No 2FA, email-change verification flow, or session anomaly alerts.
- No Sentry/error tracking integration yet (Pino logs only).
- No explicit CSP on the main web app HTML in Vite dev; if not behind a platform that adds headers, configure CSP at the proxy/CDN.
- Provider free tiers/terms (RAWG non-commercial, Vercel Hobby personal use) must be checked before public/commercial deployment.
- Live OAuth and Cloudinary paths are implemented and mock-tested but not verified with real credentials here.
