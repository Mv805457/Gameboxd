# Security status

Implemented controls include Argon2id password hashing; short-lived signed access tokens; hashed, rotating, revocable refresh tokens; expiring single-use verification/reset tokens; HttpOnly SameSite cookies; origin and custom-header checks for mutations; server-side ownership and role checks; Zod input validation; Prisma parameterized queries; security headers; local-only example ports; and redaction of authorization/cookie headers in request logs. Database uniqueness and check constraints protect key invariants. The dependency audit should be rerun regularly.

This is not a completed security assessment. Important work remains: a distributed authentication rate limiter, full privacy review, upload validation, OAuth, account deletion, audit logs for moderation, abuse controls, comprehensive CSRF/XSS and socket tests, production secrets management, data retention policies, threat modeling, and independent review. The process-local Socket.IO event bus does not coordinate multiple API instances. Do not expose the current development configuration publicly.

Report suspected vulnerabilities privately to the repository owner using a GitHub private vulnerability report if enabled. Do not publish credentials or exploit details in a public issue.
