# IndNetGlobal — Expansion Cycle 2026-12-17

Three previously absent enterprise subsystems were designed, implemented,
integrated and verified. Each module has real backend logic, tenant-scoped
persistence, an additive PostgreSQL migration, pure-math unit tests, a workspace
page, sidebar navigation, audit events, domain events and explicit state machines.
No placeholder actions or dead endpoints were introduced.

## 1. Vendor-Managed Inventory & Consignment (`/workspace/vmi`)

**Backend** `backend/src/vendor-managed-inventory/` · **API** `/api/v1/private/vmi`

Six entities: `vmi_agreements`, `vmi_stock_pools`, `vmi_consumption_events`,
`vmi_replenishment_signals`, `vmi_settlements`, `vmi_stock_movements`.

The pure-math core (`vmi-math.util.ts`) implements 30-day weighted consumption
velocity, min/max replenishment with a lead-time demand and safety-stock guard,
oversubscription detection when reservations exceed stock, stock-health bands,
closed-window settlement aggregation with per-line money rounding and tax, and
aged-consumption buckets with value.

Workflows: draft → active → suspended/terminated agreements; register a SKU pool
with an opening stock movement; receive, consume and adjust stock with an
append-only signed ledger; consumption decrements on-hand atomically and never
exceeds free-to-promise stock; optional auto-replenishment generates draft
signals from velocity; signals follow draft → sent → acknowledged → fulfilled
with a mandatory PO reference to fulfil; period settlements freeze only
unsettled in-window consumption and follow draft → approved → paid/disputed.

**Migration** `20261217000000-VendorManagedInventory.ts` (6 tables, tenant and
business-key uniqueness, status/quantity checks, reversible).

## 2. Product Information Management & Channel Syndication (`/workspace/pim`)

**Backend** `backend/src/product-information/` · **API** `/api/v1/private/pim`

Six entities: `pim_attribute_definitions`, `pim_product_records`, `pim_channels`,
`pim_translations`, `pim_syndication_runs`, `pim_change_logs`.

`pim-math.util.ts` validates governed attributes across text/number/boolean/enum/
date/url types, ranges, regexes and allowed values; computes weighted
completeness (core fields, attributes, media, locale coverage) with A–F grades;
builds a capped deterministic variant matrix; diffs whitelisted fields; and maps
channel field maps while blocking on missing required attributes.

Workflows: define and activate attributes; create and update product records with
an immutable before/after change log; enforce a real approval gate (no validation
errors, ≥80% completeness, approved English translation); publish; generate
variants; upsert translations with automatic score refresh; configure a channel;
and run deterministic payload generation that records per-product successes and
failures. Syndication is explicitly an export engine — no external HTTP delivery
is claimed.

**Migration** `20261217010000-ProductInformationManagement.ts` (6 tables,
reversible).

## 3. Supplier Order Collaboration (`/workspace/order-collaboration`)

**Backend** `backend/src/order-collaboration/` ·
**API** `/api/v1/private/order-collaboration`

Six entities: `order_acknowledgements`, `acknowledgement_lines`,
`advance_shipping_notices`, `asn_packages`, `delivery_appointments`,
`order_collaboration_events`.

`collaboration-math.util.ts` reconciles ordered vs confirmed lines (shortfall,
excess, backordered/rejected lines, date variance, low/medium/high risk), checks
ASN package counts/duplicates/quantities and volumetric (cm³/5000) chargeable
weight, and scores delivery punctuality against a dock window with a 24-hour
decay.

Workflows: request a PO acknowledgement with lines → supplier confirms or rejects
with a reason → confirmation stores a persisted reconciliation; create an ASN
from a confirmed acknowledgement with package declarations → dispatch is blocked
while validation issues remain or a carrier is missing → received is a terminal
advisory state; book a dock slot on a sent ASN with overlapping-window detection
on the same site/dock → confirmed → checked_in (punctuality scored) → completed
or missed. Every action appends to a shared event timeline. ASNs never post an
inventory receipt or rewrite PO received counters.

**Migration** `20261217020000-OrderCollaboration.ts` (6 tables, reversible).

## Integration & quality

- Registered `VmiModule`, `PimModule` and `OrderCollaborationModule` in
  `backend/src/app.module.ts`; added three feature-gated sidebar entries and
  three fully data-bound workspace pages with tabs, summary strips, filters,
  create/action modals, empty and loading states.
- Organisation isolation on every read/write: `organization_id` always comes from
  `req.user`; document numbers are server-generated; update bodies go through
  explicit whitelists; RBAC guards and `ParseUUIDPipe` on every id; multi-table
  writes use `dataSource.transaction()`; every mutation writes an `AuditService`
  event and emits a domain event after commit through the optional webhook bus.
- **Verification**: 35 new Jest tests across 6 suites; type-check reports no
  errors in the new backend modules, migrations, frontend pages or sidebar
  integration. Unrelated pre-existing errors elsewhere in the shared tree are
  outside this change set; no whole-project green build is claimed.

## Known boundaries

- VMI replenishment uses configured min/max and observed consumption only — no
  live demand feed; ownership transfer is represented by consumption events, not
  a posted supplier invoice. Settlements aggregate stored draws, not tax-engine
  output.
- PIM syndication generates and stores payloads locally; it does not authenticate
  with or publish to external marketplaces. Completeness weights are equal per
  check rather than a customer-specific quality model.
- Order collaboration is pre-advice: an ASN does not create an inbound receipt,
  a dock appointment does not reserve physical yard capacity beyond time-window
  conflict checks, and punctuality is a linear score against the booked slot.
- No signed-in browser QA, load-test coverage or certification is claimed.
