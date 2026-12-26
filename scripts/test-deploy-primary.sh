#!/usr/bin/env bash
set -euo pipefail
deploy="$(realpath "$1")"
scratch="$(mktemp -d)"
trap 'rm -rf -- "$scratch"' EXIT

mkdir -p "$scratch/bin" "$scratch/artifact/dist" "$scratch/artifact/scripts"
export REAL_MV="$(command -v mv)"
export PATH="$scratch/bin:$PATH"

cat > "$scratch/bin/npm" <<'SH'
#!/usr/bin/env bash
set -e
printf '%s\n' "$*" >> "$DEPLOY_LOG"
if [ "$1" = ci ]; then
  [ "$SCENARIO" != npm_fail ] || exit 1
  mkdir -p node_modules
  printf 'new dependencies\n' > node_modules/version
fi
SH
cat > "$scratch/bin/curl" <<'SH'
#!/usr/bin/env bash
if [[ "$*" == *'/healthz' ]]; then
  printf '{"commit":"%s"}' "$PROBE_COMMIT"
else
  printf '{"status":"ready"}'
fi
SH
cat > "$scratch/bin/sudo" <<'SH'
#!/usr/bin/env bash
printf '%s\n' "$*" >> "$DEPLOY_LOG"
if [[ "$1" = "-n" ]]; then shift; fi
case "$1" in
  nginx)
    [ "$SCENARIO" != rollback_fail ] || exit 1
    if [ "$SCENARIO" = nginx_fail ] && [ ! -f "$OPT_DIR/nginx-failed" ]; then
      touch "$OPT_DIR/nginx-failed"
      exit 1
    fi
    ;;
  mv|cp|rm|install|test)
    "$@"
    ;;
  systemctl)
    ;;
  -u)
    if [ "$SCENARIO" = backup_fail ]; then exit 1; fi
    ;;
esac
SH
cat > "$scratch/bin/mv" <<'SH'
#!/usr/bin/env bash
if [ "$SCENARIO" = state_fail ] && [[ "$*" == *active-slot.tmp* ]] && [ ! -f "$OPT_DIR/state-failed" ]; then
  touch "$OPT_DIR/state-failed"
  exit 1
fi
exec "$REAL_MV" "$@"
SH
printf '#!/usr/bin/env bash\nexit 0\n' > "$scratch/bin/sleep"
if ! command -v flock >/dev/null; then
  printf '#!/usr/bin/env bash\nexit 0\n' > "$scratch/bin/flock"
fi
chmod +x "$scratch/bin/"*

# Build fake release artifact.
printf 'new code\n' > "$scratch/artifact/dist/main.js"
printf '{"name":"backend","version":"2.0.0"}\n' > "$scratch/artifact/package.json"
printf '{"name":"backend","version":"2.0.0","lockfileVersion":3}\n' > "$scratch/artifact/package-lock.json"
cat > "$scratch/artifact/scripts/check-production-config.cjs" <<'JS'
if (process.env.SCENARIO === 'config_fail') process.exit(1);
console.log(process.argv.includes('--local-backup-target') ? 'indnet_test' : 'configuration valid');
JS
printf '#!/usr/bin/env bash\nexit 0\n' > "$scratch/artifact/scripts/backup-db.sh"
for file in backup-files.py run-file-backup.sh audit-recovery.py restore-drill.sh recovery-point.py; do
  printf '#!/usr/bin/env bash\nexit 0\n' > "$scratch/artifact/scripts/$file"
done
mkdir -p "$scratch/artifact/scripts/systemd"
for unit in indnet-backup.service indnet-backup.timer indnet-files-backup.service \
  indnet-files-backup.timer indnet-recovery-audit.service indnet-recovery-audit.timer \
  indnet-recovery-point.service indnet-recovery-point.timer; do
  printf '[Unit]\nDescription=Test fixture\n' > "$scratch/artifact/scripts/systemd/$unit"
done
tar -czf "$scratch/release.tgz" -C "$scratch/artifact" dist package.json package-lock.json scripts
sha="$(sha256sum "$scratch/release.tgz" | cut -d' ' -f1)"
tar -czf "$scratch/no-backup.tgz" -C "$scratch/artifact" dist package.json package-lock.json scripts/check-production-config.cjs
tar -czf "$scratch/no-config.tgz" -C "$scratch/artifact" dist package.json package-lock.json scripts/backup-db.sh
commit="1111111111111111111111111111111111111111"

