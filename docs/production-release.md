# Production release contract

This release strengthens the deployed application; it is not a certification or
an exhaustive audit of all business modules.

## Runtime policy

Production requires separate access/refresh signing secrets of at least 32
characters, a PostgreSQL configuration, and `DB_SYNCHRONIZE=false`. Startup and
the primary deploy command use the same policy. Invalid port/pool/timeout values
and insecure explicit CORS origins fail without displaying their values.
`DB_SSL=true` verifies server certificates. Provision the appropriate trusted CA
for private database infrastructure rather than disabling verification.
Explicit non-TLS PostgreSQL modes are accepted only for loopback hosts used by
the primary deployment. Remote hosts require TLS when an sslmode is specified.
URL query parameters cannot override the host.

`SHUTDOWN_DRAIN_MS` controls the shutdown discovery window (production default
1500 ms, maximum 10000 ms). Readiness and new API requests return 503 during
draining; liveness remains available. Database readiness shares one in-flight
probe, returns failure after four seconds, and does not repeatedly enqueue new
queries while the original remains blocked.

Authenticated, auth, admin and private API responses use `private, no-store`.
`X-Request-Id` and `Retry-After` are exposed to browser clients. Request IDs accept
only bounded printable identifier characters. Error responses omit query strings;
database errors log their code and request ID without SQL values or failing rows.
Serialization/deadlock failures return a conflict that requires a refreshed view;
mutating operations are not automatically retried.

Internal authentication diagnostics are disabled unless
`INTERNAL_DIAGNOSTICS_ENABLED=true`. Enabling them also requires the existing
`INTERNAL_API_KEY`; diagnostic requests now retain rate limiting. Health probes
remain exempt.

Pending PostgreSQL migrations always prevent API startup (and therefore readiness), even when additive schema reconciliation is disabled. Run reviewed migrations through the controlled database deployment path first. Additive reconciliation failures also fail startup by default; `DB_BOOTSTRAP_STRICT=false` is an explicit emergency override, not a normal release setting. Report-only dry runs are diagnostic rather than readiness certification.

## Deployment and recovery

The CI workflow holds one concurrency lock per ref through backend deployment,
frontend deployment and live verification. Main releases finish without being
cancelled by later pushes. Pending main runs may be replaced by newer runs.
Pull request runs can be cancelled when superseded. This prevents separate
backend and frontend releases from interleaving.

Pushing to `main` triggers `.github/workflows/ci.yml`:

1. Backend tests, PostgreSQL 18 integration checks, production dependency audit,
   deployment script regression tests, and TypeScript compilation run on GitHub Actions.
2. Frontend typecheck, session/proxy regression tests, dependency audit, and the
   OpenNext Cloudflare Worker build run on GitHub Actions.
3. On `main` pushes (or manual `workflow_dispatch`), GitHub Actions packages the
   compiled backend artifact (with its SHA-256 checksum) and invokes
   `scripts/deploy-primary.sh` on the OCI VM over SSH for a **zero-downtime
   blue/green cutover**:
   - Persistent runtime state lives in `/opt/indnetglobal/shared/` (`.env`,
     `uploads/`, `storage/`, `private-storage/`, `slot-blue.env`, `slot-green.env`).
   - The new release is staged in the inactive slot (`blue` on `3001` or `green`
     on `3002`), validated against `check-production-config.cjs`, started
     alongside the live instance, and probed via `/readyz` and `/healthz` until
     the exact commit SHA responds healthy.
   - If validation or health checks fail, the inactive slot is stopped and
     deleted without interrupting live traffic.
   - Once healthy, `/etc/nginx/indnet-upstream.conf` is updated atomically,
     validated with `nginx -t`, and gracefully reloaded (`systemctl reload nginx`).
     After the drain window completes, the old slot is stopped and deleted so
     only the clean active release remains on disk (no leftover rollback tarballs).
4. After backend verification passes, GitHub Actions deploys the Cloudflare
   Worker frontend (`indnetglobal-frontend`) and runs `scripts/uptime-check.mjs`.

