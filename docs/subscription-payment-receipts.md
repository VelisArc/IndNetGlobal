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
