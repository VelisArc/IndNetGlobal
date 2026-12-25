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
