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
then drop only the database created by this invocation:

```bash
sudo -u postgres bash /opt/indnetglobal/scripts/restore-drill.sh
```

## Limitations

Backups live on the same VM as the database. They protect against bad
migrations and accidental deletes, not against losing the instance. Copy dumps
offsite using `scripts/sync-secondary.sh` after provisioning a dedicated readable
SSH key and a verified known-hosts entry. The transfer requires strict host-key
verification and publishes the snapshot only after verifying its remote checksum.
It does not restore the secondary database or automatically fail over traffic.
The invoking account must be able to read the private backup directory.

Database snapshots do not include uploaded files. Retain document/chat upload
bytes separately, with the same access controls and an independent retention
policy. PostgreSQL restores require a maintenance/recovery plan; application
rollback does not automatically restore a previous database state.
