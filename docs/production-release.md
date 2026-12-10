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

## Deployment and recovery

Run `bash scripts/deploy-primary.sh --ref origin/main` from the primary VM
checkout. The script holds a Git repository lock, stages the commit in its own
directory and installs dependencies there. A prebuilt TypeScript output is
also supported for small VMs. After building from the release commit, archive
the backend `dist` directory using `tar -czf backend.tgz -C backend dist`.
Pass its verified SHA-256 and full source commit using `--artifact`,
`--artifact-sha256` and `--ref`. The VM still installs Linux runtime dependencies
from the source commit's lockfile.

Configuration validation and a private database snapshot finish before systemd
stops the current process. The new runtime and the rollback directory must be
on the same filesystem. The switch preserves the service environment and writable
storage in the application directory. If `/readyz` and `/healthz` cannot confirm
the release, the script restores the previous installed runtime, including its
original dependency directory. It defaults to 80 health attempts, three seconds
apart after each failed probe.

The primary procedure requires local PostgreSQL and noninteractive sudo for
postgres and systemd. `DB_BACKUP_DIR` defaults to `/var/backups/indnet`. Database
migrations remain applied across runtime rollback. The predeployment snapshot
is available for a separate recovery. [Backup procedures](BACKUP.md)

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

Backups on the primary VM do not protect against losing that VM. The secondary
transfer script requires a readable dedicated key and a preverified known-hosts
entry; this release does not invent access or claim an offsite copy exists.
Uploaded documents/attachments require a separate filesystem or object-storage
backup policy; the PostgreSQL snapshot does not contain their bytes.

`.github/workflows/ci.yml` runs production dependency audits, backend tests,
deployment rollback regression, disposable PostgreSQL receiving/discovery/invoice
checks, frontend API relay and session regressions and the OpenNext Worker build.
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
