# Inventory lot issues

Workspace inventory administrators and procurement managers can issue
unreserved stock from a specific lot in the Inventory workspace. The lot
selector lists nonexpired lots by earliest expiry. The operator supplies an
issue reference and reason. The service locks the item and lot, checks both
unreserved aggregate stock and lot quantity, and commits the stock reduction,
movement, issue record and audit entry together.

The issue history supports a full reversal after physical stock is confirmed
back in the original lot. The reversal restores the lot and aggregate balance
and records a new movement and reason. Expired or inactive stock requires a
separate reconciliation process. Repeating a request with the same UUID and
payload returns the original issue. Reversing an already reversed issue has no
additional stock effect.

The private API exposes `GET` and `POST`
`/private/inventory/items/:itemId/lot-issues` and `POST`
`/private/inventory/items/:itemId/lot-issues/:issueId/reverse`.
Issue requests require `client_request_id`, `lot_id`, `quantity`,
`reference` and `reason`. Reversals require `reason` and
`physical_stock_confirmed: true`.

The lot trace endpoint
`/private/inventory/items/:itemId/lots/:lotId/trace` connects original receipts,
retroactive allocations, supplier returns and outbound issues. Each category
shows its total and the most recent 100 records.

Ordinary stock reductions cannot consume tracked lot quantities. PostgreSQL
enforces this for older writers as well, and preserves issue evidence on
rollback. This workflow issues unreserved stock. Reservation fulfillment and
lot-aware transfers require their own coordinated ledger transitions.
