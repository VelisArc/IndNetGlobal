# Shipment incidents and delivery estimates

Workspace managers can open delay, customs, damage, loss and other incidents
from **Shipments → Incidents & ETA**. Each incident can be assigned to an active
workspace member, investigated and closed with a note. One active incident per
shipment and type is allowed. Closed incidents remain in the history. Concurrent
updates require the last-read version and return a conflict when stale.

Active incidents appear in Operations Center and can be converted to linked
tasks. Closing a task does not resolve the incident. Managers revise an open
shipment's estimated delivery with a reason and the previous estimate; stale
estimates return a conflict. Revisions are recorded in the private timeline and
audit log. Public tracking exposes milestone status and time only, since free
text and locations can contain private addresses or notes. Ambiguous legacy
tracking numbers return not found.

Managers may set or clear an incident deadline when opening or updating it.
The Operations reminder sweep sends one overdue notification to the active
workspace assignee. Changing the deadline or assignee permits a new reminder.
Unassigned incidents remain visible in Operations Center and receive no personal
notification. Closed incidents are excluded. Reminder delivery follows the
existing `OPERATIONS_REMINDERS_ENABLED` setting and runs every minute.

Assignments and reassignments to another active workspace member stage an
in-app notification and eligible email delivery in the incident transaction.
The notification links to the incident in the shipment workspace. Self-assignment,
clearing an assignment and closing an incident send no assignment notification.
Delivery follows the member's channel preferences.

The private API provides `GET /shipment-incidents`, `GET/PATCH
/shipment-incidents/:id`, `POST /shipments/:id/incidents` and `POST
/shipments/:id/reforecast`, relative to `/api/v1/private`. List accepts
`shipment_id`, `status` and `page`. Apply the additive
`ShipmentIncidents20261226190000` migration before deploying the API.

The isolated integration check runs with
`node test/shipment-incidents.integration.cjs` from the built backend. It
supports disposable SQLite and the explicit PostgreSQL integration environment.
Carrier estimates remain local estimates until a user revises them. No carrier
API is connected by this workflow.

The shipment register supports server-side search and pagination. Workspace
totals cover the full register and freight spend is grouped by currency.
The shipment panel links to receiving plans for the same purchase order.
These plans may cover multiple shipments. Shipment status changes do not
automatically receive stock or alter a receiving commitment.

When creating a shipment, enter a carrier tracking number and delivery estimate
when available. An unlisted carrier requires an estimate. If no tracking number
is supplied, the application generates a platform tracking number.

The paginated register uses `GET /shipments?page=1&limit=25&q=...` and
`GET /shipments/:id/receiving?page=1` returns related receiving plans, relative
to `/api/v1/private`.

## Overdue notification delivery

Assigned open work receives an overdue reminder after its deadline. The reminder and its deduplication marker are saved together. In-app delivery respects the member’s notification settings. Email requires a verified address, the global email setting and explicit opt-in for the relevant overdue notification type. Delivery uses the notification queue and is rechecked against current preferences before sending. Overdue reminders do not trigger workspace webhooks.
