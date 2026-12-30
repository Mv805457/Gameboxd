# Engineering decisions

## 2026-12-30: Start from the existing checkout

The checkout contains only an initial Git commit and no application files. Build in place rather than replacing a working project. Never push without the owner's authorization.

## 2026-12-30: Modular monolith and pnpm

A modular monolith keeps transactions, authorization and local development manageable at portfolio scale. A pnpm workspace keeps web, API and any genuinely shared packages together. Microservices were rejected because their operational costs do not solve a current need.

## 2026-12-30: PostgreSQL as the source of truth

Relational constraints and transactions support unique library entries, likes, sessions and social relationships. Redis may later accelerate reads or support queues but must not be required to preserve authoritative user data.

## 2026-12-30: Pin a compatible toolchain

The installed Node 22.23.2 is an LTS release and meets current Vite requirements. Choose exact versions and commit a lockfile. Prisma 6 is a documented, mature PostgreSQL connector compatible with this runtime; using it avoids prematurely adopting a substantially changed ORM API. Revisit version support and dependency advisories before public deployment.

## 2026-12-30: Provider limitations are product constraints

RAWG's API page currently limits the free plan to non-commercial projects and lists some requested features, including similar games and store links, under Business. Its separate terms describe commercial eligibility differently; follow the more restrictive interpretation and confirm before commercial use. Include active RAWG attribution wherever its data appears. Cache only as allowed by the applicable provider agreement; do not assume long-term retention rights.

Free hosting is appropriate for a personal demo only, not a production reliability claim. Render explicitly warns against using its free instances for production, and sleeping services cannot provide reliable background processing. BullMQ requires compatible durable queue storage; do not presume a managed cache's eviction policy is safe.
