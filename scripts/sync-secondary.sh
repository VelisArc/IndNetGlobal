#!/usr/bin/env bash
#
# IndNetGlobal — Sync Primary (OCI Mumbai) to Secondary (AWS EC2 us-east-1).
#
# Usage:
#   bash scripts/sync-secondary.sh
#   bash scripts/sync-secondary.sh --host 54.242.49.246 --key /path/to/key.pem
#
set -euo pipefail

SECONDARY_HOST="${1:-54.242.49.246}"
SECONDARY_USER="${SECONDARY_USER:-ubuntu}"
SECONDARY_KEY="${SECONDARY_KEY:-$HOME/.ssh/secondary-key.pem}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/indnet}"
DEST_DIR="${DEST_DIR:-/var/backups/indnet}"

log() { printf '[sync-secondary] %s\n' "$*"; }
warn() { printf '[sync-secondary] WARNING: %s\n' "$*"; }
fail() { printf '[sync-secondary] ERROR: %s\n' "$*" >&2; exit 1; }

log "Starting multi-cloud sync to Secondary host: $SECONDARY_HOST ($SECONDARY_USER)"

# 1. Connectivity check
log "Testing TCP connectivity to $SECONDARY_HOST:22..."
if ! nc -z -w 5 "$SECONDARY_HOST" 22 2>/dev/null; then
  warn "Port 22 on $SECONDARY_HOST is currently unreachable."
  warn "Action required in AWS EC2 Console:"
  warn "  1. Open EC2 > Instances > i-0ce8090b4edde5fde (IndNet-Secondery)"
  warn "  2. Go to Security > Security Groups"
  warn "  3. Add Inbound Rule: Type=SSH, Port=22, Source=155.248.242.149/32 (or 0.0.0.0/0)"
  exit 2
fi

log "SSH port is open. Transferring latest database backup..."
LATEST_DUMP="$(ls -t "$BACKUP_DIR"/indnetglobal-*.dump 2>/dev/null | head -n 1 || true)"
if [ -n "$LATEST_DUMP" ]; then
  log "Found latest dump: $LATEST_DUMP"
  scp -i "$SECONDARY_KEY" -o StrictHostKeyChecking=no "$LATEST_DUMP"* "$SECONDARY_USER@$SECONDARY_HOST:$DEST_DIR/"
  log "Backup transfer complete."
else
  warn "No local backup found in $BACKUP_DIR to sync."
fi

log "Secondary sync complete."
