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

Receipt rows are immutable. Retroactive lot allocation is available through the
receipt workflow described below. Do not use the standalone lot-create stock-in
API merely to annotate stock that was already received.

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

Company-only access is enforced server-side. Explicit `inbound:read` and
`inbound:write` scopes are available; existing API keys retain their original grants.
Only owners, workspace admins and procurement managers can write or select PO
sources. Other workspace roles are read-only. All lookups use the authenticated
workspace. Stock-changing receiving mutations lock their plan, optional PO and item.
Quantities use shared fixed-point arithmetic at four decimal places.

`InboundReceiving20261113180000` adds three tables, receipt idempotency and lookup
indexes. No historical receipts or incoming commitments are inferred/backfilled.
PostgreSQL guards also prevent unversioned stock changes, incoming-balance
undercutting, item deactivation and terminal PO transitions while commitments
remain open. Upgrade every application writer to this release for the complete
workflow and friendly conflict responses. Runtime application rollback does not
remove these additive database guards; database rollback is a separate operation.
The UI exports the displayed plan page or loaded receipt records with safe CSV
handling. Stocktaking and receiving share a reusable activity timeline.

## Focused verification

`npm run test:inbound` in `backend` uses an in-memory database. Native PostgreSQL
mode uses `INTEGRATION_POSTGRES=true` plus an explicit `INTEGRATION_ENV_FILE`; the
helper applies this migration and exercises the workflow inside a randomly named
isolated schema, then drops it. Application tenant rows are not used.

## Receipt-backed invoice reconciliation

In **Orders**, open a buyer purchase order to record a supplier invoice against
its lines and run the three-way match. Procurement managers and workspace admins
can create an invoice draft. Authorized finance viewers can inspect the match.
Mark reviewed drafts as issued in Payments.

The match reads the order, same-workspace invoices, inbound receipts and legacy
delivery records from one database snapshot. It compares accepted units with
the billed and ordered quantities, checks unit prices and currency, and checks
the invoice and PO totals in exact decimal amounts. Rejected units are displayed
separately. A partial receipt or draft invoice returns pending evidence. Excess
billing, invalid legacy lines, wrong prices and other differences require review.
Cancelled invoices and credit/debit notes do not count as supplier invoice
lines. The match is advisory and does not change stock, issue invoices, or pay
them. Legacy invoices without order line references require manual review.

The PostgreSQL migration widens invoice balances to two decimal places and
indexes purchase-order receipt lookups. Existing balances retain their values.
### Allocate a lot to an existing receipt

From an incoming plan's receipt history, a purchasing administrator can assign
the full accepted quantity of an originally untracked receipt to a new lot.
The operator must confirm the goods are physically present and record a reason.
The service checks that enough untracked, unreserved on-hand stock exists and creates a
separate allocation record without changing aggregate stock or the immutable
receipt. Receipts with active returns or an original lot cannot be allocated.
Subsequent returns use the allocated lot and enforce its remaining quantity.

An allocation may be revoked with a reason if its lot quantity is unchanged and
there are no active returns. Revocation zeros the lot without changing on-hand
stock and preserves the history. A corrected allocation uses a new lot number.
The revocation request identifies the allocation so a delayed retry cannot
revoke its replacement.

The private endpoints are `GET` and `POST`
`/private/inbound/receipts/:id/lot-allocations`, and
`POST /private/inbound/receipts/:id/lot-allocations/revoke`. Placement requires
a UUID `client_request_id`, `lot_number`, `reason` and
`physical_stock_confirmed: true`, with optional batch and date fields.
Revocation requires `allocation_id` and `reason`. Reuse the same request UUID
and payload when retrying placement.

Apply `ReceiptLotEvidenceSafety20261227130000` after the allocation migration.
PostgreSQL protects allocated receipt evidence and lot identity from changes and
checks unreserved stock for direct writers. The balance check cannot establish
physical identity, which the operator must verify.

### Recovery of dispatched supplier returns

When a supplier sends the full quantity back in usable condition, an authorized
workspace member can record recovery from the return detail panel. The member
must confirm physical receipt and that no credit was issued, and provide a
reason. `POST /private/inbound/returns/:id/recover` accepts the current version
and both confirmations. Recovery records a compensating stock movement and
history, restores the original lot and any reopened commitment and PO line,
and waives an unissued credit claim. Retries do not restore stock twice.

Recovery is limited to dispatched or acknowledged supplier returns. Linked
credit notes, expired or missing lots, closed purchase orders, cancelled plans,
and replacement quantities already consumed require reconciliation first.
The batch recovery workflow below supports partial physical recoveries.

### Partial supplier-return recovery

Dispatched or acknowledged supplier returns can be recovered in multiple
physical batches. Enter the quantity actually received, confirm usable goods
and absence of supplier credit, and record a reason. PO-linked quantities must
be whole units. Each batch restores stock and the original lot, and adjusts
open commitments and PO lines in the same transaction. Replacement receipts,
expired lots, closed POs and linked credit notes still require reconciliation.

The client sends a UUID and quantity for each batch. Retrying the same request
returns the existing result; reusing its UUID with different details conflicts.
The return timeline records each movement. Outstanding return quantity and
three-way matching use the original quantity less recovered batches. An
estimated pending credit is reduced proportionally, and a fully recovered
return waives the pending claim.

Apply PartialReturnRecovery20261229210000 before deploying the application.
The migration backfills prior full recoveries and protects net receipt
quantities. Its rollback refuses to discard new recovery history. Legacy
full-recovery requests remain supported until a partial recovery exists.

### Import PO-linked incoming plans

The incoming-plan CSV accepts optional `purchase_order_id` and `order_line_id`
columns. Supply both UUIDs to allocate a row against an open PO line. Linked
quantities must be whole units. The preview checks the workspace, PO state and
remaining line balance, including other rows in the same import. Commit checks
the balance again under the PO lock. The PO supplies the supplier name.

Rows without these IDs remain unlinked. All quantities must be positive and
use at most four decimal places, and dates must be valid calendar dates.

### Retry-safe inbound imports

The workspace import dialog sends a client request UUID. Repeating the same
request returns the stored result without creating more plans or changing stock.
Reusing the UUID for different data or a different actor is rejected. Partial
imports retain per-row failures and commit successful rows with the result.
Retry only failed rows as a new import. The browser retains the request ID in
session storage until it receives a response, without storing the CSV.

Apply `InboundPlanImportRequests20261231100000` before deploying. Its rollback
refuses to discard recorded import requests. Older clients may omit the UUID
and retain their previous behavior.