for SCENARIO in ${DEPLOY_TEST_SCENARIOS:-legacy_migration blue_to_green green_to_blue bad_checksum wrong_commit config_fail npm_fail nginx_fail backup_fail missing_backup missing_config state_fail rollback_fail}; do
  export SCENARIO
  export OPT_DIR="$scratch/$SCENARIO/opt"
  export RELEASES_DIR="$OPT_DIR/releases"
  export SHARED_DIR="$OPT_DIR/shared"
  export LEGACY_APP_DIR="$OPT_DIR/backend"
  export CURRENT_LINK="$OPT_DIR/current"
  export UPSTREAM_CONF="$scratch/$SCENARIO/indnet-upstream.conf"
  export SCRIPTS_DIR="$OPT_DIR/scripts"
  export SYSTEMD_DIR="$OPT_DIR/systemd"
  mkdir -p "$SYSTEMD_DIR"
  export LOCK_FILE="$scratch/$SCENARIO/deploy.lock"
  export DEPLOY_LOG="$scratch/$SCENARIO/log"
  export PROBE_COMMIT="$commit"
  mkdir -p "$OPT_DIR"
  touch "$DEPLOY_LOG"

  if [ "$SCENARIO" = "legacy_migration" ]; then
    mkdir -p "$LEGACY_APP_DIR/uploads" "$LEGACY_APP_DIR/storage" "$OPT_DIR/backups/rollback-old"
    printf 'legacy env\n' > "$LEGACY_APP_DIR/.env"
    printf 'user file\n' > "$LEGACY_APP_DIR/uploads/keep.txt"
    printf 'junk' > "$OPT_DIR/backend-rollback-20261102.tar.gz"
    printf 'upstream indnet_backend { server 127.0.0.1:3001; }\n' > "$UPSTREAM_CONF"
  else
    active="blue"
    port="3001"
    if [ "$SCENARIO" = "green_to_blue" ]; then active="green"; port="3002"; fi
    mkdir -p "$RELEASES_DIR/$active/dist" "$SHARED_DIR/uploads" "$SHARED_DIR/storage" "$SHARED_DIR/private-storage"
    printf 'old code\n' > "$RELEASES_DIR/$active/dist/main.js"
    printf 'prod env\n' > "$SHARED_DIR/.env"
    printf 'user file\n' > "$SHARED_DIR/uploads/keep.txt"
    printf '%s\n' "$active" > "$SHARED_DIR/active-slot"
    ln -sfn "$RELEASES_DIR/$active" "$CURRENT_LINK"
    printf 'upstream indnet_backend { server 127.0.0.1:%s; }\n' "$port" > "$UPSTREAM_CONF"
  fi

  artifact_hash="$sha"
  release="$scratch/release.tgz"
  if [ "$SCENARIO" = missing_backup ]; then release="$scratch/no-backup.tgz"; fi
  if [ "$SCENARIO" = missing_config ]; then release="$scratch/no-config.tgz"; fi
  if [ "$release" != "$scratch/release.tgz" ]; then artifact_hash="$(sha256sum "$release" | cut -d' ' -f1)"; fi
  if [ "$SCENARIO" = "bad_checksum" ]; then printf -v artifact_hash '%064d' 0; fi
  if [ "$SCENARIO" = "wrong_commit" ]; then PROBE_COMMIT="2222222222222222222222222222222222222222"; fi

  status=0
  bash "$deploy" \
    --ref "$commit" \
    --version "2.0.0" \
    --artifact "$release" \
    --artifact-sha256 "$artifact_hash" \
    --health-retries 1 \
    --drain-seconds 0 >"$scratch/$SCENARIO/output" 2>&1 || status=$?
  cat "$scratch/$SCENARIO/output"

  case "$SCENARIO" in
    legacy_migration)
      [ "$status" -eq 0 ]
      [ "$(cat "$SHARED_DIR/active-slot")" = "green" ]
      grep -q '127.0.0.1:3002' "$UPSTREAM_CONF"
      grep -q 'new code' "$CURRENT_LINK/dist/main.js"
      grep -q 'user file' "$SHARED_DIR/uploads/keep.txt"
      grep -q 'legacy env' "$SHARED_DIR/.env"
      [ ! -d "$LEGACY_APP_DIR" ]
      [ ! -d "$OPT_DIR/backups" ]
      [ ! -f "$OPT_DIR/backend-rollback-20261102.tar.gz" ]
      grep -q 'systemctl stop indnet-backend' "$DEPLOY_LOG"
      ;;
    blue_to_green)
      [ "$status" -eq 0 ]
      [ "$(cat "$SHARED_DIR/active-slot")" = "green" ]
      grep -q '127.0.0.1:3002' "$UPSTREAM_CONF"
      [ ! -d "$RELEASES_DIR/blue" ]
      [ -d "$RELEASES_DIR/green" ]
      grep -q 'new code' "$CURRENT_LINK/dist/main.js"
      grep -q 'systemctl reload nginx' "$DEPLOY_LOG"
      grep -q 'systemctl stop indnet-backend@blue' "$DEPLOY_LOG"
      ;;
    green_to_blue)
      [ "$status" -eq 0 ]
      [ "$(cat "$SHARED_DIR/active-slot")" = "blue" ]
      grep -q '127.0.0.1:3001' "$UPSTREAM_CONF"
      [ ! -d "$RELEASES_DIR/green" ]
      [ -d "$RELEASES_DIR/blue" ]
      grep -q 'new code' "$CURRENT_LINK/dist/main.js"
      ;;
    wrong_commit|nginx_fail|state_fail)
      [ "$status" -ne 0 ]
      [ "$(cat "$SHARED_DIR/active-slot")" = "blue" ]
      grep -q '127.0.0.1:3001' "$UPSTREAM_CONF"
      grep -q 'old code' "$CURRENT_LINK/dist/main.js"
      [ ! -d "$RELEASES_DIR/green" ]
      grep -q 'systemctl stop indnet-backend@green' "$DEPLOY_LOG"
      ;;
    rollback_fail)
      [ "$status" -ne 0 ]
      [ "$(cat "$SHARED_DIR/active-slot")" = "blue" ]
      [ -d "$RELEASES_DIR/green" ]
      ! grep -q 'systemctl stop indnet-backend@green' "$DEPLOY_LOG"
      ;;
    *)
      [ "$status" -ne 0 ]
      [ "$(cat "$SHARED_DIR/active-slot")" = "blue" ]
      grep -q '127.0.0.1:3001' "$UPSTREAM_CONF"
      grep -q 'old code' "$CURRENT_LINK/dist/main.js"
      ! grep -q 'systemctl reload nginx' "$DEPLOY_LOG"
      ;;
  esac
  [ -z "$(find "$RELEASES_DIR" -maxdepth 1 -name '.stage.*' -print -quit 2>/dev/null || true)" ]
  printf 'PASS deployment %s\n' "$SCENARIO"
done
