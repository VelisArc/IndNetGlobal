#!/usr/bin/env bash
# Stage a tested release and Linux production dependencies before stopping Node.
# See docs/production-release.md for flags, behavior, and recovery.
set -euo pipefail
umask 077

APP_DIR="${APP_DIR:-/opt/indnetglobal/backend}"
SOURCE_DIR="${SOURCE_DIR:-/home/ubuntu/build}"
SERVICE="${SERVICE:-indnet-backend}"
HEALTH_URL="${HEALTH_URL:-http://127.0.0.1:3001/readyz}"
RELEASE_URL="${RELEASE_URL:-http://127.0.0.1:3001/healthz}"
BACKUP_DIR="${BACKUP_DIR:-/opt/indnetglobal/backups}"
DB_BACKUP_DIR="${DB_BACKUP_DIR:-/var/backups/indnet}"
SCRIPTS_DIR="${SCRIPTS_DIR:-/opt/indnetglobal/scripts}"

ref=origin/main
allow_rollback=1
health_retries=80
artifact=
artifact_sha=
log() { printf '[deploy] %s\n' "$*"; }
fail() { printf '[deploy] ERROR: %s\n' "$*" >&2; exit 1; }

while [ "$#" -gt 0 ]; do
  case "$1" in
    --ref) ref="${2:?--ref needs a Git ref}"; shift 2 ;;
    --artifact) artifact="${2:?--artifact needs a gzip tar file}"; shift 2 ;;
    --artifact-sha256) artifact_sha="${2:?--artifact-sha256 needs a checksum}"; shift 2 ;;
    --health-retries) health_retries="${2:?--health-retries needs a positive integer}"; shift 2 ;;
    --no-rollback) allow_rollback=0; shift ;;
    *) fail "unknown argument: $1" ;;
  esac
done
[[ "$health_retries" =~ ^[1-9][0-9]{0,2}$ ]] || fail 'invalid health retry count'
if [ -n "$artifact" ]; then
  [[ "$artifact_sha" =~ ^[a-fA-F0-9]{64}$ ]] || fail 'the artifact requires its SHA-256 checksum'
  artifact="$(realpath -e "$artifact")"
  [ -f "$artifact" ] || fail 'artifact is not a regular file'
  [[ "$ref" =~ ^[0-9a-f]{40}$ ]] || fail 'prebuilt artifacts require a full commit SHA as --ref'
else
  [ -z "$artifact_sha" ] || fail 'a checksum requires --artifact'
fi

APP_DIR="$(realpath -e "$APP_DIR")"
SOURCE_DIR="$(realpath -e "$SOURCE_DIR")"
BACKUP_DIR="$(realpath -m "$BACKUP_DIR")"
[[ "$APP_DIR" != / && "$SOURCE_DIR" != / && "$BACKUP_DIR" != / &&
   "$APP_DIR" != "$SOURCE_DIR" && "$APP_DIR" != "$SOURCE_DIR/backend" &&
   "$BACKUP_DIR" != "$APP_DIR" ]] || fail 'unsafe deployment directory'
[ -f "$APP_DIR/.env" ] || fail 'existing runtime .env is missing'
common_git_dir="$(git -C "$SOURCE_DIR" rev-parse --path-format=absolute --git-common-dir)"
exec 9>"$common_git_dir/indnet-deploy.lock"
flock -n 9 || fail 'another deployment is already running'

log "resolving $ref"
# A prebuilt artifact may use a commit already supplied to the VM as a bundle.
if [ -z "$artifact" ] || ! git -C "$SOURCE_DIR" cat-file -e "$ref^{commit}" 2>/dev/null; then
  git -C "$SOURCE_DIR" fetch --prune origin
fi
commit="$(git -C "$SOURCE_DIR" rev-parse --verify --end-of-options "$ref^{commit}")"
short="${commit:0:8}"
stamp="$(date -u +%Y%m%d%H%M%S)"
version="$(date -u +%Y.%m.%d)-$short"
mkdir -p "$BACKUP_DIR"
[ "$(stat -c %d "$BACKUP_DIR")" = "$(stat -c %d "$APP_DIR")" ] ||
  fail 'deployment and rollback directories must use the same filesystem'
stage="$(mktemp -d "$BACKUP_DIR/.stage.XXXXXXXX")"
runtime="$stage/backend"
rollback=
stopped=0
promoted=0
healthy=0
saved=()
installed=()

