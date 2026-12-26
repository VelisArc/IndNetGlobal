# Variant stock history

The variant manager exposes stock history for each SKU. Opening balances,
manual stock adjustments, order reservations and releases are recorded with
the before and after quantities and a per-variant sequence. Order events link
to the order. History is scoped to the product's workspace and paginated by
sequence. The displayed balance check compares the latest event with current
stock and checks continuity between recorded events. A mismatch or gap requires
investigation before making a correction.

Deploy `VariantStockHistory20261228001000` before enabling the API. It records
the current balance of each existing variant as an opening balance. Earlier
changes cannot be reconstructed. The migration refuses to drop populated history
on rollback. PostgreSQL rejects updates and deletes of history rows. Stock
changes made outside the application are not recorded.

When the stored quantity differs from the latest event, stock changes are
paused. After verifying the physical count, a workspace catalog manager can
record the current quantity with a reason. This creates an immutable
reconciliation event and leaves the stored stock unchanged. Historical gaps
remain visible for investigation. Apply `VariantStockReconciliation20261228003000`
after the stock-history migration.

Operations live exceptions also lists active variants whose current balance
differs from the latest event, including variants without an opening balance.
Managers can create a follow-up task or open the affected variant history.
Repeated triage reuses the task for the same recorded balance and discrepancy.
Recording a reconciliation removes the live exception once the balances match.
Existing tasks remain available as evidence of the review.

After building the backend, run `node test/catalog-variants.integration.cjs`
from `backend` to exercise stock history, tenant isolation and order transitions.

The combined stock history also records physical marketplace returns. Apply
`VariantStockEventTypes20261230100000` when upgrading a database that already
applied the marketplace returns migration. It preserves both return and
reconciliation event types. Rollback refuses to discard reconciliation history.
