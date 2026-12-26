# Audit evidence and checkpoints

## Resource history

Workspace administrators and procurement managers can read a resource trail
with `GET /api/v1/private/audit/resource/:type/:id/history`. Resource IDs may
be non-UUID strings. The response contains `items`, `as_of` and
`next_cursor`. Pass the cursor on the next request with the same resource
type and ID. The default page size is 50 and the maximum is 200. Pages are
ordered by timestamp and ID and exclude events newer than the initial cutoff.
The cursor is bound to the workspace and resource.

The legacy UUID endpoint still returns an array, up to 1,000 events. When
more events exist it supplies `X-Audit-Next-Cursor`, which can be passed
to the history endpoint. It also returns `Deprecation: true`.

The administrator anomaly endpoint scans the entire selected window, from 1 to
2,160 hours, within the requesting workspace. Unusual hours are 00:00 through
05:59 UTC. Frequency and failed-login clusters are aggregated in the database.
The response includes the scan range, event count and per-category truncation
flags. Event lists show up to 50 recent matches and actor and login-cluster
lists show up to 100 highest-count matches. These heuristics flag activity for
review and do not establish malicious intent.

Workspace audit summaries and reports aggregate the full filtered range in the database.
CSV export streams stable pages through the response and escapes spreadsheet formulas.
The time range is inclusive. Export defaults its end to the request time.
Large exports consume database and network capacity for the duration of the request.

Create the first version 2 checkpoint explicitly using the checkpoint endpoint. Version 2 hashes
all stored audit fields, including deletion state, in ID order using bounded pages.
GET /api/v1/private/audit/verify-immutability verifies the latest checkpoint.
POST /api/v1/private/audit/checkpoints creates a new checkpoint after verifying the
previous one. Optional start_date and end_date select its range. A checkpoint covers
only its recorded range. Existing version 1 checkpoints retain their original limited
field coverage and 100,000-row limit. The verification response identifies this limitation.
An authorized administrator can create a version 2 checkpoint after legacy verification.
New checkpoints can use HMAC-SHA256 authentication with keys held outside the
database. Configure `AUDIT_CHECKPOINT_KEYS` as a JSON object mapping key IDs
to independent secret strings of at least 32 bytes, and
`AUDIT_CHECKPOINT_ACTIVE_KEY` to the ID used for new checkpoints. Store these
values in the deployment secret store. Do not reuse JWT signing secrets.
Without either setting, new checkpoints remain unsigned version 2. Partial or
invalid signing configuration prevents new checkpoints from being created.

Version 3 authenticates the checkpoint identity, workspace, range, count,
checksum and creator/time. Verification reports whether authentication is valid,
invalid or unavailable. Versions 1 and 2 remain unsigned and cannot establish
authenticity. To rotate keys, add the new key, switch the active ID and retain
old keys for as long as their checkpoints must be verified. A missing key makes
verification fail for that checkpoint.

Database administrators can still delete checkpoints or replace the entire
history, including removing signature fields and presenting an unsigned legacy
record. Verify a checkpoint in the evidence history and download its JSON to
separately controlled, append-only storage to detect deletion or rollback.
The verify endpoint returns the same evidence, including the exact UTF-8
`signed_payload`, key ID and hex HMAC for independent verification by a
keyholder. HMAC keys must remain outside the database and access to them must
be controlled independently.

Apply AuditChecksumVersion20261226210000 before deployment.
Apply AuditCheckpointAuthentication20261230210000 before enabling signing.
Its rollback refuses to remove signed checkpoint evidence.

GET /api/v1/private/audit/checkpoints lists the workspace checkpoint history.
GET /api/v1/private/audit/checkpoints/:id/verify recomputes the selected checkpoint,
including older ranges after a narrower checkpoint has been created. Only workspace
administrators can access these endpoints. Verification preserves the checksum version
and coverage limitations of the original checkpoint.
