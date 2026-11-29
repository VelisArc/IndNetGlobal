# Inbound Receiving

`/workspace/inbound` connects purchase-order allocation, warehouse receiving,
inventory, replenishment planning and Operations follow-ups. A planner suggestion
can prefill a new incoming plan; a user explicitly confirms item, quantity and ETA.
Creating a plan does not place an order or send a supplier message.

## Stock and receipt lifecycle

- Create an expected delivery for one active inventory item/warehouse. Its quantity
  is added to `quantity_on_order`; pre-existing incoming balances are preserved.
- Optionally map it to an acknowledged/in-transit/released PO line. Allocation is
  serialized on the PO and cannot exceed the unreceived, unallocated line balance.
  Mapping is explicit: SKU equivalence and unit conversion are never guessed.
  Linked PO quantities must be whole units, matching the existing PO line model.
- Record accepted and/or rejected quantities. Accepted stock increases on-hand
  and available balances and decreases the incoming commitment. Reservations stay
  intact. Rejected units do not enter owned inventory and remain outstanding for
  replacement. Cumulative rejection counts may exceed the original order after
  multiple replacement attempts; each attempt is bounded by current outstanding
  stock.
- Partial receipts, stock movements, optional lot records, PO line counters,
  completion dates, receipt evidence and history commit in one transaction.
- A UUID request key and canonical payload fingerprint protect receipt retries.
  Replaying the same receipt does not add stock or lots twice. Reusing the key for
  a different quantity, reference, note or lot payload returns a conflict.
- Edit open plans with optimistic versions. Quantity changes adjust only the
  outstanding commitment. Accepted quantities cannot be erased by reducing the
  expectation below the already accepted amount.
- Cancel the remaining commitment without reversing accepted stock. Closed plans
  are immutable; a new incoming plan represents additional supplies.

Fully receiving every PO line marks the PO received and records its actual delivery
date, feeding existing supplier delivery metrics. Legacy single-order and bulk
terminal transitions cannot abandon open incoming plans. The legacy delivery path
now records the delivery, PO state/date and audit entry atomically and directs
managed incoming commitments through Inbound Receiving. Inventory items with open
incoming commitments cannot be deactivated.

## Lot and quality traceability

Receipt forms can capture supplier lot/batch references and manufacturing/expiry
dates. Accepted quantities create a linked inventory lot without invoking the
existing lot-create stock-in helper (which would increment stock again). Rejected-
only deliveries can retain supplier lot metadata without creating owned inventory.
Expired stock and future manufacturing dates cannot be accepted. Receipt-specific
lot rows remain separate even when supplier lot references repeat.

Receipt rows are immutable. Supplier returns are recorded as separate claims and
never rewrite receipt evidence or historical stock movements. The standalone
lot-create stock-in API must not be used merely to annotate stock that was already
received.

## Supplier returns

Accepted receipt stock can be returned to a supplier through a controlled claim:

- Request a return against one receipt with quantity, reason (`quality`, `damaged`,
  `wrong_item`, `expired`, `over_delivery`, `other`) and disposition (`replacement`,
  `credit`, `scrap`). Pending and approved claims reserve the receipt's returnable
  quantity immediately, so the same units cannot be claimed twice.
- A different workspace member must approve the claim. The requester cannot approve
  their own return.
- Stock moves only on completion. Completion re-checks on-hand stock, protects
  quantities reserved for customer orders, reduces the linked lot when one exists,
  writes an outbound `supplier_return` movement and marks the claim completed.
- Replacement and credit dispositions open one linked Operations recovery task.
  Scrap dispositions close without a supplier recovery task.
- Cancelling a pending or approved claim releases its reserved returnable quantity.
  Completed returns are terminal and cannot be cancelled.
- Completed returns reduce net received evidence for the purchase-order three-way
  match. They do not rewrite PO `received_quantity` or the original receipt.

Return quantities use the same fixed-point arithmetic as receiving. The receipt
response exposes `returned_quantity` (committed claims) and `returnable_quantity`
(accepted minus non-cancelled claims). A PostgreSQL trigger also rejects any writer
that tries to commit more returned units than the receipt accepted.

Quality rejections can create one linked Operations investigation per incoming
plan. Overdue incoming plans appear in live Operations exceptions. Supplier
scorecards now show linked receipt counts and deliveries with rejections, grouped
consistently by supplier/currency. Unlinked free-text supplier names are not matched
to profiles. Quality metrics count deliveries rather than summing unlike units.

## APIs and controls

Base: `/api/v1/private/inbound`.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/warehouses`, `/items`, `/items/:id` | Scoped receiving references |
| GET | `/purchase-orders`, `/purchase-orders/:id/lines` | Eligible PO allocations |
| GET | `/summary`, `/plans` | Workspace counts and paginated/filterable plans |
| POST | `/plans` | Commit expected incoming stock |
| GET / PATCH | `/plans/:id` | Read / amend an open commitment |
| POST | `/plans/:id/receive` | Atomic idempotent physical receipt |
| POST | `/plans/:id/cancel` | Release the unreceived commitment |
| POST | `/plans/:id/quality-task` | Linked quality investigation |
| GET | `/plans/:id/receipts`, `/plans/:id/events` | Paginated receipt/history records |
| GET | `/plans/:id/returnable-receipts` | Receipts with unreserved accepted stock |
| GET / POST | `/plans/:id/returns` | Return history / request a supplier return |
| POST | `/plans/:id/returns/:returnId/approve` | Independent approval (no stock move) |
| POST | `/plans/:id/returns/:returnId/complete` | Atomic stock reduction and movement |
| POST | `/plans/:id/returns/:returnId/cancel` | Release reserved returnable quantity |
| GET | `/returns`, `/returns/summary` | Workspace return register and counts |

Company-only access is enforced server-side. Explicit `inbound:read` and
`inbound:write` scopes are available; existing API keys retain their original grants.
Only owners, workspace admins and procurement managers can write or select PO
sources. Other workspace roles are read-only. All lookups use the authenticated
workspace. Stock-changing receiving mutations lock their plan, optional PO and item.
Quantities use shared fixed-point arithmetic at four decimal places.

`InboundReceiving20261113180000` adds three tables, receipt idempotency and lookup
indexes. `SupplierReturns20261129120000` adds `inventory_inbound_returns`, its
lookup/idempotency indexes and a quantity guard trigger. No historical receipts,
returns or incoming commitments are inferred/backfilled. PostgreSQL guards also
prevent unversioned stock changes, incoming-balance undercutting, over-returning a
receipt, item deactivation and terminal PO transitions while commitments remain
open. Upgrade every application writer to this release for the complete workflow
and friendly conflict responses. Runtime application rollback does not remove
these additive database guards; database rollback is a separate operation.
The UI exports the displayed plan page or loaded receipt records with safe CSV
handling. Stocktaking and receiving share a reusable activity timeline.

## Focused verification

`npm run test:inbound` in `backend` uses an in-memory database. Native PostgreSQL
mode uses `INTEGRATION_POSTGRES=true` plus an explicit `INTEGRATION_ENV_FILE`; the
helper applies these migrations and exercises the workflow inside a randomly named
isolated schema, then drops it. Application tenant rows are not used. The focused
integration covers return reservation, independent approval, stock/lot reduction,
idempotent requests and net-receipt three-way matching.

Full signed-in browser workflows, concurrency/load stress, retrospective stock
reconciliation and supplier-side claim acknowledgement remain outside this
release's verification scope.
