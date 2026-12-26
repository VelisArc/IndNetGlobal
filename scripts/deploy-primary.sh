#!/usr/bin/env bash
# Zero-downtime blue/green deployment for the IndNetGlobal NestJS backend.
# Starts the new release on the inactive local port (3001 <-> 3002), waits for
# /readyz and /healthz commit verification, reloads nginx gracefully, drains
# in-flight traffic, stops the old slot, and removes old release files so only
# the clean active version remains on disk.
set -euo pipefail
umask 077
SYSTEMD_DIR="${SYSTEMD_DIR:-/etc/systemd/system}"

OPT_DIR="${OPT_DIR:-/opt/indnetglobal}"
RELEASES_DIR="${RELEASES_DIR:-$OPT_DIR/releases}"
SHARED_DIR="${SHARED_DIR:-$OPT_DIR/shared}"
LEGACY_APP_DIR="${LEGACY_APP_DIR:-$OPT_DIR/backend}"
LEGACY_SERVICE="${LEGACY_SERVICE:-indnet-backend}"
CURRENT_LINK="${CURRENT_LINK:-$OPT_DIR/current}"
UPSTREAM_CONF="${UPSTREAM_CONF:-/etc/nginx/indnet-upstream.conf}"
SCRIPTS_DIR="${SCRIPTS_DIR:-$OPT_DIR/scripts}"
DB_BACKUP_DIR="${DB_BACKUP_DIR:-/var/backups/indnet}"
LOCK_FILE="${LOCK_FILE:-/tmp/indnet-deploy.lock}"

ref=
version=
artifact=
artifact_sha=
health_retries=80
drain_seconds=8

log() { printf '[deploy] %s\n' "$*"; }
fail() { printf '[deploy] ERROR: %s\n' "$*" >&2; exit 1; }

while [ "$#" -gt 0 ]; do
  case "$1" in
    --ref) ref="${2:?--ref needs a full commit SHA}"; shift 2 ;;
    --version) version="${2:?--version needs a release version}"; shift 2 ;;
    --artifact) artifact="${2:?--artifact needs a gzip tar file}"; shift 2 ;;
    --artifact-sha256) artifact_sha="${2:?--artifact-sha256 needs a checksum}"; shift 2 ;;
    --health-retries) health_retries="${2:?--health-retries needs a positive integer}"; shift 2 ;;
    --drain-seconds) drain_seconds="${2:?--drain-seconds needs a non-negative integer}"; shift 2 ;;
    *) fail "unknown argument: $1" ;;
  esac
done

[[ "$ref" =~ ^[0-9a-f]{40}$ ]] || fail '--ref must be a full 40-character lowercase commit SHA'
[[ "$artifact_sha" =~ ^[a-fA-F0-9]{64}$ ]] || fail '--artifact-sha256 must be a 64-character SHA-256 hex digest'
[[ "$health_retries" =~ ^[1-9][0-9]{0,2}$ ]] || fail 'invalid --health-retries value'
[[ "$drain_seconds" =~ ^[0-9]{1,3}$ ]] || fail 'invalid --drain-seconds value'
[ -n "$artifact" ] || fail '--artifact is required'
artifact="$(realpath -e "$artifact")"
[ -f "$artifact" ] || fail 'artifact is not a regular file'

short="${ref:0:8}"
if [ -z "$version" ]; then
  version="$(date -u +%Y.%m.%d)-$short"
fi
[[ "$version" =~ ^[0-9A-Za-z._+-]+$ ]] || fail 'invalid --version string'

exec 9>"$LOCK_FILE"
flock -n 9 || fail 'another deployment is already running'

# Verify artifact integrity and contents before touching the host.
printf '%s  %s\n' "${artifact_sha,,}" "$artifact" | sha256sum --check --status ||
  fail 'artifact SHA-256 checksum mismatch'

