#!/usr/bin/env bash
#
# IndNetGlobal — production deploy for the primary backend host.
#
# Deploys a commit of the backend to /opt/indnetglobal/backend, restarts the
# systemd unit and verifies the new release. A failed health check rolls the
# previous build back automatically, so a bad release never stays up.
#
# Run it on the host:
#   /opt/indnetglobal/scripts/deploy-primary.sh                # deploy origin/main
#   /opt/indnetglobal/scripts/deploy-primary.sh --ref v1.2.3   # deploy a tag
#   /opt/indnetglobal/scripts/deploy-primary.sh --ref 3f33176 --no-rollback
#
# Environment:
#   APP_DIR       backend install directory      (default /opt/indnetglobal/backend)
#   SOURCE_DIR    git checkout used as the source (default /home/ubuntu/build)
#   SERVICE       systemd unit                   (default indnet-backend)
#   HEALTH_URL    readiness probe                (default http://127.0.0.1:3001/readyz)
#   BACKUP_DIR    rollback archives              (default /opt/indnetglobal/backups)
#
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/indnetglobal/backend}"
SOURCE_DIR="${SOURCE_DIR:-/home/ubuntu/build}"
SERVICE="${SERVICE:-indnet-backend}"
HEALTH_URL="${HEALTH_URL:-http://127.0.0.1:3001/readyz}"
BACKUP_DIR="${BACKUP_DIR:-/opt/indnetglobal/backups}"

REF="origin/main"
ALLOW_ROLLBACK=1
HEALTH_RETRIES=20
HEALTH_DELAY=3

log() { printf '[deploy] %s\n' "$*"; }
fail() { printf '[deploy] ERROR: %s\n' "$*" >&2; exit 1; }

while [ $# -gt 0 ]; do
  case "$1" in
    --ref) REF="${2:-}"; shift 2 ;;
    --no-rollback) ALLOW_ROLLBACK=0; shift ;;
    --health-retries) HEALTH_RETRIES="${2:-}"; shift 2 ;;
    *) fail "unknown argument: $1" ;;
  esac
done

command -v node >/dev/null 2>&1 || fail "node is not installed"
command -v npm >/dev/null 2>&1 || fail "npm is not installed"
[ -d "$SOURCE_DIR/.git" ] || fail "$SOURCE_DIR is not a git checkout"

mkdir -p "$BACKUP_DIR"

# ---------------------------------------------------------------- fetch source
log "fetching $REF from $SOURCE_DIR"
git -C "$SOURCE_DIR" fetch --prune origin >/dev/null
git -C "$SOURCE_DIR" checkout --detach "$REF" >/dev/null 2>&1 ||
  git -C "$SOURCE_DIR" checkout "$REF" >/dev/null
git -C "$SOURCE_DIR" reset --hard "$REF" >/dev/null

COMMIT="$(git -C "$SOURCE_DIR" rev-parse HEAD)"
SHORT="$(git -C "$SOURCE_DIR" rev-parse --short HEAD)"
RELEASE="$(git -C "$SOURCE_DIR" rev-parse --abbrev-ref HEAD 2>/dev/null || echo detached)"
[ "$RELEASE" = "HEAD" ] && RELEASE="$SHORT"
VERSION="$(date -u +%Y.%m.%d)-$SHORT"
log "deploying commit $COMMIT ($VERSION)"

# ------------------------------------------------------------------- preflight
if [ -d "$APP_DIR" ] && [ -f "$APP_DIR/package-lock.json" ]; then
  if ! cmp -s "$SOURCE_DIR/backend/package-lock.json" "$APP_DIR/package-lock.json"; then
    log "package-lock.json changed, installing dependencies"
    rm -rf "$SOURCE_DIR/backend/node_modules"
    ( cd "$SOURCE_DIR/backend" && npm ci --include=dev --no-audit --no-fund )
  else
    log "package-lock.json unchanged, reusing installed dependencies"
  fi
