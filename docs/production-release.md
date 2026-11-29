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

Outbound webhook deliveries are persisted before domain handlers return, then
sent by a database-backed worker. The worker claims rows with PostgreSQL
`SKIP LOCKED` and a two-minute recovery lease, so multiple API instances can
share the queue. Failed deliveries retry after 30 seconds, 2 minutes, 10
minutes, and 1 hour before entering the dead-letter queue. The default poll
interval is 15 seconds; `WEBHOOK_RETRY_INTERVAL_MS` accepts 5000–300000 and
`WEBHOOK_RETRY_ENABLED=false` pauses processing without deleting queued work.
Transient network errors and HTTP 408, 425, 429, or 5xx responses retry; a
`Retry-After` response header is honored up to one hour. Other 4xx/redirect
responses enter the dead-letter queue for operator review. Disabled endpoints
pause retries and resume queued deliveries when re-enabled. Replaying dead
letters queues a fresh retry cycle without waiting on receiver network calls.
Delivery is at least once, so receivers should deduplicate on
`X-IndNet-Delivery`.
Webhook DNS answers are all checked against private and reserved address ranges,
then the selected public address is pinned to the request socket to prevent DNS
rebinding. Redirects are not followed, requests time out after eight seconds,
and only the first 500 response bytes are retained in the delivery ledger.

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

`scripts/deploy-primary.sh` serializes deployments using a filesystem lock,
builds the exact selected commit, checks the real runtime environment, and takes
a completed private PostgreSQL snapshot before changing the application. The
primary deploy procedure supports local PostgreSQL; remote database deployments
need their own backup procedure. `DB_BACKUP_DIR` defaults to `/var/backups/indnet`.
The invoking account needs noninteractive sudo access for postgres and systemd.
Configuration or backup failure leaves the running application unchanged.

Runtime rollback restores code/dependencies after an unsuccessful release check.
It does not reverse database migrations. Keep migrations additive/compatible and
use the predeployment snapshot for an explicitly planned database recovery.
See [backup procedures](BACKUP.md) for snapshot and restore commands.

## Client continuity and directory contracts

Session refresh times out after 15 seconds. Temporary network/provider failures
preserve stored credentials; only rejected refresh credentials clear a session.
Refresh completion after logout or another login cannot restore the old session.

Recurring billing is safe across multiple PostgreSQL API instances: each schedule
is locked while its due invoice and next occurrence are committed together, with a
unique organization/schedule/period key as a second duplicate guard. Monthly and
quarterly billing days are anchored across short months; yearly runs retain their
original month and day. User-triggered sweeps are organization-scoped. Failed
schedules retain a safe failure summary for the hourly retry runner.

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

`.github/workflows/ci.yml` runs backend tests/build, disposable PostgreSQL
receiving/discovery integration, frontend session regression checks and the
OpenNext Worker build on pushes and pull requests. A successful frontend build
publishes a one-day `cloudflare-worker-<commit>` artifact for authenticated
Wrangler release from the verified Linux bundle. Its token has read-only
repository permissions and its database contains disposable fixtures only. The
native PostgreSQL helper installs any UUID compatibility function inside its
random test schema, which is dropped after each integration run; it never adds
database-wide extensions to the production server. It also sets every test
connection's PostgreSQL `search_path` to that isolated namespace, so legacy
unqualified discovery queries resolve test rows rather than production tables.
Full signed-in browser QA, representative
load/failover tests, and an independent security review remain release assurance
work beyond the focused checks recorded for this cycle.