tar -tzf "$artifact" | awk '
  { p=$0; sub(/^\.\//, "", p) }
  p == "" || p == "." { next }
  p ~ /(^|\/)\.\.(\/|$)/ || /^\// { bad=1 }
  p !~ /^(dist|templates|scripts)(\/|$)|^package\.json$|^package-lock\.json$/ { bad=1 }
  END { exit bad || NR == 0 }
' || fail 'artifact contains unexpected paths'

tar -tvzf "$artifact" | awk '
  !/^[-d]/ { bad=1 }
  END { exit bad || NR == 0 }
' || fail 'artifact may only contain regular files and directories'

# Ensure persistent shared layout exists.
mkdir -p "$RELEASES_DIR" "$SHARED_DIR/uploads" "$SHARED_DIR/storage" "$SHARED_DIR/private-storage"

# One-time migration from legacy /opt/indnetglobal/backend layout.
if [ ! -f "$SHARED_DIR/.env" ]; then
  [ -f "$LEGACY_APP_DIR/.env" ] || fail 'production .env missing in both shared/ and legacy backend/'
  log 'migrating persistent runtime state from legacy backend/ to shared/'
  cp -a "$LEGACY_APP_DIR/.env" "$SHARED_DIR/.env"
  chmod 600 "$SHARED_DIR/.env"
  for d in uploads storage private-storage; do
    if [ -d "$LEGACY_APP_DIR/$d" ]; then
      cp -a "$LEGACY_APP_DIR/$d/." "$SHARED_DIR/$d/"
    fi
  done
  if [ -d "$OPT_DIR/uploads" ]; then
    cp -an "$OPT_DIR/uploads/." "$SHARED_DIR/uploads/" 2>/dev/null || true
  fi
fi

printf 'PORT=3001\n' > "$SHARED_DIR/slot-blue.env"
printf 'PORT=3002\n' > "$SHARED_DIR/slot-green.env"
chmod 600 "$SHARED_DIR/.env" "$SHARED_DIR/slot-blue.env" "$SHARED_DIR/slot-green.env"

# Determine active and next slot.
prev_slot=""
is_legacy=0
if [ -f "$SHARED_DIR/active-slot" ]; then
  prev_slot="$(tr -d '[:space:]' < "$SHARED_DIR/active-slot")"
fi
if [ -n "$prev_slot" ] && [ "$prev_slot" != blue ] && [ "$prev_slot" != green ]; then
  fail 'active-slot must be blue or green'
fi
[ ! -e "$CURRENT_LINK" ] || [ -L "$CURRENT_LINK" ] || fail 'current release path must be a symlink'
previous_current=""
if [ -L "$CURRENT_LINK" ]; then previous_current="$(readlink "$CURRENT_LINK")"; fi

if [ "$prev_slot" = "blue" ]; then
  next_slot="green"
  next_port=3002
  prev_port=3001
elif [ "$prev_slot" = "green" ]; then
  next_slot="blue"
  next_port=3001
  prev_port=3002
else
  # First blue/green deploy while legacy service runs on 3001.
  is_legacy=1
  prev_slot=""
  prev_port=3001
  next_slot="green"
  next_port=3002
fi

log "deploying v$version ($short) to slot '$next_slot' (port $next_port); active is ${prev_slot:-legacy} (port $prev_port)"

stage="$(mktemp -d "$RELEASES_DIR/.stage.XXXXXXXX")"
next_dir="$RELEASES_DIR/$next_slot"
upstream_bak=""
started_new=0
switched_nginx=0
healthy=0
state_touched=0

cleanup() {
  status=$?
  trap - EXIT INT TERM
  set +e
  if [ "$healthy" -eq 0 ]; then
    rollback_ok=1
    if [ "$switched_nginx" -eq 1 ]; then
      if [ -n "$upstream_bak" ] && [ -s "$upstream_bak" ] &&
         sudo -n cp -f "$upstream_bak" "$UPSTREAM_CONF" &&
         sudo -n nginx -t >/dev/null 2>&1 && sudo -n systemctl reload nginx; then
        log 'restored previous nginx upstream configuration'
      else
        rollback_ok=0
        log 'nginx rollback failed; preserving the new slot for operator recovery'
      fi
    fi
    if [ "$rollback_ok" -eq 1 ] && [ "$started_new" -eq 1 ]; then
      log "stopping failed slot indnet-backend@$next_slot"
      sudo -n systemctl stop "indnet-backend@$next_slot" >/dev/null 2>&1 || true
      sudo -n systemctl disable "indnet-backend@$next_slot" >/dev/null 2>&1 || true
    fi
    if [ "$rollback_ok" -eq 1 ] && [ "$state_touched" -eq 1 ]; then
      log 'restoring previous release pointers'
      if [ -n "$previous_current" ]; then
        ln -sfn "$previous_current" "$CURRENT_LINK.tmp" && mv -Tf "$CURRENT_LINK.tmp" "$CURRENT_LINK"
      elif [ -L "$CURRENT_LINK" ]; then
        rm -f -- "$CURRENT_LINK"
      fi
      if [ -n "$prev_slot" ]; then
        printf '%s\n' "$prev_slot" > "$SHARED_DIR/active-slot.tmp" && mv -f "$SHARED_DIR/active-slot.tmp" "$SHARED_DIR/active-slot"
      else
        rm -f -- "$SHARED_DIR/active-slot"
      fi
    fi
    if [ "$rollback_ok" -eq 1 ]; then rm -rf -- "$next_dir"; fi
  fi
  rm -rf -- "$stage"
  [ -n "$upstream_bak" ] && rm -f -- "$upstream_bak"
  exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

# Unpack artifact into clean staging dir.
tar -xzf "$artifact" --no-same-owner --no-same-permissions -C "$stage"
[ -f "$stage/dist/main.js" ] || fail 'release artifact has no dist/main.js'
[ -f "$stage/package.json" ] && [ -f "$stage/package-lock.json" ] ||
  fail 'release artifact must include package.json and package-lock.json'

# Install production dependencies using a disposable cache so zero npm junk persists.
log 'installing locked Linux production dependencies'
(cd "$stage" && npm ci --omit=dev --no-audit --no-fund --cache "$stage/.npm-cache")
rm -rf -- "$stage/.npm-cache"

# Require release gates even when an artifact is missing its scripts.
[ -f "$stage/scripts/check-production-config.cjs" ] || fail 'production configuration validator missing'
[ -f "$stage/scripts/backup-db.sh" ] || fail 'database backup script missing'
[ -f "$stage/scripts/audit-recovery.py" ] || fail 'recovery audit script missing'
node "$stage/scripts/check-production-config.cjs" "$SHARED_DIR/.env"

# A verified snapshot is required before the new slot can start.
backup_database="$(node "$stage/scripts/check-production-config.cjs" "$SHARED_DIR/.env" --local-backup-target)"
log 'taking verified pre-deploy database snapshot'
sudo -n install -d -m 755 "$SCRIPTS_DIR"
sudo -n install -m 755 "$stage/scripts/backup-db.sh" "$SCRIPTS_DIR/backup-db.sh"
sudo -n -u postgres env DB_NAME="$backup_database" BACKUP_DIR="$DB_BACKUP_DIR" \
  bash "$SCRIPTS_DIR/backup-db.sh"

# Install recovery tooling and units before removing the release scripts.
# Enable timers only after the new application slot is healthy.
for file in backup-files.py run-file-backup.sh audit-recovery.py restore-drill.sh recovery-point.py; do
  [ -f "$stage/scripts/$file" ] || fail "recovery tool missing: $file"
  sudo -n install -m 755 "$stage/scripts/$file" "$SCRIPTS_DIR/$file"
done
for unit in indnet-backup.service indnet-backup.timer \
  indnet-files-backup.service indnet-files-backup.timer \
  indnet-recovery-audit.service indnet-recovery-audit.timer \
  indnet-recovery-point.service indnet-recovery-point.timer; do
  [ -f "$stage/scripts/systemd/$unit" ] || fail "recovery unit missing: $unit"
  sudo -n install -m 644 "$stage/scripts/systemd/$unit" "$SYSTEMD_DIR/$unit"
done
sudo -n systemctl daemon-reload

# Remove scripts dir from runtime release dir (not needed at runtime).
rm -rf -- "$stage/scripts"

# Attach persistent shared state via symlinks.
ln -sfn "$SHARED_DIR/.env" "$stage/.env"
ln -sfn "$SHARED_DIR/uploads" "$stage/uploads"
ln -sfn "$SHARED_DIR/storage" "$stage/storage"
ln -sfn "$SHARED_DIR/private-storage" "$stage/private-storage"

cat > "$stage/build-info.json" <<JSON
{"version":"$version","release":"v$version-$short","commit":"$ref","built_at":"$(date -u +%FT%T.%3NZ)"}
JSON
chmod 600 "$stage/build-info.json"

# Move clean staged release into the inactive slot.
rm -rf -- "$next_dir"
mv -T -- "$stage" "$next_dir"
stage="$(mktemp -d "$RELEASES_DIR/.stage.XXXXXXXX")"

# Start inactive slot (active slot continues serving 100% of live traffic!).
log "starting indnet-backend@$next_slot on 127.0.0.1:$next_port"
started_new=1
sudo -n systemctl start "indnet-backend@$next_slot"

ready_url="http://127.0.0.1:$next_port/readyz"
health_url="http://127.0.0.1:$next_port/healthz"

log "waiting for $ready_url and commit $short"
slot_ok=0
for ((attempt=1; attempt<=health_retries; attempt++)); do
  if curl -fsS --max-time 6 "$ready_url" >/dev/null 2>&1 &&
     curl -fsS --max-time 6 "$health_url" 2>/dev/null |
     node -e 'let b="";process.stdin.on("data",c=>b+=c).on("end",()=>{try{const j=JSON.parse(b);process.exit(j.commit===process.argv[1]?0:1)}catch{process.exit(1)}})' "$ref"
  then
    slot_ok=1
    break
  fi
  sleep 2
done
if [ "$slot_ok" -ne 1 ]; then
  log "diagnostic snapshot for failed slot indnet-backend@$next_slot:"
  curl -sS --max-time 4 -i "$ready_url" 2>&1 | sed -E 's/(Bearer |TOKEN=|SECRET=|PASSWORD=|API_KEY=)[^[:space:]"]+/\1[REDACTED]/gi' | head -n 20 || true
  curl -sS --max-time 4 -i "$health_url" 2>&1 | sed -E 's/(Bearer |TOKEN=|SECRET=|PASSWORD=|API_KEY=)[^[:space:]"]+/\1[REDACTED]/gi' | head -n 20 || true
  sudo -n systemctl status "indnet-backend@$next_slot" --no-pager -l 2>&1 | sed -E 's/(Bearer |TOKEN=|SECRET=|PASSWORD=|API_KEY=)[^[:space:]"]+/\1[REDACTED]/gi' | tail -n 25 || true
  sudo -n journalctl -u "indnet-backend@$next_slot" -n 80 --no-pager 2>&1 | sed -E 's/(Bearer |TOKEN=|SECRET=|PASSWORD=|API_KEY=)[^[:space:]"]+/\1[REDACTED]/gi' || true
  fail "slot '$next_slot' did not become healthy with commit $short after $health_retries probes"
fi

# Extra stability check (confirm slot stays healthy before cutting traffic).
sleep 1
curl -fsS --max-time 6 "$ready_url" >/dev/null 2>&1 ||
  fail "slot '$next_slot' failed stability check before cutover"

# Atomically switch nginx upstream and reload gracefully (zero downtime!).
upstream_bak="$(mktemp /tmp/indnet-upstream.bak.XXXXXX)"
if sudo -n test -f "$UPSTREAM_CONF"; then
  sudo -n cp -f "$UPSTREAM_CONF" "$upstream_bak"
fi
upstream_tmp="$(mktemp /tmp/indnet-upstream.new.XXXXXX)"
cat > "$upstream_tmp" <<NGINX
upstream indnet_backend {
    server 127.0.0.1:$next_port max_fails=0;
    keepalive 32;
}
NGINX
chmod 644 "$upstream_tmp"
switched_nginx=1
sudo -n mv -f "$upstream_tmp" "$UPSTREAM_CONF"
sudo -n nginx -t || fail 'nginx configuration test failed after upstream update'
sudo -n systemctl reload nginx || fail 'nginx reload failed'

# Update current symlink and active-slot state atomically.
state_touched=1
ln -sfn "$next_dir" "$CURRENT_LINK.tmp"
mv -Tf "$CURRENT_LINK.tmp" "$CURRENT_LINK"
printf '%s\n' "$next_slot" > "$SHARED_DIR/active-slot.tmp"
mv -f "$SHARED_DIR/active-slot.tmp" "$SHARED_DIR/active-slot"
sudo -n systemctl enable "indnet-backend@$next_slot" >/dev/null 2>&1 || true

# Mark healthy so trap won't roll back the live slot.
healthy=1

for timer in indnet-backup.timer indnet-files-backup.timer indnet-recovery-audit.timer indnet-recovery-point.timer; do
  sudo -n systemctl enable --now "$timer" || fail "$timer could not be enabled; new slot is live, check systemd"
done

# Drain in-flight HTTP/WS connections on the previous instance before stopping it.
if [ "$drain_seconds" -gt 0 ]; then
  log "draining old instance for ${drain_seconds}s"
  sleep "$drain_seconds"
fi

# Stop and disable the old instance.
if [ "$is_legacy" -eq 1 ]; then
  log "stopping legacy service $LEGACY_SERVICE"
  sudo -n systemctl stop "$LEGACY_SERVICE" >/dev/null 2>&1 || true
  sudo -n systemctl disable "$LEGACY_SERVICE" >/dev/null 2>&1 || true
else
  log "stopping previous slot indnet-backend@$prev_slot"
  sudo -n systemctl stop "indnet-backend@$prev_slot" >/dev/null 2>&1 || true
  sudo -n systemctl disable "indnet-backend@$prev_slot" >/dev/null 2>&1 || true
fi

# Clean old release and all leftover rollback junk so VM only holds clean latest version.
log 'cleaning old release and temporary rollback artifacts'
if [ -n "$prev_slot" ] && [ -d "$RELEASES_DIR/$prev_slot" ]; then
  sudo -n rm -rf -- "$RELEASES_DIR/$prev_slot"
fi
if [ "$is_legacy" -eq 1 ] && [ -d "$LEGACY_APP_DIR" ]; then
  sudo -n rm -rf -- "$LEGACY_APP_DIR"
fi
sudo -n rm -f -- "$OPT_DIR"/backend-rollback-*.tar.gz 2>/dev/null || true
sudo -n rm -rf -- "$OPT_DIR/backups" 2>/dev/null || true

log "zero-downtime deploy complete: v$version ($short) live on slot '$next_slot' (port $next_port)"
