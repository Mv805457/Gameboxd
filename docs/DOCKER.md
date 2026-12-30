# Docker and Local Development

## Services (`docker-compose.yml`)

| Service    | Image / build                                     | Ports                              | Health check                  | Notes                                                          |
| ---------- | ------------------------------------------------- | ---------------------------------- | ----------------------------- | -------------------------------------------------------------- |
| `web`      | `apps/web/Dockerfile` (multi-stage build → Nginx) | `127.0.0.1:5173:8080`              | `wget http://127.0.0.1:8080/` | Nginx proxies `/api` including WebSockets to `api`             |
| `api`      | `apps/api/Dockerfile` (multi-stage, non-root)     | internal 3001                      | Node fetch `/api/v1/ready`    | Runs Prisma migrations entrypoint before `node dist/server.js` |
| `worker`   | same API image, command `node dist/worker.js`     | internal 3002                      | Node fetch `/health`          | BullMQ queues, heartbeat, graceful shutdown                    |
| `postgres` | `postgres:17-alpine`                              | `127.0.0.1:55432:5432`             | `pg_isready`                  | Persistent named volume `gamelog-postgres`                     |
| `redis`    | `redis:7.4-alpine`                                | `127.0.0.1:56379:6379`             | `redis-cli ping`              | Cache-aside + queue + heartbeat                                |
| `mailpit`  | `axllent/mailpit:v1.27`                           | `127.0.0.1:1025`, `127.0.0.1:8025` | built-in                      | Local SMTP/UI for verification emails                          |

Development-only credentials live in `docker-compose.yml`; never reuse them in production.

## Commands

```bash
# From WSL Ubuntu or Linux
docker compose up --build -d
docker compose ps
curl http://localhost:5173/api/v1/ready
docker compose logs -f api worker

# Windows PowerShell with Docker in WSL
wsl -d Ubuntu-24.04 -- bash -lc 'cd /mnt/c/Users/madha/Downloads/Gamesboxd/Gamesboxd && docker compose up --build -d'
```

- Data persists in the named volume `gamelog-postgres`; `docker compose down` keeps it, `docker compose down -v` deletes it.
- Rebuild app images after source changes (`docker compose up --build -d`).
- The worker requires `REDIS_URL`; API cache is optional and degrades gracefully.
- Uploads without Cloudinary are stored under `/app/apps/api/.local/uploads` (ephemeral unless mounted).
- Last verified locally on 2026-12-30: all 6 services healthy after rebuild; `/api/v1/ready` reported database, redis, and worker connected; worker `/health` returned `schedules: true`.

See `docs/DEPLOYMENT_CHECKLIST.md` for production hosting and `docs/TROUBLESHOOTING.md` for common container issues.
