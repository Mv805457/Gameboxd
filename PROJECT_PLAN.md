# GameLog project plan

GameLog is intended to become a social gaming journal, not a mock dashboard. This plan tracks the requested outcome against evidence, rather than treating scaffolding as completion. The initial repository contained only Git metadata and an initial commit; there was no application or database to migrate.

## Delivery approach

Build a modular monolith in a pnpm workspace. Deliver working, tested vertical slices: persistence and authentication first, followed by discovery, library and journal, reviews/social, notifications, recommendations, analytics, moderation, and deployment. Keep provider credentials on the server. Verify each slice with the narrowest meaningful tests and record actual results in `PROGRESS.md`.

## Milestones

| Phase | Scope                                  | Exit evidence                                                                          |
| ----- | -------------------------------------- | -------------------------------------------------------------------------------------- |
| 0     | Audit and planning                     | Repository and environment inspected; decisions documented                             |
| 1     | Workspace                              | Locked dependencies, strict TypeScript, lint, test and build commands                  |
| 2     | Data                                   | PostgreSQL schema, constraints, migration and isolated test setup                      |
| 3     | Identity                               | Registration, verification, login, rotating sessions, recovery and authorization tests |
| 4     | UI foundation                          | Responsive accessible navigation, forms, themes and states                             |
| 5–7   | Discovery, library, journal            | Provider-backed discovery and durable personal tracking                                |
| 8–10  | Reviews, social, notifications         | Ownership/privacy enforcement and persisted notifications                              |
| 11–13 | Recommendations, analytics, moderation | Explainable ranking, real aggregations and protected administration                    |
| 14–16 | Reliability and tests                  | Cache/worker failure handling, security review, unit/integration/E2E coverage          |
| 17–20 | Operations                             | Containers, CI, deployment instructions and reproducible local benchmarks              |
| 21–24 | Polish and handoff                     | Optional features, verified screenshots, learning materials and final acceptance       |

## Guardrails

- Preserve data, use migrations, and never reset a production database.
- Do not claim an integration, test, benchmark, deployment, or feature is complete without evidence.
- Public deployment, provider accounts and credentials require the owner's participation. Do not enable paid services.
- Provider terms and quotas can change. Recheck them when provisioning; in particular, the RAWG API pricing page and terms currently describe commercial use differently. Treat the free API as non-commercial and verify the applicable agreement before any commercial use.
- Do not add speculative infrastructure until a feature needs it. A missing feature remains explicitly unchecked in `TASKS.md`.

## Sources consulted on 2026-12-30

- [Node release schedule](https://nodejs.org/en/about/previous-releases): Node 22 is supported and available locally.
- [Prisma PostgreSQL connector, v6](https://www.prisma.io/docs/orm/v6/overview/databases/postgresql) and [system requirements](https://www.prisma.io/docs/orm/v7/reference/system-requirements): use a pinned, compatible Prisma release.
- [RAWG API](https://rawg.io/apidocs) and [terms](https://rawg.io/tos_api): key, quotas, attribution, and plan restrictions require review.
- [Render free services](https://render.com/docs/free): free instances sleep and have ephemeral local files; Render says not to use them for production applications.
- [Neon plans](https://neon.com/docs/introduction/plans): free plan has quotas and scales to zero.
- [BullMQ production guidance](https://docs.bullmq.io/guide/going-to-production): durable queues require persistence and a no-eviction policy; confirm the chosen provider before adopting it.
- [Vercel terms](https://vercel.com/legal/terms): Hobby is restricted to personal/non-commercial use.
