# Subscription payment receipts

Successful Razorpay and PayU subscription activation writes an immutable receipt,
updates the entitlement and records the audit event in one database transaction.
PostgreSQL locks the subscription row during activation. Unique provider/payment
and provider/order indexes prevent reuse across subscriptions. A repeated
notification returns the current entitlement when the receipt matches.

The workspace administrator can view receipts at
`GET /api/v1/subscription/payment-history`. The optional nonnegative `offset`
returns the next page, with `next_offset` null at the end. The list contains
applied subscription payments only. Gateway orders for other purposes and
unverified or pending checkouts are excluded.

Run the database migrations before deploying the application. The migration
preserves the most recent verified payment embedded in each legacy subscription
when sufficient fields exist. Earlier overwritten payments cannot be recovered
from that record. Reconcile older gateway records separately before treating
the receipt history as complete. PostgreSQL enforces receipt immutability.
Rollback is refused while receipts exist.

Run `node test/subscription-payments.integration.cjs` after the backend build.
The isolated PostgreSQL mode also exercises concurrent activation and database
immutability. The default SQLite run covers replay, tenant isolation and
transaction rollback.

# Webhook recovery

Verified Razorpay and PayU callbacks share a durable receipt claim. A duplicate
of a completed or rejected event returns its recorded outcome. An active claim
returns HTTP 503 so the provider can retry. Claims older than 15 minutes can be
replaced on a subsequent delivery. Completion and cleanup are scoped to the
claim's row ID, so a late attempt cannot overwrite a replacement. Subscription
activation has its own transactional payment receipt and remains idempotent.
Recovery requires another provider delivery or, for PayU, a verified browser
return. Monitor provider retry limits when investigating prolonged outages.
