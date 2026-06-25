# Database Backup and Restore Runbook

This runbook defines a minimum production backup policy for Med-Connect PostgreSQL.

## Backup Policy

- Frequency: Daily full backup at 02:00 UTC
- Retention:
  - Daily backups: 14 days
  - Weekly backups: 8 weeks
  - Monthly backups: 6 months
- Storage: Encrypted object storage bucket (separate account from primary DB)
- Validation: Restore test at least once per week

## Environment Variables

Set these values in the backup execution environment:

- DATABASE_URL
- BACKUP_DIR
- BACKUP_ENCRYPTION_PASSWORD

## Manual Backup Command

Use pg_dump in custom format:

```bash
pg_dump "$DATABASE_URL" -Fc -f "$BACKUP_DIR/med_connect_$(date +%F_%H%M).dump"
```

Optional compression:

```bash
gzip -9 "$BACKUP_DIR/med_connect_$(date +%F_%H%M).dump"
```

## Restore Procedure (Dry Run)

1. Create an empty restore database.
2. Restore backup.
3. Run health verification queries.

```bash
createdb med_connect_restore
pg_restore -d med_connect_restore "$BACKUP_FILE"
psql "$RESTORE_DATABASE_URL" -c "SELECT COUNT(*) FROM users;"
psql "$RESTORE_DATABASE_URL" -c "SELECT COUNT(*) FROM payments;"
psql "$RESTORE_DATABASE_URL" -c "SELECT COUNT(*) FROM audit_logs;"
```

## Weekly Restore Verification Checklist

- Restore completed without errors
- Core tables exist: users, payments, reservations, audit_logs, system_config
- Application can connect to restored DB
- Spot-check latest records by created_at

## Incident Recovery Targets

- RPO: 24 hours
- RTO: 2 hours

## Ownership

- Primary owner: DevOps engineer
- Secondary owner: Backend engineer
