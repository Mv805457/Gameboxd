# Authentication and authorization

Passwords are hashed using Argon2id. Registration normalizes email and username, stores a digest of a random verification token and sends the original token through SMTP. A transaction consumes a token once and only before expiry. Password reset uses a separate expiring token, updates the password and revokes all sessions in one transaction. The app uses Mailpit locally; production SMTP credentials and TLS are not configured by default.

```mermaid
sequenceDiagram
  participant Browser
  participant API
  participant DB as PostgreSQL
  Browser->>API: email and password
  API->>DB: verify user and create session + refresh digest
  API-->>Browser: 15-minute access token + HttpOnly refresh cookie
  Browser->>API: refresh cookie + CSRF header
  API->>DB: atomically consume old digest, store new digest
  API-->>Browser: new access token + rotated cookie
```

The refresh cookie is HttpOnly, `SameSite=Lax`, scoped to `/api/v1/auth`, and `Secure` in production. Access tokens are held in browser memory and include a session ID; protected requests check the corresponding database session and current user status. If a consumed refresh token is reused, the session is revoked after the transaction commits. Socket connections use the same access-token checks, expire with the token, and are disconnected on session revocation. The browser deduplicates simultaneous refreshes within one tab. Multiple tabs can still race to rotate the same cookie and trigger reuse detection; this needs a cross-tab coordination strategy before production.

The API checks the request Origin against `WEB_ORIGIN` and requires `X-GameLog-Request: 1` on mutations. CORS allows only the configured origin. A same-site reverse proxy avoids reliance on third-party cookies. Rate limiting is currently process-local and is not adequate for a horizontally scaled or internet-facing deployment.

Authorization is enforced on the server: library and comment writes are scoped to the authenticated user, and the admin overview requires the `ADMIN` role. Profile visibility and blocks are checked for social and review reads. OAuth, account deletion, session listing, password change while signed in and a complete security audit are not implemented.
