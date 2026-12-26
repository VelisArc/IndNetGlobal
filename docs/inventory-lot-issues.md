# Inventory lot issues

Workspace inventory administrators and procurement managers can issue stock
from a specific lot in the Inventory workspace, optionally fulfilling an
existing reservation. The lot
selector lists nonexpired lots by earliest expiry. The operator supplies an
issue reference and reason. The service locks the item and lot, checks both
unreserved aggregate stock and lot quantity, and commits the stock reduction,
movement, issue record and audit entry together.

The issue history supports a full reversal after physical stock is confirmed
back in the original lot. The reversal restores the lot and aggregate balance
and records a new movement and reason. When the issue fulfilled a reservation,
the reversal restores its reserved quantity in the same transaction. Expired or inactive stock requires a
separate reconciliation process. Repeating a request with the same UUID and
payload returns the original issue. Reversing an already reversed issue has no
additional stock effect.

The private API exposes `GET` and `POST`
`/private/inventory/items/:itemId/lot-issues` and `POST`
`/private/inventory/items/:itemId/lot-issues/:issueId/reverse`.
Issue requests require `client_request_id`, `lot_id`, `quantity`,
`reference` and `reason`. An optional `reservation_id` consumes the
remaining quantity of that reservation. Reservation fulfillment history is
available at `/private/inventory/items/:itemId/reservations/:reservationId/fulfillments`.
Reversals require `reason` and
`physical_stock_confirmed: true`.

The lot trace endpoint
`/private/inventory/items/:itemId/lots/:lotId/trace` connects original receipts,
retroactive allocations, supplier returns, outbound issues and warehouse transfers. Each category
shows its total and the most recent 100 records. To retrieve additional records,
use `/private/inventory/items/:itemId/lots/:lotId/trace/:section` with a
`page` query parameter. Sections are `receipts`, `allocations`, `returns`,
`issues` and `transfers`. The optional `limit` parameter accepts 1–100 and
defaults to 100. The response contains `items`, `total`, `page` and `limit`.
The lot trace view can load each category independently.

Ordinary stock reductions cannot consume tracked lot quantities. PostgreSQL
enforces this for older writers as well, and preserves issue evidence on
rollback.

Warehouse transfers accept an optional `lot_id` on each item line. Select a
source lot to transfer tracked stock, or omit it to transfer untracked stock.
Dispatch rejects expired lots and checks available stock. Receipt creates or
updates a destination lot with matching traceability details. A conflicting
lot number requires reconciliation before receipt can proceed. The transfer
retains its source and destination lot links, and both lots expose the transfer
in their trace histories. Transfers are received in full.
