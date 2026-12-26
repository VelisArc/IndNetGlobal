# Document version uploads

Workspace administrators and procurement managers can open **Version history**
from the Documents page to upload a revision or restore a recorded version.
Restoring appends a new revision and preserves earlier history. Authorized
workspace document readers can download recorded versions through the protected
API.

## API

Under `/api/v1/private/documents`, use:

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/:id/versions` | Multipart `file` and optional `notes`. File validation and size accounting run on the server. |
| GET | `/:id/versions` | List recorded revisions. |
| GET | `/:id/versions/:version/download` | Download a revision within the current workspace. |
| POST | `/:id/versions/:version/restore` | Append a restore of a recorded revision. |

The existing JSON version endpoint accepts only a URL already recorded for the
same document. Clients uploading new files must use multipart. The server ignores
client-supplied sizes for existing files. If an upload response is lost, refresh
history before retrying to avoid creating another revision.

Historical references created before this change are not retroactively verified.
OCR results are committed only if the document revision is still current.
Changing or quarantining a document during extraction discards the result and
requires a new extraction. Cached text is unavailable for quarantined files.
Shared-member revision permissions and revocation are described in
[Workspace document sharing](document-sharing.md).
Downloads are refused for quarantined documents and for URLs shared by multiple
document records. Review conflicting old document and revision URLs during a
security audit. File availability
still depends on the private file backup and restore procedures.