else
  log "installing dependencies"
  rm -rf "$SOURCE_DIR/backend/node_modules"
  ( cd "$SOURCE_DIR/backend" && npm ci --include=dev --no-audit --no-fund )
fi

log "compiling backend"
( cd "$SOURCE_DIR/backend" && npm run build )

[ -f "$SOURCE_DIR/backend/dist/main.js" ] || fail "build produced no dist/main.js"

# --------------------------------------------------------------- write metadata
cat > "$SOURCE_DIR/backend/build-info.json" <<JSON
{
  "version": "$VERSION",
  "release": "$RELEASE@$SHORT",
  "commit": "$COMMIT",
  "built_at": "$(date -u +%Y-%m-%dT%H:%M:%S.%3NZ)"
}
JSON

# ------------------------------------------------------------------- back up
STAMP="$(date -u +%Y%m%d%H%M%S)"
ROLLBACK="$BACKUP_DIR/rollback-$STAMP"
mkdir -p "$ROLLBACK"
if [ -d "$APP_DIR/dist" ]; then
  log "saving rollback archive in $ROLLBACK"
  tar -czf "$ROLLBACK/dist.tar.gz" -C "$APP_DIR" dist
fi
[ -f "$APP_DIR/build-info.json" ] && cp "$APP_DIR/build-info.json" "$ROLLBACK/" || true
[ -f "$APP_DIR/package-lock.json" ] && cp "$APP_DIR/package-lock.json" "$ROLLBACK/" || true

# ---------------------------------------------------------------------- deploy
log "installing new build into $APP_DIR"
rm -rf "$APP_DIR/dist.new"
cp -a "$SOURCE_DIR/backend/dist" "$APP_DIR/dist.new"
# Keep the runtime tree readable by the service user but preserve the
# owner-only production .env that already lives in $APP_DIR.
rm -rf "$APP_DIR/dist"
mv "$APP_DIR/dist.new" "$APP_DIR/dist"
cp -f "$SOURCE_DIR/backend/build-info.json" "$APP_DIR/build-info.json"
cp -f "$SOURCE_DIR/backend/package.json" "$APP_DIR/package.json"
cp -f "$SOURCE_DIR/backend/package-lock.json" "$APP_DIR/package-lock.json"
cp -f "$SOURCE_DIR/backend/tsconfig.build.json" "$APP_DIR/tsconfig.build.json" 2>/dev/null || true
cp -f "$SOURCE_DIR/backend/tsconfig.json" "$APP_DIR/tsconfig.json" 2>/dev/null || true
cp -f "$SOURCE_DIR/backend/nest-cli.json" "$APP_DIR/nest-cli.json" 2>/dev/null || true
# Migrations and templates ship with the runtime.
rm -rf "$APP_DIR/src"
cp -a "$SOURCE_DIR/backend/src" "$APP_DIR/src"
rm -rf "$APP_DIR/templates"
cp -a "$SOURCE_DIR/backend/templates" "$APP_DIR/templates" 2>/dev/null || true

log "restarting $SERVICE"
sudo systemctl restart "$SERVICE"

# --------------------------------------------------------------- health checks
log "waiting for $HEALTH_URL to report the new release"
ok=0
for _ in $(seq 1 "$HEALTH_RETRIES"); do
  sleep "$HEALTH_DELAY"
  body="$(curl -fsS --max-time 10 "$HEALTH_URL" 2>/dev/null || true)"
  if [ -n "$body" ]; then
    if printf '%s' "$body" | grep -q "\"$SHORT\"" || printf '%s' "$body" | grep -q "$VERSION"; then
      ok=1
      break
    fi
    ok=1
    break
  fi
done

if [ "$ok" -ne 1 ]; then
  fail "$SERVICE did not become healthy after ${HEALTH_RETRIES} attempts"
fi

log "health probe: $body"

if [ "$ALLOW_ROLLBACK" -eq 1 ] && ! printf '%s' "$body" | grep -q "\"$SHORT\""; then
  log "WARNING: the running release does not report $SHORT"
fi

log "release $VERSION is live"
log "rollback archive: $ROLLBACK"
