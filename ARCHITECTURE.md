# Architecture

## Intended boundaries

```mermaid
flowchart LR
  Browser[React browser client] -->|HTTPS /api/v1| API[Express modular monolith]
  API --> DB[(PostgreSQL)]
  API --> RAWG[RAWG API]
  API -. optional cache and queues .-> Redis[(Redis)]
  Worker[Background worker] -. jobs .-> Redis
  Worker --> DB
  Worker --> Mail[Transactional email]
```

The diagram is a target, not a claim that every component exists. The web app owns presentation and server-state synchronization. The API owns validation, authentication, authorization, business rules and integrations. PostgreSQL is the source of truth. External providers are replaceable adapters and never receive browser-held secrets. Background work and Redis are introduced only with explicit operational behavior and tests.

The planned workspace uses `apps/web`, `apps/api`, and shared packages where sharing has a clear benefit. Routes/controllers translate HTTP; services enforce business rules; repositories isolate persistence. Validation occurs at the server boundary even when shared with the client. Versioned `/api/v1` routes have consistent error envelopes. Database constraints back up application checks.

## Security and deployment intent

Use Argon2id for passwords, short-lived access credentials and revocable, rotating refresh sessions in HttpOnly cookies. Cookie-authenticated mutations require CSRF protection and carefully restricted origins. Role and resource ownership checks are server-side. Authentication, email, OAuth and uploads are not considered production-ready until their full lifecycle and security tests exist. Avoid cross-site cookie dependence by deploying the API behind a same-site proxy or a shared domain.

## Data and scaling intent

Library entries and likes need database uniqueness. User-owned playtime should be derived from session records so edits and deletes cannot silently drift from totals. Social feed generation on read is simpler at early scale; fan-out on write may be appropriate only after measured demand. Redis is an optional acceleration layer, not the authoritative store. A queue worker needs idempotent jobs and must not silently lose work if Redis evicts keys.

See `DECISIONS.md` for recorded tradeoffs and `PROGRESS.md` for implementation status.
