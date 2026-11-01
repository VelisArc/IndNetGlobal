#!/usr/bin/env bash
#
# Restore drill: restores the newest logical dump into a throwaway database,
# verifies the expected table count and drops it again. Safe on the live host.
#
# Run on the VM:
#   sudo bash /opt/indnetglobal/scripts/restore-drill.sh
set -euo pipefail

DB="${DB_NAME:-indnetglobal}"
DIR="${BACKUP_DIR:-/var/backups/indnet}"
CHECK_DB="indnet_restore_check"
MIN_TABLES="${MIN_TABLES:-50}"

DUMP="$(ls -1t "$DIR"/"$DB"-*.dump 2>/dev/null | head -1 || true)"
if [ -z "$DUMP" ]; then
  echo "restore drill: no dump found in $DIR" >&2
  exit 1
fi

echo "restore drill: using $DUMP"
sudo -u postgres dropdb --if-exists "$CHECK_DB"
sudo -u postgres createdb "$CHECK_DB"
trap 'sudo -u postgres dropdb --if-exists "$CHECK_DB" >/dev/null 2>&1 || true' EXIT

sudo -u postgres pg_restore --no-owner --no-privileges -d "$CHECK_DB" "$DUMP"
TABLES="$(sudo -u postgres psql -d "$CHECK_DB" -tAc \
  "select count(*) from information_schema.tables where table_schema='public'")"
echo "restore drill: restored $TABLES tables"

if [ "$TABLES" -lt "$MIN_TABLES" ]; then
  echo "restore drill: FAILED (expected >= $MIN_TABLES tables)" >&2
  exit 1
fi

sudo -u postgres psql -d "$CHECK_DB" -tAc \
  "select count(*) from information_schema.tables where table_schema='public'" >/dev/null
echo "restore drill: OK"
