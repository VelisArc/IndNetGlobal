# Supplier Returns and Three-Way Match

This release closes the gap between physical receiving and financial settlement.
Immutable inbound receipts now feed both controlled supplier returns and the
purchase-order three-way match.

## Why a separate return ledger

A receipt records what physically arrived and was accepted. A return records what
was subsequently sent back and why. Rewriting receipt rows would destroy the audit
trail, break idempotent replay fingerprints and make historical stock movements
inconsistent. Returns therefore live in `inventory_inbound_returns` and reference
the receipt they claim.

The lifecycle is:

```
pending ──approve──> approved ──complete──> completed
   │                    │
   └────cancel──────────┴────cancel────────> cancelled
```

- **pending** reserves returnable quantity. No stock moves.
- **approved** keeps the reservation. A different workspace member must approve.
- **completed** reduces physical stock exactly once and is terminal.
- **cancelled** releases the reservation and is terminal.

## Quantities and reservation safety

- Return quantity is validated against the receipt's accepted quantity minus all
  non-cancelled returns for that receipt.
- `returned_quantity` in the receipt response is the committed claim total.
- `returnable_quantity` is `accepted - committed`; both are fixed-point numbers at
  four decimal places.
- Completion is refused when the return would consume stock reserved for customer
  orders or when on-hand stock is insufficient. The item row is locked and versioned
  so concurrent movements cannot double-spend the balance.
- If the receipt created a lot, completion reduces that lot by the returned
  quantity after checking the lot balance.
- Completion writes an `out` inventory movement with
  `reference_type = 'supplier_return'` and links it to the return.
- Replacement and credit dispositions create one Operations recovery task keyed by
  the return id. Scrap dispositions do not.

## Three-way match

`GET /api/v1/private/procurement/purchase-orders/:id/three-way-match` now combines:

1. **Purchase order lines** — ordered quantity per line.
2. **Physical evidence** — legacy delivery rows plus accepted inbound receipts,
   minus completed supplier returns.
3. **Invoices** — non-draft, non-cancelled invoices linked to the PO. Standard
   invoices and debit notes add value; credit notes subtract. The comparison uses
   pre-tax goods value (`subtotal - discount_amount`) with a 0.5% tolerance (at
   least one currency unit).

Discrepancy types:

| Type | Meaning |
| --- | --- |
| `UNDER_RECEIPT` | Net received quantity is below the ordered line quantity |
| `OVER_RECEIPT` | Net received quantity exceeds the ordered line quantity |
| `MISSING_INVOICE` | No countable invoice exists for a PO with a positive value |
| `PRICE_VARIANCE` | Net invoice value differs from PO value beyond tolerance |

The response keeps the legacy `receipt` field for compatibility and adds
`receipts`, `invoices` and a `summary` containing ordered/received/returned/net
quantities plus PO, invoice, credit and debit totals.

## API

Base: `/api/v1/private/inbound` (all workspace-scoped).

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/plans/:id/returnable-receipts` | Receipts with unreserved accepted stock |
| GET | `/plans/:id/returns?page=1` | Return history for one plan |
| POST | `/plans/:id/returns` | Request a return; requires `client_request_id` |
| POST | `/plans/:id/returns/:returnId/approve` | Requires `version`; approver ≠ requester |
| POST | `/plans/:id/returns/:returnId/complete` | Requires `version`; moves stock |
| POST | `/plans/:id/returns/:returnId/cancel` | Requires `version` and `reason` |
| GET | `/returns?status=&disposition=&q=&page=&limit=` | Workspace register |
| GET | `/returns/summary` | Counts by status plus open/total |

Create payload:

```json
{
  "receipt_id": "uuid",
  "quantity": 2,
  "reason": "quality",
  "disposition": "replacement",
  "notes": "Two units failed incoming inspection",
  "client_request_id": "uuid"
}
```

`client_request_id` is unique per workspace. Replaying the same canonical payload
returns the original return with `idempotent_replay: true`; reusing the key for a
different payload returns `409 Conflict`.

All mutations require `inbound:write`. Reads require `inbound:read`. Only owners,
workspace admins and procurement managers can write.

## Database safety

`SupplierReturns20261129120000` creates the table, unique request index and lookup
indexes. A PostgreSQL trigger (`TRG_inbound_return_quantity`) rejects any insert or
quantity/status update that would make non-cancelled returns exceed the receipt's
accepted quantity, including writes from an older application release. The trigger
ignores cancelled rows so cancellation releases the claim. Migration rollback drops
only the return table, function and trigger.

## Verification

- `backend/src/inbound/supplier-return.util.spec.ts` covers fixed-point returnable
  arithmetic, net receipt evidence and the lifecycle.
- `backend/test/inbound.integration.cjs` covers request idempotency, conflicting
  replay, over-return rejection, independent approval, completion stock/lot
  reduction, movement creation, cancellation-safe returnable balances and
  three-way match behavior with and without invoices and returns.
- Backend Jest suite and frontend type-check/build must pass before deployment.

## Known boundaries

- Returns are claims against accepted receipt stock only. There is no direct
  purchase-order cancellation reversal or un-receipt operation.
- Supplier-side acknowledgement of a replacement/credit is tracked through the
  generated Operations task, not a supplier portal workflow.
- Invoice matching is document-level because invoice line items are free-form.
- Returns do not rewrite PO `received_quantity`; downstream consumers that need
  physical net receipts must use the three-way match summary or subtract completed
  returns themselves.
