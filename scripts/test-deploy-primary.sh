#!/usr/bin/env bash
set -euo pipefail
DEPLOY_SCRIPT="$(realpath "$1")"
task_dir="$(mktemp -d)"
trap 'rm -rf "$task_dir"' EXIT
mkdir -p "$task_dir/bin"
cat > "$task_dir/bin/git" <<'SH'
#!/bin/bash
case "$*" in
  *'rev-parse --short'*) echo abc1234;;
  *'rev-parse --abbrev-ref'*) echo HEAD;;
  *'rev-parse HEAD'*) echo abc123456789;;
esac
SH
cat > "$task_dir/bin/npm" <<'SH'
#!/bin/bash
echo "$PWD $*" >> "$TEST_LOG"
if [ "${1:-}" = run ]; then mkdir -p dist; echo NEW > dist/main.js; fi
SH
cat > "$task_dir/bin/curl" <<'SH'
#!/bin/bash
if [[ "$*" == *healthz* ]]; then printf '{"commit":"%s"}' "$TEST_COMMIT"; else echo '{"status":"ready"}'; fi
SH
cat > "$task_dir/bin/sudo" <<'SH'
#!/bin/bash
echo "$*" >> "$TEST_LOG"
if [[ "$*" == *backup-db.sh* && "${TEST_BACKUP_FAIL:-0}" = 1 ]]; then exit 1; fi
SH
printf '#!/bin/bash\nexit 0\n' > "$task_dir/bin/sleep"
chmod +x "$task_dir/bin/"*
export PATH="$task_dir/bin:$PATH"
for scenario in success mismatch configfail backupfail; do
  export SOURCE_DIR="$task_dir/$scenario/source" APP_DIR="$task_dir/$scenario/app" BACKUP_DIR="$task_dir/$scenario/backups" TEST_LOG="$task_dir/$scenario/log"
  mkdir -p "$SOURCE_DIR/.git" "$SOURCE_DIR/backend/src" "$APP_DIR/dist" "$APP_DIR/src" "$APP_DIR/node_modules"
  mkdir -p "$SOURCE_DIR/scripts"
  cat > "$SOURCE_DIR/scripts/check-production-config.cjs" <<'JS'
if (process.env.TEST_CONFIG_FAIL === '1') process.exit(1);
console.log(process.argv.includes('--local-backup-target') ? 'indnetglobal' : 'configuration passed');
JS
  echo OLD > "$APP_DIR/dist/main.js"
  echo OLD > "$APP_DIR/src/old.ts"
  echo NEW > "$SOURCE_DIR/backend/src/new.ts"
  echo '{}' > "$SOURCE_DIR/backend/package.json"
  echo NEW > "$SOURCE_DIR/backend/package-lock.json"
  echo OLD > "$APP_DIR/package-lock.json"
  echo '{}' > "$APP_DIR/package.json"
  export TEST_COMMIT=abc123456789
  export TEST_CONFIG_FAIL=0 TEST_BACKUP_FAIL=0
  [ "$scenario" != mismatch ] || export TEST_COMMIT=oldcommit
  [ "$scenario" != configfail ] || export TEST_CONFIG_FAIL=1
  [ "$scenario" != backupfail ] || export TEST_BACKUP_FAIL=1
  if bash "$DEPLOY_SCRIPT" --health-retries 1 > "$task_dir/$scenario/output" 2>&1; then status=0; else status=$?; fi
  cat "$task_dir/$scenario/output"
  if [ "$scenario" = success ]; then
    [ "$status" = 0 ] && grep -q NEW "$APP_DIR/dist/main.js"
    grep -q 'ci --omit=dev' "$TEST_LOG"
  elif [ "$scenario" = mismatch ]; then
    [ "$status" != 0 ] && grep -q OLD "$APP_DIR/dist/main.js"
    [ -f "$APP_DIR/src/old.ts" ] && [ ! -f "$APP_DIR/src/new.ts" ]
    grep -q OLD "$APP_DIR/package-lock.json"
    [ "$(grep -c 'systemctl restart' "$TEST_LOG")" = 2 ]
  else
    [ "$status" != 0 ] && grep -q OLD "$APP_DIR/dist/main.js"
    [ "$(grep -c 'systemctl restart' "$TEST_LOG" || true)" = 0 ]
  fi
  echo "PASS deployment $scenario"
done