The primary procedure requires local PostgreSQL and noninteractive sudo for
postgres, nginx, and systemd. `DB_BACKUP_DIR` (deploy preflight) and
`BACKUP_DIR` (`scripts/backup-db.sh`) both default to `/var/backups/indnet`.
Every release artifact must contain the production configuration validator and
database backup script. Deployment stops before starting the new slot if either
is missing, validation fails, or the verified backup fails. The deploy command
does not provide a backup bypass.
Cutover failures restore the previous upstream and release pointers. If nginx
rollback cannot be confirmed, the new slot is preserved for operator recovery.
The current release path must be a symlink or absent, and the active slot must
be blue or green.
Database backups remain managed by the nightly `indnet-backup.timer` (14-day
retention). [Backup procedures](BACKUP.md)

## Origin and private files

Install [the API virtual host](../scripts/nginx/indnet-api.conf) on the primary
nginx host with `/etc/nginx/indnet-cloudflare-ips.conf` containing
`set_real_ip_from CIDR;` entries from [Cloudflare IP ranges](https://www.cloudflare.com/ips/).
Validate with `nginx -t` before reload. Install [the systemd drop-in](../scripts/systemd/indnet-origin.conf)
under `indnet-backend.service.d` and [its settings](../scripts/systemd/origin.env)
at `/etc/indnetglobal/origin.env`, then reload systemd. Node listens on
loopback and trusts the one address provided by nginx. Public IP restoration
depends on the Cloudflare ranges file. Per-zone authenticated origin pulls
require separate provisioning.

The public legacy upload mount serves raster images outside private directories.
Documents and chat attachments use tenant-authorized download routes. Feedback
screenshots use platform support authorization and private response caching.
The public API relay preserves redirects and multiple cookies while filtering
framework headers and keeping credentials and private API responses out of shared caches.

## Client continuity and directory contracts

Session refresh times out after 15 seconds. Temporary network/provider failures
preserve stored credentials; only rejected refresh credentials clear a session.
Refresh completion after logout or another login cannot restore the old session.
Consumption and replacement happen in one transaction. Realtime connections
reauthenticate when the browser rotates its token, close at access expiry, and
check account, workspace and session revocation at one-minute intervals.

The company registry submits explicit filter snapshots. Loading more uses the
last successful search, even if draft text has changed. Clear resets all filters;
verification changes submit their new value immediately. Country options come
from all discoverable companies (briefly cached), not just the first results page.
Public query DTOs bound search length/page size and constrain verification/sort
values. Every sort ends with a stable company ID to prevent ordering ties from
mixing pages. Private identity fields remain excluded.

## Remaining operational limits

Backups on the primary VM do not protect against losing that VM; offsite copies
require external encrypted storage or a separate backup host.
Uploaded documents and attachments are covered by the separate
[file backup service](file-backups.md). PostgreSQL snapshots do not contain
their bytes. Configure a separately hosted replica for protection against VM loss.

`.github/workflows/ci.yml` runs production dependency audits, backend tests,
deployment rollback regression, disposable PostgreSQL receiving/discovery/invoice
checks, frontend API relay and session regressions, OpenNext Worker build,
automated zero-downtime backend blue/green deployment, Cloudflare Worker
deployment, and post-deploy live uptime checks.
Its token has read-only
repository permissions and its database contains disposable fixtures only. The
native PostgreSQL helper installs any UUID compatibility function inside its
random test schema, which is dropped after each integration run; it never adds
database-wide extensions to the production server. It also sets every test
connection's PostgreSQL `search_path` to that isolated namespace, so legacy
unqualified discovery queries resolve test rows rather than production tables.
Full signed-in browser QA, representative
load/failover tests, and an independent security review remain release assurance
work beyond the focused checks recorded for this cycle.

## Superseded workflows

Before each deployment, CI checks that the workflow SHA remains on `main`.
The backend can advance production to a validated ancestor of the current head
when the live commit is its ancestor. This allows progress during frequent
pushes while preventing an old workflow from rolling production back. The
frontend deploys only when the live backend already reports the workflow SHA.
Failed branch, ancestry or health lookups stop deployment. The workflow lock
serializes the complete release, and later successful runs advance to newer
commits.
# Report schedule migration compatibility

The report schedule migration adds request keys and lifecycle fields to legacy
tables created before those fields existed. Existing schedules retain their IDs.
Missing request keys are backfilled from the row ID with a deterministic legacy
hash, so a conflicting client request cannot be mistaken for a replay. A unique
index is installed after backfill. Back up the database before deployment and
investigate any existing duplicate request keys if index creation fails.
Legacy rows missing ownership or scheduling details are archived and disabled
for manual reconciliation. Missing fields are never inferred from another tenant.
