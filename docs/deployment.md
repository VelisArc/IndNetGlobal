# Production deployment

The production release pipeline is [`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml).
It builds and validates once, then deploys two independent targets:

| Target | Technology | Public URL |
| --- | --- | --- |
| Frontend | OpenNext **Worker** (`frontend/worker.wrangler.jsonc`) | `https://indnet.in` |
| Backend | NestJS on the primary VM (systemd) | `https://api.indnet.in` |

## Why a Worker, not Cloudflare Pages

`indnet.in` is served by the Cloudflare Worker `indnetglobal-frontend`
(`main: .open-next/worker.js`) with `indnetglobal.com/*` routes and the
`indnet.in` / `www.indnet.in` custom domains. Deploying only
`.open-next/assets` with `wrangler pages deploy` creates a *static* Pages
project and silently drops server-rendered routes and API handlers. Always
deploy with:

```bash
cd frontend
npm ci
npx opennextjs-cloudflare deploy --config worker.wrangler.jsonc
```

## Required GitHub secrets

| Secret | Purpose |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | Worker deploy permission |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare account |
| `SSH_PRIVATE_KEY` | VM access for the backend release |
| `VM_HOST`, `VM_USER` | VM address and account |
| `APP_DIR` | Runtime directory (default `/opt/indnetglobal/backend`) |
| `SOURCE_DIR` | Staging directory (default `/home/ubuntu/build`) |
| `SERVICE` | systemd unit (default `indnet-backend`) |
| `HEALTH_URL`, `RELEASE_URL` | Local readiness/release probes |
| `BACKUP_DIR`, `DB_BACKUP_DIR` | Rollback and database snapshot locations |

Tokens must be configured as **GitHub secrets**. Never place them in
`.env.deploy`, in a workflow file, or in a commit. `.env.deploy*` is now
gitignored as a safety net.

## Triggering a release

- Every push to `main` deploys both targets **that have credentials configured**.
- Manual: **Actions → Production Deploy → Run workflow**, then choose
  `all`, `frontend` or `backend` and an optional ref.

The `preflight` job checks for the required secrets and skips a target with an
explanatory log line instead of failing the workflow when its secrets are not
yet installed. `concurrency.production-deploy` with
`cancel-in-progress: false` ensures releases are serialized and are never
cancelled halfway through a VM swap.

## Backend release contract

1. Build job stamps `backend/build-info.json` with the commit SHA. The VM has
   no `.git` directory, so this file — not `git rev-parse` — is the release
   identity.
2. The release tarball contains `backend/` plus the repository-root
   `scripts/` copied to `<stage>/scripts/`. Without this, the VM's
   `check-production-config.cjs` and `backup-db.sh` preflight cannot run.
3. The VM validates production config, takes a database snapshot, archives
   the current runtime into `$BACKUP_DIR/rollback-<timestamp>`, swaps
   `dist`/`src`/`templates`, restarts the service and polls `HEALTH_URL`
   until `RELEASE_URL` reports the expected commit.
4. A failed health gate leaves the rollback archive in place but does not
   automatically restore it. Restore manually from the reported path.

The VM account needs passwordless `sudo` for `systemctl`, `install` and the
`postgres` backup step.
