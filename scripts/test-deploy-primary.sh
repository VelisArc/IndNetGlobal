#!/usr/bin/env bash
set -euo pipefail
deploy="$(realpath "$1")"
scratch="$(mktemp -d)"
trap 'rm -rf -- "$scratch"' EXIT

mkdir -p "$scratch/bin" "$scratch/source/backend/src" "$scratch/source/scripts"
export PATH="$scratch/bin:$PATH"
export SOURCE_DIR="$scratch/source"

cat > "$scratch/bin/npm" <<'SH'
#!/usr/bin/env bash
set -e
printf '%s\n' "$*" >> "$DEPLOY_LOG"
if [ "$1" = ci ]; then
  [ "$SCENARIO" != npm_fail ] || exit 1
  mkdir -p node_modules
  printf 'new dependencies\n' > node_modules/version
elif [ "$1" = run ]; then
  mkdir -p dist
  printf 'new code\n' > dist/main.js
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
if [[ "$*" == *'env DB_NAME='* && "$SCENARIO" = backup_fail ]]; then exit 1; fi
SH
printf '#!/usr/bin/env bash\nexit 0\n' > "$scratch/bin/sleep"
# Git for Windows lacks flock. CI and the production host use the native lock.
if ! command -v flock >/dev/null; then
  printf '#!/usr/bin/env bash\nexit 0\n' > "$scratch/bin/flock"
fi
chmod +x "$scratch/bin/"*

cat > "$SOURCE_DIR/scripts/check-production-config.cjs" <<'JS'
if (process.env.SCENARIO === 'config_fail') process.exit(1);
console.log(process.argv.includes('--local-backup-target') ? 'indnet_test' : 'configuration valid');
JS
printf '#!/usr/bin/env bash\nexit 0\n' > "$SOURCE_DIR/scripts/backup-db.sh"
printf 'new source\n' > "$SOURCE_DIR/backend/src/new.ts"
printf '{}\n' > "$SOURCE_DIR/backend/package.json"
printf 'new lockfile\n' > "$SOURCE_DIR/backend/package-lock.json"
git -C "$SOURCE_DIR" init -q -b main
git -C "$SOURCE_DIR" add .
git -C "$SOURCE_DIR" -c user.email=test@example.test -c user.name=Test commit -qm staged
git -C "$SOURCE_DIR" remote add origin "$SOURCE_DIR"
commit="$(git -C "$SOURCE_DIR" rev-parse HEAD)"
mkdir -p "$scratch/artifact/dist"
printf 'new code\n' > "$scratch/artifact/dist/main.js"
tar -czf "$scratch/release.tgz" -C "$scratch/artifact" dist
sha="$(sha256sum "$scratch/release.tgz" | cut -d' ' -f1)"

for SCENARIO in success artifact bad_checksum wrong_commit config_fail backup_fail npm_fail; do
  export SCENARIO APP_DIR="$scratch/$SCENARIO/app" BACKUP_DIR="$scratch/$SCENARIO/rollback"
  export DEPLOY_LOG="$scratch/$SCENARIO/log" PROBE_COMMIT="$commit"
  mkdir -p "$APP_DIR"/{dist,src,node_modules,uploads}
  printf 'old code\n' > "$APP_DIR/dist/main.js"
  printf 'old source\n' > "$APP_DIR/src/old.ts"
  printf 'old dependencies\n' > "$APP_DIR/node_modules/version"
  printf 'old lockfile\n' > "$APP_DIR/package-lock.json"
  printf 'test-only environment\n' > "$APP_DIR/.env"
  printf 'user file\n' > "$APP_DIR/uploads/keep.txt"
  touch "$DEPLOY_LOG"
  flags=(--health-retries 1)
  if [ "$SCENARIO" = wrong_commit ]; then PROBE_COMMIT=wrong; fi
  if [[ "$SCENARIO" = artifact || "$SCENARIO" = bad_checksum ]]; then
    artifact_hash="$sha"
    if [ "$SCENARIO" = bad_checksum ]; then printf -v artifact_hash '%064d' 0; fi
    flags+=(--ref "$commit" --artifact "$scratch/release.tgz" --artifact-sha256 "$artifact_hash")
  fi
  status=0
  bash "$deploy" "${flags[@]}" >"$scratch/$SCENARIO/output" 2>&1 || status=$?
  cat "$scratch/$SCENARIO/output"
  case "$SCENARIO" in
    success|artifact)
      [ "$status" -eq 0 ]
      grep -q 'new code' "$APP_DIR/dist/main.js"
      grep -q 'new dependencies' "$APP_DIR/node_modules/version"
      find "$BACKUP_DIR" -path '*/node_modules/version' -exec grep -q 'old dependencies' {} \; -print | grep -q .
      if [ "$SCENARIO" = artifact ]; then ! grep -q 'run build' "$DEPLOY_LOG"; fi
      ;;
    wrong_commit)
      [ "$status" -ne 0 ]
      grep -q 'old code' "$APP_DIR/dist/main.js"
      grep -q 'old dependencies' "$APP_DIR/node_modules/version"
      [ "$(grep -c '^ci ' "$DEPLOY_LOG")" -eq 1 ]
      [ "$(grep -c 'systemctl start' "$DEPLOY_LOG")" -eq 2 ]
      [ -f "$APP_DIR/src/old.ts" ] && [ ! -f "$APP_DIR/src/new.ts" ]
      ;;
    *)
      [ "$status" -ne 0 ]
      grep -q 'old code' "$APP_DIR/dist/main.js"
      grep -q 'old dependencies' "$APP_DIR/node_modules/version"
      ! grep -q 'systemctl ' "$DEPLOY_LOG"
      ;;
  esac
  grep -q 'test-only environment' "$APP_DIR/.env"
  grep -q 'user file' "$APP_DIR/uploads/keep.txt"
  [ -z "$(find "$BACKUP_DIR" -maxdepth 1 -name '.stage.*' -print -quit)" ]
  printf 'PASS deployment %s\n' "$SCENARIO"
done
