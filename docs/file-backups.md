# Private runtime file recovery

The file backup service covers the shared `uploads`, `storage` and
`private-storage` directories, including document and chat attachment bytes.
Database rows are backed up separately by the PostgreSQL backup service.
Snapshots are not a single atomic database/filesystem transaction. For a
consistent recovery point, quiesce writes and take both backups during the
maintenance window.

The deployment installs `indnet-files-backup.service` and its daily timer.
The service runs as root to read private files and writes mode-restricted
snapshots to `/var/backups/indnet-files`. It rejects symlinks, nonregular files
and files changed while being read. Each published snapshot contains a tar
archive and a manifest with archive and per-file SHA-256 checksums. Fourteen
local snapshots are retained by default. A checksum detects corruption and
does not authenticate an untrusted archive.

## Configuration and monitoring

Optional settings go in `/etc/indnetglobal/file-backup.env`, readable only by
administrators.

| Variable | Default |
| --- | --- |
| `FILE_BACKUP_SOURCE` | `/opt/indnetglobal/shared` |
| `FILE_BACKUP_DIR` | `/var/backups/indnet-files` |
| `FILE_BACKUP_RETAIN` | `14` |
| `FILE_BACKUP_REPLICA_MOUNT` | unset |

Provision an encrypted, separately hosted filesystem and mount it before
setting `FILE_BACKUP_REPLICA_MOUNT` to its mount point. Replication verifies
the copied snapshot and refuses the local filesystem or an unmounted path.
The mount must be protected from other users. Remote retention remains the
storage operator's responsibility. Database replication is configured separately
as described in [database backups](BACKUP.md). Without this
configuration, backups remain on the VM.

```bash
sudo systemctl start indnet-files-backup.service
sudo systemctl status indnet-files-backup.service
sudo systemctl list-timers indnet-files-backup.timer
sudo journalctl -u indnet-files-backup.service -n 30
```

## Verify and restore

Use a trusted snapshot and a new destination on a filesystem with adequate
space. Restore refuses an existing destination and never writes into the live
shared directory.

```bash
sudo python3 /opt/indnetglobal/scripts/backup-files.py verify /var/backups/indnet-files/files-<stamp>-<id>
sudo python3 /opt/indnetglobal/scripts/backup-files.py restore /var/backups/indnet-files/files-<stamp>-<id> --destination /var/recovery/indnet-files
```

Restore creates private root-owned files. During an approved maintenance
window, compare the recovered files with the corresponding database recovery
point, set ownership and permissions for the backend service account, and
move the recovered directories into place using the site's recovery procedure.
Keep the original data until recovery has been verified. See
[database recovery](BACKUP.md) for the PostgreSQL restore drill.
