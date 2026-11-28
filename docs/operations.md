# Operations Runbook

## Environments

| Layer | Production (Primary) | Production (Secondary / Disaster Recovery) |
| --- | --- | --- |
| Frontend | Cloudflare Worker `indnetglobal-frontend` (OpenNext, Next.js 15) | Cloudflare Worker `indnetglobal-frontend` |
| API | NestJS on OCI VM (155.248.242.149), unit `indnet-backend` | NestJS on AWS EC2 (54.242.49.246), unit `indnet-backend` |
| Reverse proxy | nginx, TLS 443, `api.indnet.in`, `api.indnetglobal.com` | nginx, TLS 443, `api2-54-242-49-246.nip.io` |
| Database | PostgreSQL 18 on OCI VM, database `indnetglobal` | Central PostgreSQL on OCI VM via secure connection |
| Cache/realtime | Redis on OCI VM | Redis on OCI VM |
| DNS/WAF | Cloudflare zones, SSL Full, Always Use HTTPS | Cloudflare / Let's Encrypt automated TLS |

Health probe:
- Primary: `GET https://api.indnet.in/api/v1/health` (also `https://api.indnetglobal.com/api/v1/health`)
- Secondary: `GET https://api2-54-242-49-246.nip.io/api/v1/health`
- Readiness check: `GET https://api.indnet.in/readyz` & `https://api2-54-242-49-246.nip.io/readyz`

Both the API and the public site domains answer the same JSON on `/health`,
`/healthz`, `/ready` and `/readyz` (the site proxies them to the API). `/metrics`
is intentionally absent from OpenAPI and returns 404 unless
`METRICS_ENABLED=true` (or `METRICS_TOKEN` is set); it is a monitoring surface,
not a partner API route. Health and metrics routes are throttle-exempt, which is
why they do not carry `X-RateLimit-*` headers; every other response does.

## Frontend deploy

Push to `main`. Cloudflare Workers builds and deploys automatically.

```bash
git push origin main
```

Verify after the build completes:

```bash
curl -s -o /dev/null -w "%{http_code}\n" https://indnet.in/
curl -s -o /dev/null -w "%{http_code}\n" https://indnetglobal.com/
curl -s https://indnet.in/sitemap.xml | grep -c "<loc>"
curl -s https://indnetglobal.com/sitemap.xml | grep -c "<loc>"
```

The sitemap count should stay in sync across hosts, and a code change is live
only when its markup or chunk appears in the served HTML.

## Backend deploy

1. Build from the exact commit being deployed, in a clean worktree:

```bash
cd backend
NODE_OPTIONS=--max-old-space-size=4096 npx nest build
```

2. Package the build and sources without tests:

```bash
tar --exclude='*.spec.ts' --exclude='test' -czf /tmp/indnet-backend.tgz \
  -C backend src dist package.json
scp -i <key> /tmp/indnet-backend.tgz ubuntu@<vm>:/tmp/
```

3. On the VM, keep one rollback tarball, then extract and restart:

```bash
sudo tar -czf /opt/indnetglobal/backups/backend-rollback.tgz \
  -C /opt/indnetglobal/backend src dist package.json
sudo chown -R ubuntu:ubuntu /opt/indnetglobal/backend
sudo tar -xzf /tmp/indnet-backend.tgz -C /opt/indnetglobal/backend
sudo chown -R ubuntu:ubuntu /opt/indnetglobal/backend
sudo find /opt/indnetglobal/backend/src /opt/indnetglobal/backend/dist \
  -name '*.spec.*' -delete
sudo systemctl restart indnet-backend
rm -f /tmp/indnet-backend.tgz
```

Keep a single `backend-rollback.tgz`. Old `backend.bak.*` trees and dated
snapshots are not needed once the new build passes health checks; remove them
so `/opt` stays small.

4. Wait for startup (a 502 for a few seconds is normal) and verify:

```bash
curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:3001/api/v1/health
systemctl is-active indnet-backend nginx
```

Migrations run at boot when `DB_MIGRATIONS_RUN=true`. Never set
`DB_SYNCHRONIZE=true` in production.

## Environment and secrets

- Secrets live only in `.env` on the VM and in Cloudflare project settings. They
  are never committed; `.env.example` documents the required keys.
- Never set `PORT` in Render/Worker config for the frontend. The API port comes
  from the service environment.
- Rotate a token immediately if it appears in chat, logs or a commit.
- Both apexes and `www` variants must stay in `FRONTEND_URLS` and CORS.
- OAuth client redirect URIs point at `https://api.indnet.in/api/v1/auth/oauth/<provider>/callback`;
  the frontend origin travels in the signed state.
- Tenant custom domains are not routed until their ownership TXT record verifies.
  Set `PLATFORM_CUSTOM_DOMAIN_TARGET` to the real DNS CNAME destination to include
  a routing record in tenant setup; without it, the API returns only the TXT
  ownership record and does not advertise a placeholder host.

## DNS and TLS

- Cloudflare zones: `indnet.in` and `indnetglobal.com`, SSL mode Full.
- Always Use HTTPS is on for both zones; plain HTTP answers 301 on the same host.
- Apex and `www` are proxied Worker routes. `api` points at the VM.
- Do not add a redirect between the two apexes.

## Rollback

- **Frontend:** redeploy the previous commit (Workers keeps deployment history),
  or push a revert commit.
- **Backend:** extract `/opt/indnetglobal/backups/backend-rollback.tgz` over
  `/opt/indnetglobal/backend`, chown it to `ubuntu`, and restart the service.
  Do not roll back a migration that already changed data without a plan.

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

