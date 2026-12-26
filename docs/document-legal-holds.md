# Document legal holds

Workspace owners and administrators can place independent holds on a document
from the Documents workspace. Each hold records its reason, actor and creation
time. Releasing a hold requires a reason and records the releasing actor and
time. The complete history remains available after release and after document
deletion. API keys cannot manage holds.

An active hold blocks manual deletion and excludes the document from automatic
retention deletion and archival. All holds must be released before deletion is
allowed. Holding a document does not prevent creating a new revision or signing
it. The existing revision history remains available.

The private API exposes:

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/v1/private/document-holds?page=1` | Paginated active holds in the workspace |
| GET | `/api/v1/private/document-holds/documents/:id` | Hold history for a document |
| POST | `/api/v1/private/document-holds/documents/:id` | Place a hold with `client_request_id` and `reason` |
| POST | `/api/v1/private/document-holds/:id/release` | Release a hold with `reason` |

Reuse the same UUID and payload when retrying placement after a network error.
Placement and release are audited in the same transaction as the hold change.
PostgreSQL guards preserve hold history and prevent deletion of held documents
by older writers. The migration refuses to remove recorded hold evidence on
rollback. Operators should retain database and uploaded-file backups according to
their own legal and recovery requirements. This capability does not provide a
legal determination of retention periods or an external e-discovery export.

## Evidence manifest

An interactive workspace owner or administrator can download a JSON manifest
from the legal hold history. The API is
`GET /api/v1/private/document-holds/documents/:id/evidence`. It requires existing
hold history and records the export and manifest checksum in the audit log.
The response contains the manifest and its SHA-256 over the compact UTF-8 JSON
serialization of the `manifest` object. Preserve the original response and
checksum in a controlled evidence store if independent verification is needed.

The manifest lists hold history, document revisions and signature status, with
SHA-256 and byte counts for readable local document files. Signing tokens,
network addresses and file contents are excluded. Missing, changed, unsupported
or oversized files are explicitly marked. Quarantined and ambiguously linked
files are restricted from hashing. The export is limited to 500 holds,
revisions and signatures each, 256 MiB per file and 1 GiB of verified files per
export. File hashes describe bytes
read at export time. They do not establish historical integrity or authenticity.
Use the private file backup procedure to preserve file bytes separately.

## Offline verification

Verify a downloaded export with Node.js:

```bash
node scripts/verify-document-evidence.mjs export.json
node scripts/verify-document-evidence.mjs export.json --files mapping.json --require-files
```

The optional mapping is a JSON object keyed by `document` or revision ID.
Values are paths to independently recovered files, relative to the mapping
file or absolute. The verifier checks the manifest checksum and compares
supplied file sizes and SHA-256 hashes. It rejects symlink files, limits each
file to 256 MiB and the total to 1 GiB. Exit code 1 indicates invalid evidence
or a mismatch. With `--require-files`, exit code 2 indicates incomplete file
verification. Without that flag, inspect the reported file statuses.

The checksum alone cannot authenticate an export. Compare it with the checksum
in the protected audit record or another trusted record. Signature metadata is
reported by the export and is not independently verified by this tool.

## Document revisions

The Documents workspace supports authenticated revision upload, download and
restore. Restoring appends a revision and cancels pending signature requests.
Upload uses `POST /api/v1/private/documents/:id/versions` with multipart
`file`, `client_request_id` and optional `notes`. Reuse the UUID and file for an
unconfirmed retry. A changed file or note with the same UUID returns a conflict.
The server records the file SHA-256 and includes it in evidence manifests.
Legacy URL-based revision creation is limited to files already attached to the
same document and does not deduplicate requests. Apply `DocumentRevisionRequests20261227170000` before
deploying the updated backend. A failed upload with an uncertain database outcome
retains the file for reconciliation.
