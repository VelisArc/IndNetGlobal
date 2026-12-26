# Shipment carrier integrations

Workspace administrators can issue and revoke carrier credentials under
**Shipments → Carrier integrations**. The credential is displayed once. Store it
in the carrier's secret manager. The server stores only its SHA-256 hash.
Use HTTPS and redact the Authorization header from proxy and application logs.
Issue a replacement credential and revoke the old one to rotate access.

Send a JSON POST to `/api/v1/webhooks/shipment-carrier` with
`Authorization: Bearer <credential>`. The body requires `event_id`,
`tracking_number` and `status`. Optional `location` and `description` are
private text. The carrier name must match the shipment's carrier exactly.
Supported statuses are pending, picked_up, in_transit, customs,
out_for_delivery, delivered, returned and lost.

The credential binds updates to one workspace and carrier. A repeated event ID
with identical data returns the original result. Reusing it with different data
returns 409. Invalid lifecycle transitions are rejected. Shipment updates, event
receipts and audit records commit together. Timestamps reflect server receipt
time when the carrier supplies no event timestamp. Public tracking continues to
omit private text.

An optional `occurred_at` UTC ISO timestamp records the carrier's event time.
Forward milestones may skip intermediate steps. Events older than the latest
recorded milestone are retained as stale receipts without changing the shipment.
Timestamps more than five minutes in the future are rejected. Administrators
can inspect applied and stale receipts using the Events control.

Apply `20261227230000-ShipmentCarrierIntegrations` before deploying.
Also apply `20261227231000-CarrierEventTiming`.
Apply `CarrierCredentialRotation20261228002000` before enabling rotation.
Administrators can rotate a credential from the integration list. The
replacement is shown once and the previous credential expires after 24 hours.
The rotate endpoint accepts `grace_hours` from 1 through 168. Revoke the old
credential immediately if it is compromised. Event IDs are deduplicated across
the credential rotation family, including during the overlap.
After building the backend, run `node test/carrier-integrations.integration.cjs`.
This endpoint is a generic integration contract. Carrier-specific adapters must
translate their own payloads and authenticate using the issued credential.
