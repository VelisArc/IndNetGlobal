# Database backups

The production database runs on the OCI micro VM. Nightly logical backups are
taken with `pg_dump -Fc`, sanity-checked, and kept for 14 days.

## What runs

| Piece | Path |
| --- | --- |
| Script | `/opt/indnetglobal/scripts/backup-db.sh` ([source](../scripts/backup-db.sh)) |
| Service | `indnet-backup.service` ([source](../scripts/systemd/indnet-backup.service)) |
| Timer | `indnet-backup.timer` ([source](../scripts/systemd/indnet-backup.timer)) |
| Output | `/var/backups/indnet/indnetglobal-<UTC stamp>.dump` (+ `.toc`, `.sha256`, `.dump.json` manifest) |

The timer fires daily at **19:00 UTC (00:30 IST)** with up to five minutes of
randomisation. `Persistent=true` means a missed run (VM down) executes on the
next boot. The service runs as `postgres`; the directory is `700 postgres` and
artifacts are `600`. Backup runs also repair permissions of previous artifacts.

A dump is only published when its table-of-contents lists at least 50 data tables
and its checksum verifies. Work happens in a private staging directory; the
checksum is published last as the completion marker. A lock prevents overlapping
backups. Failed snapshots never replace a completed snapshot. The deployment
command requires a fresh completed backup before replacing the runtime.

## Install on a fresh VM

```bash
sudo mkdir -p /opt/indnetglobal/scripts /var/backups/indnet
sudo cp scripts/backup-db.sh /opt/indnetglobal/scripts/
sudo chmod 755 /opt/indnetglobal/scripts/backup-db.sh
sudo chown postgres:postgres /var/backups/indnet
sudo chmod 700 /var/backups/indnet
sudo cp scripts/systemd/indnet-backup.* /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now indnet-backup.timer
sudo systemctl start indnet-backup.service   # verify once
sudo journalctl -u indnet-backup -n 5
```

## Verify a backup

```bash
sudo sh -c 'ls -lh /var/backups/indnet | tail'
sudo -u postgres pg_restore --list /var/backups/indnet/indnetglobal-<stamp>.dump | grep -c 'TABLE DATA'
sudo -u postgres sh -c 'cd /var/backups/indnet && sha256sum -c indnetglobal-<stamp>.dump.sha256'
```

## Restore drill (safe on the same host)

Verify the checksum, restore into a uniquely named new database, count tables,
check the presence of core tables across the application, then drop only the
database created by this invocation. Older snapshots predating these tables
may fail the current schema check:

```bash
sudo -u postgres bash /opt/indnetglobal/scripts/restore-drill.sh
```

## Limitations

By default backups live on the same VM as the database. They protect against
bad migrations and accidental deletes, not against losing the instance.
For optional replication, provision an encrypted, separately hosted filesystem
and mount it before enabling `DB_BACKUP_REPLICA_MOUNT` in
`/etc/indnetglobal/database-backup.env`. The backup service runs as postgres,
which must have write access to the mount. The script creates a private
`indnet-db` directory there, verifies the copied checksum and publishes the
completion marker last. An unavailable or same-filesystem mount fails the
configured backup job. Local snapshots remain available.

The replica directory uses the same format as the local backup directory.
For a drill, run `sudo -u postgres env BACKUP_DIR=/path/to/mount/indnet-db bash
/opt/indnetglobal/scripts/restore-drill.sh`. Manage replica retention and
mount availability with the storage operator. The script does not delete
replica snapshots. Deployment preflight invokes the backup script separately,
so configure its environment explicitly if replication is required there too.

Database snapshots do not include uploaded files. The separate
[file backup service](file-backups.md) covers document/chat and other shared
runtime files. PostgreSQL restores require a maintenance/recovery plan; application
rollback does not automatically restore a previous database state.

## Scheduled recovery audit

Production deployment installs and enables `indnet-recovery-audit.timer`
alongside the database and file backup timers. It runs daily at 22:00 UTC
with up to five minutes of random delay. The read-only audit checks the newest
completed local snapshots for age and integrity. It verifies the database
archive checksum, manifest and table-of-contents count, and uses the file
backup verifier to check the archive and individual file checksums. When
replica mounts are configured, it checks that they are mounted on separate
filesystems and contain the same latest snapshots. A missing, stale, corrupt
or mismatched snapshot makes the service fail.

The service reads `database-backup.env`, `file-backup.env` and
`/etc/indnetglobal/recovery-audit.env` from `/etc/indnetglobal`. Set
`RECOVERY_MAX_AGE_HOURS` to override the default of 36 hours. Set
`RECOVERY_REQUIRE_REPLICAS=true` to fail when either replica mount is
unconfigured. Configure `DB_NAME`, `BACKUP_DIR`, `FILE_BACKUP_DIR` and the
replica mount variables in the corresponding backup environment files so
the audit and backup jobs use the same locations. Keep these files restricted
to administrators.

```bash
sudo systemctl start indnet-recovery-audit.service
sudo systemctl status indnet-recovery-audit.service
sudo journalctl -u indnet-recovery-audit.service -n 30
sudo systemctl list-timers 'indnet-*'
```

The journal contains a JSON result and the service exits nonzero on failure.
Configure the host monitoring system to alert on failed units or missed timer
runs. The audit reads and hashes full archives, so allow for disk and replica
I/O. It cannot prove that PostgreSQL can restore the data. Continue running
the isolated restore drill and periodically rehearse coordinated file and
database recovery.

For paired database and file recovery windows, see [paired recovery points](paired-recovery-points.md).
