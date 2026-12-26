# Sourcing lifecycle consistency

Claims, buyer assignments, decisions, cancellations, replies and status updates
serialize on the inquiry row in PostgreSQL. A claim competes with assignment
and cancellation under the same lock. Closed requests cannot be reopened
through the generic status endpoint. Sourcing closure uses the decision or
cancellation workflow.

Creation and lifecycle notifications are staged in the same transaction as
the change and audit record. Socket delivery and delivery-history publication
occur after commit. Email and webhook jobs are processed by the existing
notification worker. Replayed creation and cancellation do not enqueue a
second notification. Replies notify the counterparty without including the
message in email. Reply identities are resolved in batches within the recorded
partner organization and omit private email addresses.

The SQLite integration run exercises sequential transitions and rollback.
The PostgreSQL CI run also races two suppliers for one open request. Run
node test/sourcing-lifecycle.integration.cjs from backend after building.
