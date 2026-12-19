# Operations Runbook

## Environments

| Layer | Production |
| --- | --- |
| Frontend | Cloudflare Worker `indnetglobal-frontend` (OpenNext, Next.js 15) |
| API | NestJS on OCI VM (`155.248.242.149`), blue/green systemd units `indnet-backend@blue` (3001) & `indnet-backend@green` (3002) |
| Reverse proxy | nginx, TLS 443, `api.indnet.in`, `api.indnetglobal.com` (`/etc/nginx/indnet-upstream.conf`) |
| Database | PostgreSQL 18 on OCI VM, database `indnetglobal` |
| Cache/realtime | Redis on OCI VM |
| DNS/WAF | Cloudflare zones (`indnet.in`, `indnetglobal.com`), SSL Full, Always Use HTTPS |

Health probe:
- API: `GET https://api.indnet.in/api/v1/health` (also `https://api.indnetglobal.com/api/v1/health`)
- Readiness check: `GET https://api.indnet.in/readyz`

Both the API and the public site domains answer the same JSON on `/health`,
`/healthz`, `/ready` and `/readyz` (the site proxies them to the API). `/metrics`
is intentionally absent from OpenAPI and returns 404 unless
`METRICS_ENABLED=true` (or `METRICS_TOKEN` is set); it is a monitoring surface,
not a partner API route. Health and metrics routes are throttle-exempt, which is
why they do not carry `X-RateLimit-*` headers; every other response does.

## Automated Deploy (Frontend & Backend)

Push to `main`. `.github/workflows/ci.yml` automatically:

1. Runs backend unit tests, e2e tests, PostgreSQL 18 integration checks, production dependency audit, and deployment regression tests.
2. Runs frontend typecheck, session/proxy regression tests, dependency audit, and builds the OpenNext Cloudflare Worker.
3. Packages the compiled backend release and executes a **zero-downtime blue/green cutover** on the OCI VM via `scripts/deploy-primary.sh` (starting the new slot on the standby port, verifying `/readyz` + `/healthz` commit SHA, gracefully reloading nginx, draining in-flight requests, stopping and deleting the old slot with zero leftover junk files).
4. Deploys the Cloudflare Worker (`indnetglobal-frontend`) and runs `scripts/uptime-check.mjs` against all live endpoints.

```bash
git push origin main
```

Verify after the workflow finishes:

```bash
node scripts/uptime-check.mjs
curl -fsS https://api.indnet.in/healthz
```

Migrations run at boot when `DB_MIGRATIONS_RUN=true`. Never set `DB_SYNCHRONIZE=true` in production.

## Environment and secrets

- Secrets live only in `.env` on the VM and in Cloudflare project settings. They
  are never committed; `.env.example` documents the required keys.
- Never set `PORT` in Render/Worker config for the frontend. The API port comes
  from the service environment.
- Rotate a token immediately if it appears in chat, logs or a commit.
- Both apexes and `www` variants must stay in `FRONTEND_URLS` and CORS.
- OAuth client redirect URIs point at `https://api.indnet.in/api/v1/auth/oauth/<provider>/callback`;
  the frontend origin travels in the signed state.

## DNS and TLS

- Cloudflare zones: `indnet.in` and `indnetglobal.com`, SSL mode Full.
- Always Use HTTPS is on for both zones; plain HTTP answers 301 on the same host.
- Apex and `www` are proxied Worker routes. `api` points at the VM.
- Do not add a redirect between the two apexes.

## Rollback

- **Frontend:** redeploy the previous commit (Workers keeps deployment history),
  or push a revert commit to `main`.
- **Backend:** push a revert commit to `main` (or trigger `workflow_dispatch` on a
  previous commit). GitHub Actions builds and performs a zero-downtime blue/green
  switch back cleanly. Do not roll back a migration that already changed data
  without a plan.

## QA and deep verification

```bash
node qa/run.mjs                 # full suite, cleans up over SSH
node qa/run.mjs --suite=01      # API-key suite
node qa/run.mjs --no-cleanup    # keep fixtures for debugging
```

Credentials come from `.qa.env` (untracked). The runner creates `QA-…` fixtures,
writes `qa/reports/<timestamp>/`, and applies `cleanup.sql` when SSH credentials
are configured. Run the suite twice with the two company keys swapped so both
workspaces are covered. Delete `qa/reports/` after a verification cycle and
confirm the database has no `QA-%` rows before leaving the environment.

## Monitoring checklist

- `/api/v1/health` 200 and database status healthy.
- `systemctl is-active indnet-backend nginx`.
- Redis reachable; Socket.IO clients receiving events.
- Disk usage on the VM (uploads, PostgreSQL, logs).
- Cloudflare Worker error rate and build status.
- Both sitemaps readable, public pages 200, private pages noindexed.

## Uptime and restore checks

```bash
node scripts/uptime-check.mjs                  # API, both apexes, sitemap, reviews route
node scripts/uptime-check.mjs https://api.indnet.in/api/v1/health
sudo bash /opt/indnetglobal/scripts/restore-drill.sh
```

`uptime-check.mjs` exits non-zero on any failed probe, so a cron or external
monitor can alert on it. The restore drill restores the newest dump into
`indnet_restore_check`, verifies at least 50 tables and drops the database.

## Order disputes

Buyers and sellers can raise an order-linked dispute from
`/workspace/disputes` (or the order card in My Purchases). The case keeps an
immutable order snapshot, a threaded conversation, seller-proposed resolution,
buyer acceptance and an escalation path. Platform staff resolve cases from
`/admin/disputes`; every action is audited and both parties receive an in-app
notification.

