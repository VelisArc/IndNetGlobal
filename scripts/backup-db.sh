#!/usr/bin/env bash
#
# Nightly PostgreSQL backup with a sanity check and retention.
#
# Install on the VM as a systemd timer (User=postgres):
#   sudo cp scripts/backup-db.sh /opt/indnetglobal/scripts/backup-db.sh
#   sudo chmod 755 /opt/indnetglobal/scripts/backup-db.sh
#   see docs/BACKUP.md for the unit files.
#
# A dump is only kept when it contains a plausible number of tables, so a
# half-written or empty dump never silently replaces a good one.
set -euo pipefail

DB="${DB_NAME:-indnetglobal}"
DIR="${BACKUP_DIR:-/var/backups/indnet}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
MIN_TABLES="${MIN_TABLES:-50}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
FILE="$DIR/${DB}-${STAMP}.dump"
TOC="$DIR/${DB}-${STAMP}.toc"

umask 077
mkdir -p "$DIR"

pg_dump -Fc --no-owner --no-privileges "$DB" -f "$FILE"
pg_restore --list "$FILE" > "$TOC"

TABLES="$(grep -c 'TABLE DATA' "$TOC" || true)"
if [ "$TABLES" -lt "$MIN_TABLES" ]; then
  echo "backup sanity check failed: ${TABLES} tables (expected >= ${MIN_TABLES})" >&2
  exit 1
fi

sha256sum "$FILE" > "${FILE}.sha256"
chmod 644 "$FILE" "${FILE}.sha256" "$TOC" || true
find "$DIR" -type f -name "${DB}-*.dump*" -mtime +"$RETENTION_DAYS" -delete
find "$DIR" -type f -name "${DB}-*.toc" -mtime +"$RETENTION_DAYS" -delete

echo "backup ok: ${FILE} (${TABLES} tables, $(du -h "$FILE" | cut -f1))"
