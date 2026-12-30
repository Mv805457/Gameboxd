# Contributing

Open an issue before a large change. Use a focused branch, keep credentials out of Git, and explain behavior and tests in the pull request. Run the checks in `docs/TESTING.md`, plus `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, and `pnpm build`. Migrations must preserve existing data and be reviewed as SQL. Never point test or reset commands at production data.
