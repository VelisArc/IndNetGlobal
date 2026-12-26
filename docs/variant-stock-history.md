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

After building the backend, run `node test/catalog-variants.integration.cjs`
from `backend` to exercise stock history, tenant isolation and order transitions.