cleanup() {
  status=$?
  trap - EXIT INT TERM
  set +e
  if [ "$stopped" -eq 1 ] && [ "$healthy" -eq 0 ] &&
     { [ "$promoted" -eq 0 ] || [ "$allow_rollback" -eq 1 ]; }; then
    log "restoring the previous runtime and its installed dependencies"
    restored=1
    if sudo -n systemctl stop "$SERVICE"; then
      for name in "${installed[@]}"; do
        mv -T -- "$APP_DIR/$name" "$runtime/$name" || restored=0
      done
      for name in "${saved[@]}"; do
        mv -T -- "$rollback/$name" "$APP_DIR/$name" || restored=0
      done
      if [ "$restored" -eq 1 ]; then
        sudo -n systemctl start "$SERVICE" || restored=0
      fi
    else
      restored=0
    fi
    [ "$restored" -eq 1 ] || log "ERROR: previous runtime recovery requires attention: $rollback"
  fi
  rm -rf -- "$stage"
  if [ -n "$rollback" ]; then rmdir -- "$rollback" 2>/dev/null || true; fi
  exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

log "staging $commit ($version)"
git -C "$SOURCE_DIR" archive "$commit" backend scripts/backup-db.sh scripts/check-production-config.cjs |
  tar -xf - -C "$stage"
if [ -n "$artifact" ]; then
  printf '%s  %s\n' "${artifact_sha,,}" "$artifact" | sha256sum --check --status ||
    fail 'prebuilt artifact checksum mismatch'
  tar -tzf "$artifact" | awk '
    !/^dist(\/|$)/ || /(^|\/)\.\.(\/|$)/ { bad=1 }
    END { exit bad || NR == 0 }
  ' || fail 'artifact may only contain the compiled dist tree'
  tar -tvzf "$artifact" | awk '
    !/^[-d]/ { bad=1 }
    END { exit bad || NR == 0 }
  ' || fail 'artifact may only contain files and directories'
  tar -xzf "$artifact" --no-same-owner --no-same-permissions -C "$runtime"
  log 'installing locked Linux production dependencies'
  (cd "$runtime" && npm ci --omit=dev --no-audit --no-fund)
else
  log 'installing locked dependencies and compiling'
  (cd "$runtime" && npm ci --include=dev --no-audit --no-fund &&
    npm run build && npm prune --omit=dev --no-audit --no-fund)
fi
[ -f "$runtime/dist/main.js" ] || fail 'release has no dist/main.js'
node "$stage/scripts/check-production-config.cjs" "$APP_DIR/.env"
backup_database="$(node "$stage/scripts/check-production-config.cjs" "$APP_DIR/.env" --local-backup-target)"

log 'taking and verifying a private database snapshot'
sudo -n install -d -m 755 "$SCRIPTS_DIR"
sudo -n install -m 755 "$stage/scripts/backup-db.sh" "$SCRIPTS_DIR/backup-db.sh"
sudo -n -u postgres env DB_NAME="$backup_database" BACKUP_DIR="$DB_BACKUP_DIR" \
  bash "$SCRIPTS_DIR/backup-db.sh"

cat >"$runtime/build-info.json" <<JSON
{"version":"$version","release":"$short@$short","commit":"$commit","built_at":"$(date -u +%FT%T.%3NZ)"}
JSON

rollback="$(mktemp -d "$BACKUP_DIR/rollback-$stamp.XXXXXXXX")"
files=(dist src templates node_modules build-info.json package.json package-lock.json tsconfig.json tsconfig.build.json nest-cli.json)
log "stopping $SERVICE for the release switch"
stopped=1
sudo -n systemctl stop "$SERVICE"
for name in "${files[@]}"; do
  if [ -e "$APP_DIR/$name" ] || [ -L "$APP_DIR/$name" ]; then
    mv -T -- "$APP_DIR/$name" "$rollback/$name"
    saved+=("$name")
  fi
  if [ -e "$runtime/$name" ]; then
    mv -T -- "$runtime/$name" "$APP_DIR/$name"
    installed+=("$name")
  fi
done
promoted=1
sudo -n systemctl start "$SERVICE"

log 'waiting for database readiness and the exact release commit'
for ((attempt=1; attempt<=health_retries; attempt++)); do
  if curl -fsS --max-time 8 "$HEALTH_URL" >/dev/null 2>&1 &&
     curl -fsS --max-time 8 "$RELEASE_URL" 2>/dev/null |
     node -e 'let body="";process.stdin.on("data",s=>body+=s).on("end",()=>{try{process.exit(JSON.parse(body).commit===process.argv[1]?0:1)}catch{process.exit(1)}})' "$commit"
  then
    healthy=1
    log "release $version is live"
    log "previous runtime (with dependencies): $rollback"
    exit 0
  fi
  sleep 3
done
fail "release did not become healthy after $health_retries probes"
