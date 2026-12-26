#!/usr/bin/env bash
# Private, atomic PostgreSQL backups. Run as postgres (timer or deploy preflight).
set -euo pipefail
umask 077
DB="${DB_NAME:-indnetglobal}"
DIR="${BACKUP_DIR:-/var/backups/indnet}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
MIN_TABLES="${MIN_TABLES:-50}"
[[ "$DB" =~ ^[a-zA-Z_][a-zA-Z0-9_-]*$ ]] || { echo 'Invalid DB_NAME' >&2; exit 1; }
[[ "$RETENTION_DAYS" =~ ^[0-9]+$ && "$MIN_TABLES" =~ ^[0-9]+$ ]] || { echo 'Invalid backup limits' >&2; exit 1; }
[ "$RETENTION_DAYS" -ge 1 ] && [ "$MIN_TABLES" -ge 1 ] || exit 1
mkdir -p "$DIR"
DIR="$(realpath "$DIR")"
[ "$DIR" != / ] || { echo 'Backup directory cannot be filesystem root' >&2; exit 1; }
chmod 700 "$DIR"
cd "$DIR"
exec 9>"$DIR/.backup.lock"
flock -w 60 9 || { echo 'Another backup is running' >&2; exit 1; }
# Repair permissions on previous versions of our artifacts too.
find "$DIR" -maxdepth 1 -type f \( -name "$DB-*.dump*" -o -name "$DB-*.toc" -o -name "$DB-*.json" \) -exec chmod 600 {} +
STAMP="$(date -u +%Y%m%dT%H%M%S%NZ)"
BASE="$DB-$STAMP.dump"
WORK="$(mktemp -d "$DIR/.pending.XXXXXXXX")"
trap 'rm -rf -- "$WORK"' EXIT
pg_dump -Fc --no-owner --no-privileges --dbname="$DB" --file="$WORK/$BASE"
pg_restore --list "$WORK/$BASE" > "$WORK/$DB-$STAMP.toc"
TABLES="$(grep -c 'TABLE DATA' "$WORK/$DB-$STAMP.toc" || true)"
if [ "$TABLES" -lt "$MIN_TABLES" ]; then
  echo "Backup rejected: $TABLES tables (minimum $MIN_TABLES)" >&2
  exit 1
fi
(cd "$WORK" && sha256sum "$BASE" > "$BASE.sha256" && sha256sum -c "$BASE.sha256" >/dev/null)
BYTES="$(stat -c %s "$WORK/$BASE")"
HASH="$(cut -d' ' -f1 "$WORK/$BASE.sha256")"
printf '{"database":"%s","file":"%s","sha256":"%s","bytes":%s,"tables":%s,"completed_at":"%s"}\n' "$DB" "$BASE" "$HASH" "$BYTES" "$TABLES" "$(date -u +%FT%TZ)" > "$WORK/$BASE.json"
mv "$WORK/$DB-$STAMP.toc" "$DIR/"
mv "$WORK/$BASE" "$DIR/"
mv "$WORK/$BASE.json" "$DIR/"
# Checksum is the final completion marker; readers never select pending dumps.
mv "$WORK/$BASE.sha256" "$DIR/"
# Optional replication to a separately mounted filesystem. Publish the
# checksum last so restore tooling never selects an incomplete copy.
if [ -n "${DB_BACKUP_REPLICA_MOUNT:-}" ]; then
  (
    MOUNT="$(realpath -e -- "$DB_BACKUP_REPLICA_MOUNT")"
    mountpoint -q -- "$MOUNT" || { echo 'Database replica is not mounted' >&2; exit 1; }
    [ "$(stat -c %d "$MOUNT")" != "$(stat -c %d "$DIR")" ] || {
      echo 'Database replica must be on a separate filesystem' >&2; exit 1;
    }
    DEST="$MOUNT/indnet-db"
    [ ! -L "$DEST" ] || { echo 'Database replica directory cannot be a symlink' >&2; exit 1; }
    mkdir -p -- "$DEST"
    chmod 700 "$DEST"
    STAGE="$(mktemp -d "$DEST/.pending.XXXXXXXX")"
    trap 'rm -rf -- "$STAGE"' EXIT
    cp -- "$DIR/$BASE" "$DIR/$BASE.json" "$DIR/$BASE.sha256" "$DIR/$DB-$STAMP.toc" "$STAGE/"
    (cd "$STAGE" && sha256sum -c "$BASE.sha256" >/dev/null)
    for FILE in "$BASE" "$BASE.json" "$DB-$STAMP.toc" "$BASE.sha256"; do
      [ ! -e "$DEST/$FILE" ] || { echo 'Replica snapshot already exists' >&2; exit 1; }
    done
    for FILE in "$BASE" "$BASE.json" "$DB-$STAMP.toc" "$BASE.sha256"; do
      mv -- "$STAGE/$FILE" "$DEST/$FILE"
    done
    # Keep newest replica snapshot even if it is older than RETENTION_DAYS.
    find "$DEST" -maxdepth 1 -type f \( -name "$DB-*.dump" -o -name "$DB-*.dump.sha256" -o -name "$DB-*.dump.json" -o -name "$DB-*.toc" \) \
      ! -name "$BASE" ! -name "$BASE.json" ! -name "$BASE.sha256" ! -name "$DB-$STAMP.toc" \
      -mtime +"$RETENTION_DAYS" -delete
    echo "Database replica verified: $BASE"
  )
fi
find "$DIR" -maxdepth 1 -type f \( -name "$DB-*.dump" -o -name "$DB-*.dump.sha256" -o -name "$DB-*.dump.json" -o -name "$DB-*.toc" \) -mtime +"$RETENTION_DAYS" -delete
echo "Backup complete: $BASE ($TABLES tables, $BYTES bytes, mode 600)"
