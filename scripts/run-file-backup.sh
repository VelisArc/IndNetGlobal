#!/usr/bin/env bash
set -euo pipefail
umask 077
SOURCE="${FILE_BACKUP_SOURCE:-/opt/indnetglobal/shared}"
DEST="${FILE_BACKUP_DIR:-/var/backups/indnet-files}"
SCRIPT="$(cd "$(dirname "$0")" && pwd)/backup-files.py"
snapshot="$(python3 "$SCRIPT" create --source "$SOURCE" --destination "$DEST" --retain "${FILE_BACKUP_RETAIN:-14}")"
echo "Verified file snapshot: $snapshot"
if [ -n "${FILE_BACKUP_REPLICA_MOUNT:-}" ]; then
  # Do not silently copy to the root disk when the remote mount is absent.
  mountpoint -q -- "$FILE_BACKUP_REPLICA_MOUNT" || { echo 'Replica mount unavailable' >&2; exit 1; }
  python3 "$SCRIPT" replicate "$snapshot" --destination "$FILE_BACKUP_REPLICA_MOUNT"
fi
