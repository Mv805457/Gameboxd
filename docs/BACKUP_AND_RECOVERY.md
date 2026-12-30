# Backup and Recovery

Applies to PostgreSQL (the only source of truth for user data), optional Redis state (cache and BullMQ queue), and uploaded media (Cloudinary if configured; otherwise local disk).

## 1. What must be backed up

| Data                          | Where                                                        | Backup requirement                                                                               |
| ----------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| PostgreSQL database           | Local `gamelog-postgres` volume; Neon in production          | Logical dump (`pg_dump`) and/or provider PITR                                                    |
| Uploaded avatar/banner images | Cloudinary (recommended) or `.local/uploads` / Docker volume | Cloudinary assets are managed by the provider; local disk needs a file copy                      |
| Environment/secrets           | Render/Vercel/GitHub secret stores                           | Stored in password manager; template in `deploy/production.env.example`                          |
| Redis                         | Cache + BullMQ queue                                         | Not a backup priority; cache can be rebuilt; queued jobs are best-effort and tracked in `JobRun` |

## 2. Local backup and restore (Docker PostgreSQL)

Backup (custom format, compressed):

```bash
docker exec gamelog-dev-postgres-1 pg_dump -U gamelog -Fc gamelog > gamelog-backup-$(date +%Y%m%d-%H%M%S).dump
```

Restore into a NEW empty database (never overwrite live data without review):

```bash
docker exec -i gamelog-dev-postgres-1 createdb -U gamelog gamelog_restore
docker exec -i gamelog-dev-postgres-1 pg_restore -U gamelog -d gamelog_restore --no-owner < gamelog-backup-YYYYMMDD-HHMMSS.dump
```

Verify row counts and migrations before switching any connection string:

```sql
SELECT count(*) FROM "User";
SELECT migration_name FROM "_prisma_migrations" ORDER BY finished_at;
```

Plain SQL alternative: `pg_dump -U gamelog gamelog > backup.sql` and `psql -U gamelog -d gamelog_restore -f backup.sql`.

## 3. Neon production backup and restore

- Neon provides point-in-time restore and branching on its plans; verify the retention window and restore procedure for the selected plan before relying on it (check the current Neon documentation at deployment time).
- Recommended: before each migration, create a Neon branch or snapshot so restore is instant and isolated.
- Restore procedure: create a branch/restore from the chosen timestamp, verify `/api/v1/ready` and sample queries against a staged API, then update `DATABASE_URL`/`DIRECT_URL` or promote as Neon documents.
- `prisma migrate deploy` must be run with the direct connection after restore if migrations are missing.
- Never run `prisma migrate reset` on production.

## 4. Media backup

- With Cloudinary: assets live in the configured folder (`CLOUDINARY_FOLDER`, default `gamelog`); database stores URLs. No local backup needed; check provider retention.
- Without Cloudinary: local uploads are under `UPLOAD_DIR` (Compose mounts `/app/apps/api/.local/uploads`). On Render free web services the filesystem is ephemeral and local uploads are lost on redeploy/restart. Back up with:
  ```bash
  tar -czf gamelog-uploads-$(date +%Y%m%d).tar.gz apps/api/.local/uploads
  ```
  and restore by extracting to the same path before starting the API.

## 5. Restore drill checklist

1. Back up the current database first.
2. Restore into a separate database name.
3. Run `prisma migrate deploy` and confirm `_prisma_migrations` matches expected migrations.
4. Start API against the restored DB (copy env, do not point production traffic yet).
5. Check `/api/v1/ready`, login with a known account, library totals, review counts, and notification inbox.
6. Record the drill result (date, backup file, duration, issues). A backup is only proven when a restore was tested.

## 6. Deployment rollback

- **Render:** redeploy the previous healthy deployment from the dashboard; forward-fix schema changes.
- **Vercel:** promote the previous production deployment.
- **Worker:** redeploy previous version; inspect `JobRun` rows for failed jobs before retrying.
- **Database:** Neon branch/PITR restore as above; coordinate with stopping writes (scale API/worker down or maintenance mode).

## 7. Retention guidance

- Keep daily backups for at least 7–30 days and one weekly backup longer; store encrypted copies outside the host.
- Do not commit dumps to git. Keep them outside the repository or in ignored paths.
- Account deletion cascades user rows in the live database; backups retain deleted rows until backup retention expires. Document this in any privacy policy.
