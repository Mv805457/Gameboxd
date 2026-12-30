# Authentication and Account Security

Files: `apps/api/src/auth/routes.ts`, `apps/api/src/auth/service.ts`, `apps/api/src/auth/oauth.ts`, `apps/api/src/auth/cookies.ts`, `apps/api/src/security.ts`, `apps/web/src/auth.tsx`, `apps/web/src/pages/AuthPage.tsx`, `apps/web/src/pages/Settings.tsx`.

## 1. Password accounts

- Passwords are hashed with Argon2id (`security.ts`). Minimum 12 characters, maximum 128.
- Registration creates the user plus a single-use `VERIFY_EMAIL` `ActionToken` (digest stored, 24h expiry) and sends the raw token by email.
- Verification runs in a transaction: digest lookup, purpose check, conditional `updateMany` for single use and expiry, then sets `emailVerifiedAt` and consumes other verify tokens.
- Login checks Argon2id hash (using a cached dummy hash for unknown emails to reduce timing differences), verified email, and not suspended. It creates a `Session` plus a refresh token digest.
- The access token is a 15-minute HS256 JWT (`sub` user id, `sid` session id, `iss` gamelog, `aud` gamelog-web) held only in React memory. The refresh token is a 32-byte random opaque value in the HttpOnly `gamelog_refresh` cookie (path `/api/v1/auth`, `SameSite=Lax`, `Secure` in production).

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as API
  participant DB as PostgreSQL
  B->>A: POST /auth/login {email,password}
  A->>DB: find user by email
  A->>A: Argon2id verify (dummy hash if missing)
  A->>DB: create Session + RefreshToken(digest)
  A-->>B: 200 {user, accessToken} + Set-Cookie gamelog_refresh (HttpOnly)
  B->>A: GET /library (Authorization: Bearer accessToken)
  A->>A: verify JWT signature/issuer/audience/expiry
  A->>DB: find Session by sid include user
  A-->>B: 200
```

## 2. Session checks and revocation

Every protected request verifies the JWT and then loads the session + user (`authenticateAccessToken`). The request fails with `401 UNAUTHENTICATED` when the session is missing, revoked, expired, belongs to another user, the user is suspended, or the email is unverified. This gives immediate revocation despite stateless access tokens.

- `POST /auth/logout` revokes the session for the presented refresh cookie.
- `POST /auth/logout-all` revokes all sessions for the user and emits `user-sessions-revoked`.
- `DELETE /auth/sessions/:id` revokes one active session, emits `session-revoked`, and clears the cookie when it is the current session.
- `POST /auth/change-password` verifies the current password (unless the account has no password), updates the hash, keeps the current session, and revokes all other sessions inside a transaction.

## 3. Refresh rotation and replay detection

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as API
  participant DB as PostgreSQL
  B->>A: POST /auth/refresh (Cookie: gamelog_refresh)
  A->>DB: transaction: find token by SHA-256 digest
  alt token missing/invalid/expired/session revoked
    A-->>B: 401 UNAUTHENTICATED
  else token already consumed
    A->>DB: revoke session
    A-->>B: 401 (emit session-revoked)
  else valid unused
    A->>DB: conditional update consumedAt = now()
    A->>DB: insert new digest (same session)
    A-->>B: 200 {user, accessToken} + rotated Set-Cookie
  end
```

- Stored: only SHA-256 digests of refresh and action tokens.
- Reuse of a consumed digest, or losing the conditional consume race, revokes the whole session and disconnects sockets in that session.
- Tradeoff: two browser tabs refreshing at the same moment can trigger reuse detection and sign the user out. Cross-tab coordination with the Web Locks API or BroadcastChannel is a known follow-up, not implemented.

## 4. Password reset and action tokens

- `POST /auth/forgot-password` and `/auth/resend-verification` always return a generic success message, never revealing whether an account exists.
- Reset tokens expire in 1 hour; verification tokens in 24 hours.
- Reset is transactional and single-use: it updates the password hash, revokes all active sessions, consumes outstanding reset tokens, then emits `user-sessions-revoked`.
- Suspended and already-verified users are skipped for the relevant action.

