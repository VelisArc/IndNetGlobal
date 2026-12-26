# Inventory reservations and transfers

Workspace inventory provides a reservation ledger for each SKU and warehouse.
Managers reserve stock using a reference and reference type, view remaining
quantities and release history, and release a portion with a request UUID.
Repeating a release with the same UUID and quantity returns the existing result.
Reusing a reservation reference with different details returns a conflict.

The additive migration preserves existing aggregate reserved balances. These
balances appear as unallocated until a manager verifies their ownership and
assigns them to a legacy reference. Assigning legacy stock does not change the
physical or reserved balance. Historical releases cannot be reconstructed from
the old aggregate, so verify the source records before assigning a balance.

Stock-out, adjustments and transfers cannot consume reserved stock. Transfer
orders move source stock into transit atomically and receipt is idempotent.
The source and destination warehouses must belong to the workspace. Each
successful reservation, legacy assignment and release also records an inventory
movement. The ledger and stock balance are updated in the same transaction.
The Transfers tab supports multi-line dispatch, tracking details, paginated
history and receipt. Transfer creation accepts a `request_id` UUID and rejects
reuse with different details. The browser retains the request ID across retries.
Transfer metadata is stored with the transfer header. Older transfers may lack it.

The API is under `/api/v1/private/inventory/items/:itemId`. Use
`GET /reservations`, `POST /reserve`, `POST /reservations/claim-legacy`,
`POST /release-reservation` and `GET /reservations/:id/releases`. List and
release history accept a `page` parameter. A release can include
`reference_type` to disambiguate references and `request_id` for retry safety.
Clients that omit the request ID cannot safely retry partial releases after an
ambiguous network failure.

For stock without a lot record, use
`POST /items/:itemId/reservations/:reservationId/fulfill` with a
`client_request_id` UUID, `quantity`, `reference` and `reason`. The issue
atomically reduces on-hand and reserved stock and records movement evidence.
Only the untracked portion of on-hand stock can be fulfilled this way. Use the
lot issue workflow for lot-tracked stock. Both appear in fulfillment history.
Reverse an issue through `POST /items/:itemId/lot-issues/:issueId/reverse` with
`reason` and `physical_stock_confirmed: true` after the physical return. The
reservation is restored with the stock. Retrying the same fulfillment request
with identical details returns the original issue.
Use `GET /api/v1/private/inventory/transfers` for paginated transfer history,
`POST` on the same path to dispatch, and `POST /transfers/:id/receive` to receive.

Apply `InventoryReservationLedger20261226230000` before deploying the API.
Apply `UntrackedReservationFulfillment20270104100000` to enable untracked
fulfillment. Rollback refuses to discard untracked issue history.
The focused inventory integration check covers SQLite and the CI PostgreSQL
schema. Existing unallocated reservations require manual ownership verification.
