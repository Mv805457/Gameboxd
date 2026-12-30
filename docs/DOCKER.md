# Docker

`docker compose up --build` starts web, API, PostgreSQL, Redis, and Mailpit. The API waits for PostgreSQL and Redis health and applies committed migrations before starting. The web container serves the built SPA and proxies `/api` and WebSocket traffic to the API. Both application images use multi-stage builds and run as non-root users. The database uses a named persistent volume (`gamelog-postgres`).

This Compose file is a **development configuration**, not a production deployment. It uses local-only credentials, exposes ports only on loopback, and does not configure TLS. Redis is used by the API for optional cache-aside RAWG catalogue caching (`REDIS_URL=redis://redis:6379`) and degrades gracefully when unavailable. Set `RAWG_API_KEY` in a root `.env` file before starting if live discovery is needed. Mailpit at port 8025 captures local test messages; do not use it to deliver real mail.

Stop the stack with `docker compose stop`. Do not use `down -v`, prune volumes, or run a database reset unless the data is intentionally disposable and backed up. On Windows with Docker installed only inside WSL, prefix commands with `wsl -d Ubuntu-24.04 --`.
