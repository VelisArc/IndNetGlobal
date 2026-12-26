# Workspace notification delivery

The workspace history index is also defined in
`NotificationWorkspaceHistoryIndex20261228210000`. Its standard PostgreSQL
index build can block writes. Schedule it according to table size and capacity.

Workspace broadcasts apply each active member's in-app and email preferences.
Email is off until explicitly enabled. The settings page offers per-type
controls for sourcing requests, quotes, approvals, purchase orders, inquiries,
discovery alerts and scheduled reports. Discovery and report email each require
explicit per-type opt-in. Report delivery also rechecks the recipient’s role.
Other broadcast types remain in-app only. Direct system messages and
transactional email retain their existing paths.

The broadcast transaction saves in-app notifications and creates one durable
email job per eligible verified recipient. Jobs store a fingerprint of the
verified address. The worker checks the workspace, account status, address and
current preferences again before sending. A changed address or opt-out skips
the job. Addresses and provider credentials are not stored in the queue.

The worker polls every 30 seconds, claims jobs with five-minute leases and
retries failed attempts up to five times with increasing delays. Jobs older than
23 hours are skipped. Workspace owners and administrators can inspect the queue
in Settings and retry failed jobs within that window. Retries are audited.
The queue supports status and channel filters and displays workspace-wide status
counts. The API marks failed jobs as retryable only while they remain in the
23-hour window. Counts cover both channels regardless of the selected filter.

Administrators can cancel a pending delivery with
`POST /api/v1/private/notifications/delivery-queue/:id/cancel`. Cancellation
marks the job skipped and records an audit event in the same transaction.
Processing deliveries cannot be cancelled because the provider may already
have accepted them. Cancelled jobs are not eligible for retry.

On shutdown the worker stops claiming new jobs and allows its current sweep up
to 15 seconds to finish. If the drain times out, unfinished work can be recovered
when its lease expires.

GET /api/v1/private/notifications/delivery-queue accepts `page`, `limit`,
`status` (pending, processing, sent, skipped, failed) and `channel` (email,
webhook). Responses exclude message bodies and recipient fingerprints.
Platform job health reports shared completed outcomes and local running status. Set
`NOTIFICATION_DELIVERIES_ENABLED=false` to stop processing while retaining
queued jobs. Configure Resend or SMTP before enabling email alerts.

Resend requests use a stable idempotency key. SMTP delivery can be repeated if
the process stops after the provider accepts a message and before the job is
marked sent. Provider acceptance does not confirm inbox delivery. See
[Resend idempotency](https://resend.com/docs/dashboard/emails/idempotency-keys).
Completed jobs and delivery logs are retained for 90 days. Pending jobs remain
until processed or skipped.

Apply `NotificationDeliveryJobs20261227000000` before deploying. Run
`node test/notification-queue.integration.cjs` after the backend build to check
preference enforcement, tenant isolation, retries and safe queue responses.
