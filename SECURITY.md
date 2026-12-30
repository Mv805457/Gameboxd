# Security (overview)

The full security documentation is [`docs/SECURITY.md`](docs/SECURITY.md). It lists implemented controls (Argon2id, hashed single-use tokens, session-backed JWTs, rotating refresh cookies with replay revocation, signed OAuth state + nonce, CSRF Origin/header checks, Helmet, CORS allowlist, Zod validation, RBAC/ownership, privacy/block/mute filtering, upload validation, Pino redaction, formula-safe CSV, production config guards) and the remaining gaps.

Report vulnerabilities privately to the repository owner; do not open a public issue with exploit details. Never commit real `.env` files, provider keys, or production credentials. Use `deploy/production.env.example` as a placeholder template only.
