# Feedback triage

Visitors can submit feedback with a contact email. Signed-in submissions are linked to the verified account and organization. The feedback dialog exposes **My reports** to signed-in users, with status changes and support replies. Anonymous submissions remain unlinked and cannot be claimed by entering an email address.

## API and access

All paths are under `/api/v1`.

| Method | Path | Access |
| --- | --- | --- |
| POST | `/private/feedback` | Public, with optional bearer authentication. Invalid supplied credentials are rejected. Accepts multipart images. |
| GET | `/private/feedback/mine` | Authenticated reporter, scoped to the current organization. Supports `page` and `limit`. |
| GET | `/private/feedback/mine/:id` | Authenticated report owner in the same organization. Returns public events only. |
| GET | `/private/admin/feedback` | Platform support or administration roles. Supports pagination and filters. |
| PATCH | `/private/admin/feedback/:id` | Platform support or administration roles. Updates status, priority and internal notes. |
| GET | `/private/admin/feedback/:id/history` | Platform support or administration roles. Includes internal events. |
| POST | `/private/admin/feedback/:id/replies` | Platform support or administration roles. Supply `message` and a UUID `client_request_id`; reuse the same ID when retrying the same reply. |

Replies appear in the reporter's in-app history. No email is sent by this workflow. Internal notes and priority are excluded from reporter responses. Attachments remain available through the existing protected administration endpoint.

New page context stores the path without the host, query or fragment and redacts unusual path segments. Existing stored URLs are sanitized when returned in the admin list; this change does not rewrite historical records. Avoid putting sensitive values in route segments.

## Operations

Apply the feedback triage migration before deploying the new backend. PostgreSQL protects event rows against updates and deletes. The rollback refuses to remove the event table while it contains history. Existing reports retain their current status without a reconstructed event history. Back up the database before rollback or retention work.