## 5. OAuth (Google and GitHub)

Implemented with an injectable `OAuthClient` (`auth/oauth.ts`). The real client performs server-side HTTPS exchanges with 8-second timeouts. Tests use a fake client and a local mock HTTP server (`apps/api/src/oauth-client.test.ts`); live credentials are not configured in this workspace.

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as API
  participant P as Google/GitHub
  B->>A: GET /auth/oauth/google/start
  A->>A: sign state JWT (provider, mode=login, nonce, 10m)
  A-->>B: Set-Cookie gamelog_oauth_state=nonce; 302 provider authorize URL
  B->>P: user consents
  P-->>B: redirect with code + state
  B->>A: GET /auth/oauth/google/callback?code&state (state cookie)
  A->>A: verify state JWT, compare cookie nonce, check provider
  A->>P: exchange code for token, fetch profile
  alt login: account exists
    A->>A: reject if suspended; ensure email verified
  else login: new identity
    A->>A: require verified email; refuse auto-link if email exists
    A->>A: create user + OAuthAccount with available username
  else link mode (signed in)
    A->>A: reject if identity linked elsewhere or provider already linked; otherwise attach
  else reauth mode (signed in)
    A->>A: require matching provider account; set short-lived reauth action token cookie
  end
  A-->>B: Set-Cookie gamelog_refresh; 302 /login?oauth=success or /settings?...
```

Security decisions:

- State is a signed JWT with a random nonce also stored in an HttpOnly cookie; both must match.
- An OAuth identity whose verified email matches an existing account is **not** auto-linked; the user must sign in and link from Settings (`ACCOUNT_EXISTS_LINK_REQUIRED`).
- Only verified provider emails can create an account. GitHub falls back to `/user/emails` when the primary email is private.
- New accounts get a unique username derived from the provider login/email with numeric suffixes if taken.
- Suspended accounts cannot sign in with OAuth (`ACCOUNT_SUSPENDED`).
- Errors redirect to `/login?oauth=error&code=...` or `/settings?oauth=error&code=...`; no provider tokens reach the browser.

## 6. Passwordless account deletion (reauth)

An OAuth-only user has `passwordHash = null`. Deleting the account (`DELETE /auth/me`) requires either a password (if present) or a `REAUTH_DELETE` action token:

1. While signed in, `POST /auth/oauth/:provider/start` with `{ mode: 'reauth' }` returns a provider URL.
2. Callback verifies the provider identity belongs to the signed-in user, creates a 10-minute single-use `REAUTH_DELETE` token, sets the HttpOnly `gamelog_reauth` cookie, and redirects to `/settings?reauth=complete`.
3. `DELETE /auth/me` consumes the token (or body `reauthToken`) and deletes the user, cascading owned rows.

## 7. CSRF, cookies, and browser storage

- `SameSite=Lax` HttpOnly refresh cookie; access token is memory-only (no `localStorage`).
- Strict `Origin` check against `WEB_ORIGIN`; mutating requests need `X-GameLog-Request: 1`.
- Login, register, reset, and refresh are rate-limited.
- In production `WEB_ORIGIN` must be HTTPS (`config.ts` throws otherwise).

## 8. Authorization

- Roles: `USER`, `MODERATOR`, `ADMIN`. `requireRole` is applied on admin routes; moderation actions also write `AuditLog` rows in the same transaction.
- Ownership is enforced in queries (`where: { userId: req.auth.userId }`) so another user's library entry, review, comment, collection, saved search, or session returns 404/403.
- Blocks, mute, privacy, and suspension are applied in feed, profile, search, notification, review, and collection queries (`privacy.ts`, `social/*`).

## 9. Known gaps

- Live Google/GitHub flow not verified with real credentials (blocked by credentials).
- No cross-tab refresh coordination.
- No 2FA or email-change flow.
- Rate limits are in-process; multi-instance deployments need a Redis store.
- Account deletion relies on database cascades; backups retain deleted rows until their retention expires.
