# Workspace document sharing

Workspace administrators and procurement managers can share a document with
active members from **Documents → Manage sharing**. Search by name or email,
select a permission and save. Saving again changes the member's permission.
Revocation removes access immediately. Grants and revocations are audited in
the same transaction as the access change.

Members see their grants in **Shared with me**. View permits inline previews of
PDF, common images and text. Download also permits downloading the original file.
Edit additionally permits uploading a new revision, subject to workspace storage
limits. A revision invalidates pending signing requests and clears cached OCR.
The server checks edit access again while holding the document lock, so a revoked
member cannot complete a later revision upload. A preview can be saved by its
recipient; view permission is not digital rights management.

The API is under `/api/v1/private/document-sharing`.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/inbox?page=1` | Paginated grants for the current member |
| GET | `/members?q=...` | Search up to 100 active workspace members |
| GET | `/:id/access` | List active grants for a document |
| DELETE | `/:id/access/:userId` | Revoke a member's grant |
| GET | `/:id/file?preview=1` | Open a supported preview |
| GET | `/:id/file` | Download with download or edit permission |
| POST | `/:id/versions` | Upload a revision with edit permission |

Use the existing `POST /api/v1/private/documents/share` endpoint to grant access
with `document_id`, `user_ids` and `permission`. Revision uploads accept multipart
`file`, optional `notes` and a `client_request_id` UUID for safe retries.
Quarantined and deleted documents cannot be opened through sharing. Workspace
membership and grants are checked on the server for each request.
