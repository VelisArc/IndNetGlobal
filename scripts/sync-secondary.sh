#!/usr/bin/env bash
# Transfer a completed private backup, verify it, then publish remotely.
# Run as an account able to read both the backup and the dedicated SSH key.
set -euo pipefail
umask 077
SECONDARY_HOST="${SECONDARY_HOST:-54.242.49.246}"
SECONDARY_USER="${SECONDARY_USER:-ubuntu}"
SECONDARY_KEY="${SECONDARY_KEY:-$HOME/.ssh/secondary-key.pem}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/indnet}"
DEST_DIR="${DEST_DIR:-/var/backups/indnet}"
DB="${DB_NAME:-indnetglobal}"
fail() { echo "[sync-secondary] $*" >&2; exit 1; }
while [ "$#" -gt 0 ]; do
  case "$1" in
    --host) SECONDARY_HOST="${2:?host required}"; shift 2;;
    --key) SECONDARY_KEY="${2:?key required}"; shift 2;;
    --user) SECONDARY_USER="${2:?user required}"; shift 2;;
    --dest) DEST_DIR="${2:?destination required}"; shift 2;;
    --backup-dir) BACKUP_DIR="${2:?backup directory required}"; shift 2;;
    *) fail "Unknown argument: $1";;
  esac
done
[[ "$SECONDARY_HOST" =~ ^[A-Za-z0-9][A-Za-z0-9.-]*$ && "$SECONDARY_USER" =~ ^[a-z_][a-z0-9_-]*$ ]] || fail 'Invalid SSH target'
[[ "$DB" =~ ^[a-zA-Z_][a-zA-Z0-9_-]*$ ]] || fail 'Invalid database name'
[[ "$DEST_DIR" =~ ^/[A-Za-z0-9_./-]+$ && "$DEST_DIR" != / && "$DEST_DIR" != *..* ]] || fail 'Invalid destination directory'
[ -r "$SECONDARY_KEY" ] || fail 'Dedicated secondary SSH key is unavailable'
[ -d "$BACKUP_DIR" ] && [ -r "$BACKUP_DIR" ] || fail 'Backup directory is unreadable; run as its owner'
MARKER="$(find "$BACKUP_DIR" -maxdepth 1 -type f -name "$DB-*.dump.sha256" -printf '%f\n' | sort -r | sed -n '1p')"
[ -n "$MARKER" ] || fail 'No completed database snapshot exists'
BASE="${MARKER%.sha256}"
[[ "$BASE" =~ ^[a-zA-Z_][a-zA-Z0-9_-]*-[0-9TZ]+\.dump$ ]] || fail 'Invalid snapshot filename'
EXPECTED="$(cut -d' ' -f1 "$BACKUP_DIR/$MARKER")"
[[ "$EXPECTED" =~ ^[a-f0-9]{64}$ ]] || fail 'Invalid checksum file'
[ "$(sha256sum "$BACKUP_DIR/$BASE" | cut -d' ' -f1)" = "$EXPECTED" ] || fail 'Local checksum mismatch'
SSH_ARGS=(-i "$SECONDARY_KEY" -o BatchMode=yes -o ConnectTimeout=10 -o StrictHostKeyChecking=yes)
TARGET="$SECONDARY_USER@$SECONDARY_HOST"
STAGE="$DEST_DIR/.incoming-${RANDOM}-${RANDOM}"
ssh "${SSH_ARGS[@]}" "$TARGET" "umask 077; mkdir -p '$DEST_DIR' && chmod 700 '$DEST_DIR' && mkdir '$STAGE'"
cleanup() { ssh "${SSH_ARGS[@]}" "$TARGET" "rmdir '$STAGE' 2>/dev/null || true" || true; }
trap cleanup EXIT
scp "${SSH_ARGS[@]}" "$BACKUP_DIR/$BASE" "$BACKUP_DIR/$MARKER" "$TARGET:$STAGE/"
ssh "${SSH_ARGS[@]}" "$TARGET" bash -s -- "$DEST_DIR" "$STAGE" "$BASE" "$EXPECTED" <<'REMOTE'
set -euo pipefail
umask 077
dest="$1"; stage="$2"; base="$3"; expected="$4"
cd "$stage"
[ "$(sha256sum "$base" | cut -d' ' -f1)" = "$expected" ] || { echo 'Remote checksum mismatch' >&2; exit 1; }
chmod 600 "$base" "$base.sha256"
mv "$base" "$dest/"
mv "$base.sha256" "$dest/"
REMOTE
echo "[sync-secondary] Completed snapshot transferred and checksum verified: $BASE"
