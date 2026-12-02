# Ecosystem Expansion Cycle — P-Card, Dynamic Discounting & RMA Lifecycle

This cycle adds three new, fully integrated backend domains and three matching
frontend workspaces. No previous module was removed or rewritten; existing
capabilities were left intact.

## 1. Procurement Card Management (`backend/src/pcard/`)

**Why:** no dedicated corporate/procurement-card ecosystem existed. Card spend
was previously unmodelled, so policy enforcement, maverick-spend measurement
and statement reconciliation were impossible.

- **Entities** (`entities/pcard.entity.ts`): programs, cards (masked PAN only),
  policy rules, transactions, violations, statements, reconciliations — all
  tenant-scoped and indexed.
- **Service** (`pcard.service.ts`): program/card/rule CRUD, freeze/unfreeze/close,
  batched feed import (max 500 rows/request) with FX normalisation, automatic
  policy evaluation (MCC allow/block lists, merchant blocklist, per-txn and
  monthly caps, velocity, split-purchase detection, category caps), PO/invoice
  matching, disputes, statement generation from cycle-day boundaries, closing
  with payments, reconciliation with match-rate metrics, violation resolution
  workflow and four analytics views.
- **Controller** (`pcard.controller.ts`): 29 endpoints at
  `/api/v1/private/pcard` guarded by JWT + org scope + RBAC.
- **Automation**: daily 02:00 cron generates due statements per card.
- **Pure logic** (`pcard-math.util.ts` + spec): PAN masking, MCC classification,
  rule engine, statement period arithmetic, totals and match rate.

## 2. Dynamic Discounting (`backend/src/dynamic-discounting/`)

**Why:** early-payment discounting was identified as a missing capability in
the previous expansion summaries. The platform could record payments but not
monetise payment timing.

- **Entities**: discount programs (APR target, discount band, early-day window,
  supplier enrolment, budget), offers, executed payments, supplier profiles.
- **Service**: program CRUD, budget-aware offer generation from invoice due
  dates, APR-based discount curve, duplicate/enrolment/window/budget checks,
  accept/decline/void/pay lifecycle with captured-savings accounting, supplier
  participation statistics, summary, by-supplier and 30-day cash forecasting.
  Daily 01:00 cron expires stale offers.
- **Controller**: 16 endpoints at `/api/v1/private/dynamic-discounting`;
  payment capture is restricted to admin/finance roles.
- **Pure logic** (`discounting-math.util.ts` + spec): effective APR, target-APR
  to discount inversion, curve recommendation with clamps, savings summary and
  committed-cash forecast.

## 3. RMA & Reverse Logistics (`backend/src/returns/`)

**Why:** the existing `return-management` module covers basic returns; this
module adds the full reverse-logistics lifecycle with disposition economics and
inventory restock.

- **Entities**: reason catalogue (auto-seeded with 10 standard reasons),
  return authorisations, line items, inspections, carrier shipments, daily
  analytics snapshots.
- **Service**: RMA numbering, request → approve/reject → receive → inspect →
  disposition → complete → cancel workflow; disposition-aware recovery
  valuation (restock 100%, supplier return 80%, repair 60%, liquidate 30%,
  scrap 0%); inventory restock into matching SKU; credit memo reference,
  refund calculation, SLA states, reason/supplier analytics; daily 03:00
  analytics snapshot cron.
- **Controller**: 18 endpoints at `/api/v1/private/rma-lifecycle` (unique path,
  no collision with the pre-existing `/private/returns` controller).
- **Pure logic** (`returns-math.util.ts` + spec): recovery fractions, aggregate
  recovery, SLA classification, sequential RMA numbers.

## Integration & quality

- All three modules are registered in `backend/src/app.module.ts`, import
  `AuditModule`, and emit tenant-scoped audit events for every mutation.
- Guards: `JwtAuthGuard`, `OrgScopeGuard`, `RolesGuard` with read/write/finance
  role separation.
- New production migration `20261230050000-DynamicDiscountingRmaLifecycle.ts`
  creates all new tables and indexes additively (no-op on SQLite).
- Frontend workspaces: `/workspace/pcard`, `/workspace/dynamic-discounting`,
  `/workspace/rma-lifecycle`; each is linked in the sidebar and feature-gating
  map, uses the shared axios client and existing UI component library, and
  exposes create + action + analytics workflows (not read-only shells).
- Verification: `tsc -p tsconfig.build.json --noEmit` reports **no errors in
  any of the new modules**; all 13 new unit tests pass. Pre-existing errors in
  unrelated legacy modules remain unchanged by this cycle.
