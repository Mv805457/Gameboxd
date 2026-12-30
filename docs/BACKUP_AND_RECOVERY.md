# Backup & Recovery

## Local Docker PostgreSQL

GameLog persists PostgreSQL data in the named Docker volume `gamelog-postgres`. Stopping containers (`docker compose stop` or `docker compose down`) preserves data; passing `-v` deletes it permanently.

### Create a Logical Backup

```bash
docker compose exec -T postgres pg_dump -U gamelog -d gamelog --format=custom > gamelog-backup.dump
```

### Restore Into a Clean Database

```bash
docker compose exec -T postgres createdb -U gamelog gamelog_restore
docker compose exec -T postgres pg_restore -U gamelog -d gamelog_restore --clean --if-exists < gamelog-backup.dump
```

Always test restoring into a separate database before trusting a backup.

## Production Database (Neon / Managed PostgreSQL)

- Enable point-in-time restore / automated branches before major schema changes.
- Take a snapshot or manual branch before running `prisma migrate deploy`.
- Keep `DIRECT_URL` pointed at the non-pooled connection for migrations and `DATABASE_URL` pointed at the pooled connection for runtime traffic.

## Migration Safety & Rollback

1. Prefer additive, backward-compatible migrations (add nullable columns first, backfill, then tighten constraints in a later deploy).
2. Never run `prisma migrate reset` against a production or shared database.
3. If an application deploy fails after an additive migration, roll back the application container/deployment first while leaving the database schema intact.
4. For destructive rollbacks, restore from the pre-deploy backup into a new database and swap connection strings only after verifying data integrity.
