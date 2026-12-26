#!/usr/bin/env bash
# Read-only against the source database; restores to a new, unique database.
set -euo pipefail
umask 077
cd /
DB="${DB_NAME:-indnetglobal}"
DIR="${BACKUP_DIR:-/var/backups/indnet}"
MIN_TABLES="${MIN_TABLES:-50}"
[[ "$DB" =~ ^[a-zA-Z_][a-zA-Z0-9_-]*$ && "$MIN_TABLES" =~ ^[0-9]+$ ]] || exit 1
if [ "$(id -un)" = postgres ]; then
  pgcmd() { "$@"; }
elif [ "$EUID" -eq 0 ]; then
  pgcmd() { sudo -u postgres -- "$@"; }
else
  echo 'Run restore-drill.sh as postgres or root' >&2; exit 1
fi
DIR="$(realpath "$DIR")"
# Select completed snapshots only, ordered by their UTC names.
if [ -n "${BACKUP_SNAPSHOT:-}" ]; then
  [[ "$BACKUP_SNAPSHOT" == "$DB-"* && "${BACKUP_SNAPSHOT#"$DB-"}" =~ ^[0-9]{8}T[0-9]{15}Z\.dump$ ]] || { echo "Invalid snapshot name" >&2; exit 1; }
  MARKER="$BACKUP_SNAPSHOT.sha256"
  pgcmd test -f "$DIR/$MARKER" || { echo "Snapshot marker not found" >&2; exit 1; }
else
  MARKER="$(pgcmd find "$DIR" -maxdepth 1 -type f -name "$DB-*.dump.sha256" -printf '%f\n' | sort -r | sed -n '1p')"
fi
[ -n "$MARKER" ] || { echo 'No completed backup found' >&2; exit 1; }
BASE="${MARKER%.sha256}"
[[ "$BASE" =~ ^[a-zA-Z_][a-zA-Z0-9_-]*-[0-9TZ]+\.dump$ ]] || { echo 'Invalid backup basename' >&2; exit 1; }
# Verify the selected checksum without following arbitrary paths from its text.
EXPECTED="$(pgcmd cut -d' ' -f1 "$DIR/$MARKER")"
[[ "$EXPECTED" =~ ^[a-f0-9]{64}$ ]] || { echo 'Invalid checksum file' >&2; exit 1; }
ACTUAL="$(pgcmd sha256sum "$DIR/$BASE" | cut -d' ' -f1)"
[ "$EXPECTED" = "$ACTUAL" ] || { echo 'Backup checksum failed' >&2; exit 1; }
CHECK_DB="indnet_restore_$(date -u +%s)_${RANDOM}_${RANDOM}"
[[ "$CHECK_DB" =~ ^indnet_restore_[0-9_]+$ && "$CHECK_DB" != "$DB" ]] || exit 1
created=0
cleanup() {
  if [ "$created" -eq 1 ]; then pgcmd dropdb --if-exists "$CHECK_DB"; fi
}
trap cleanup EXIT
# Never drop a database before creating it. A name collision fails safely.
pgcmd createdb --template=template0 "$CHECK_DB"
created=1
pgcmd pg_restore --exit-on-error --no-owner --no-privileges -d "$CHECK_DB" "$DIR/$BASE"
TABLES="$(pgcmd psql -X -v ON_ERROR_STOP=1 -d "$CHECK_DB" -tAc "SELECT count(*) FROM information_schema.tables WHERE table_schema='public'")"
[ "$TABLES" -ge "$MIN_TABLES" ] || { echo "Restore rejected: $TABLES tables" >&2; exit 1; }
pgcmd psql -X -v ON_ERROR_STOP=1 -d "$CHECK_DB" -tAc 'SELECT 1' >/dev/null
# A table count alone can pass with critical application data missing.
# Check the stable core schema across the application’s main workflows.
pgcmd psql -X -v ON_ERROR_STOP=1 -d "$CHECK_DB" >/dev/null <<'SQL'
DO $$
DECLARE
  missing text[];
BEGIN
  SELECT array_agg(name ORDER BY name) INTO missing
  FROM unnest(ARRAY[
    'iam_organizations', 'iam_users', 'catalog_products',
    'procurement_purchase_orders', 'inventory_items', 'inventory_movements',
    'marketplace_orders', 'payment_invoices', 'documents', 'geo_listings',
    'notifications'
  ]) AS required(name)
  WHERE to_regclass(format('public.%I', name)) IS NULL;
  IF missing IS NOT NULL THEN
    RAISE EXCEPTION 'Restore missing core tables: %', array_to_string(missing, ', ');
  END IF;
END $$;
SQL
echo "Restore drill passed: $BASE ($TABLES tables, checksum verified, isolated database)"
