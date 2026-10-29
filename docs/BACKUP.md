# Database backups

The production database runs on the OCI micro VM. Nightly logical backups are
taken with `pg_dump -Fc`, sanity-checked, and kept for 14 days.

## What runs

| Piece | Path |
| --- | --- |
| Script | `/opt/indnetglobal/scripts/backup-db.sh` ([source](../scripts/backup-db.sh)) |
| Service | `indnet-backup.service` ([source](../scripts/systemd/indnet-backup.service)) |
| Timer | `indnet-backup.timer` ([source](../scripts/systemd/indnet-backup.timer)) |
| Output | `/var/backups/indnet/indnetglobal-<UTC stamp>.dump` (+ `.toc`, `.sha256`) |

The timer fires daily at **19:00 UTC (00:30 IST)** with up to five minutes of
randomisation. `Persistent=true` means a missed run (VM down) executes on the
next boot. The service runs as `postgres`; the directory is `750 postgres`.

A dump is only kept when its table-of-contents lists at least 50 tables, so an
empty or half-written dump fails the unit instead of silently replacing a
healthy one.

## Install on a fresh VM

```bash
sudo mkdir -p /opt/indnetglobal/scripts /var/backups/indnet
sudo cp scripts/backup-db.sh /opt/indnetglobal/scripts/
sudo chmod 755 /opt/indnetglobal/scripts/backup-db.sh
sudo chown postgres:postgres /var/backups/indnet
sudo chmod 750 /var/backups/indnet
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
sha256sum -c /var/backups/indnet/indnetglobal-<stamp>.dump.sha256
```

## Restore drill (safe on the same host)

Restore into a throwaway database, count tables, then drop it:

```bash
sudo -u postgres createdb indnet_restore_check
sudo -u postgres pg_restore --no-owner --no-privileges \
  -d indnet_restore_check /var/backups/indnet/indnetglobal-<stamp>.dump
sudo -u postgres psql -d indnet_restore_check -tAc \
  "select count(*) from information_schema.tables where table_schema='public'"
sudo -u postgres dropdb indnet_restore_check
```

## Limitations

Backups live on the same VM as the database. They protect against bad
migrations and accidental deletes, not against losing the instance. Copy dumps
off-box periodically (for example to object storage) if that matters more than
the current free-tier setup.
