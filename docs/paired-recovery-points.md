# Paired recovery points

A recovery point records the exact PostgreSQL dump and private-file snapshot
used together for a recovery window. It verifies both snapshots before publishing
a private, immutable manifest. It does not make their creation atomic. Writes
between the two backups can still produce mismatched application records.
For a consistent recovery point, quiesce application writes and run both
backups during an approved maintenance window.

The deployment installs `indnet-recovery-point.timer`, which runs at 22:30 UTC
with up to five minutes of random delay. It uses the newest completed local
database and file snapshots. A stale, corrupt, missing or excessively separated
pair fails the service without publishing a manifest. The point directory
contains metadata only and does not retain the underlying snapshots. Keep the
referenced backups for as long as a point is needed.

The service reads the database, file and recovery-audit environment files and
then `/etc/indnetglobal/recovery-point.env`. Defaults include
`RECOVERY_POINT_DIR=/var/lib/indnetglobal/recovery-points`,
`RECOVERY_MAX_AGE_HOURS=36` and `RECOVERY_MAX_SKEW_HOURS=6`. Configure
`DB_NAME`, `BACKUP_DIR`, `FILE_BACKUP_DIR` and `MIN_TABLES` consistently
with the backup services. Restrict environment files and manifests to
administrators. The timer never restores production data.

```bash
sudo systemctl start indnet-recovery-point.service
sudo journalctl -u indnet-recovery-point.service -n 30
sudo ls -l /var/lib/indnetglobal/recovery-points
sudo python3 /opt/indnetglobal/scripts/recovery-point.py verify /var/lib/indnetglobal/recovery-points/point-<hash>.json
sudo python3 /opt/indnetglobal/scripts/recovery-point.py drill /var/lib/indnetglobal/recovery-points/point-<hash>.json
```

Run commands with the same environment settings as the service. The drill
requires root or PostgreSQL access and sufficient temporary disk space.
It restores the selected dump to a uniquely named temporary database, checks
core tables, drops that temporary database, and restores files into a private
temporary directory. It leaves the live database and files untouched. A
successful drill checks recoverability of the selected pair, including archive
integrity, but does not prove application-level consistency across the two
snapshots. Review record-to-file references during a coordinated rehearsal.

The manifest cannot recover snapshots removed by backup retention. Preserve
both snapshots and the manifest together in separately hosted, encrypted storage
when long-term recovery is required. Monitor failed timer units and exercise
drills periodically. See [database backups](BACKUP.md) and
[private file recovery](file-backups.md).
