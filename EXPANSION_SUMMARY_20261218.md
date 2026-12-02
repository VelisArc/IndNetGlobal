# IndNetGlobal — Expansion Cycle 2026-12-18

Three previously absent enterprise subsystems were designed, implemented,
wired into navigation and verified. Every module has real backend logic,
tenant-scoped persistence, an additive PostgreSQL migration, pure-math unit
tests, a data-bound workspace page, sidebar navigation, audit events and
webhook domain events. No placeholder actions or dead endpoints were added.

## 1. Workforce Management & Payroll (`/workspace/workforce`)

**Backend** `backend/src/workforce-management/` · **API** `/api/v1/private/workforce`
**Migration** `20261218000000-WorkforceManagement.ts` (6 tables, reversible)

Entities: `workforce_employees`, `workforce_shifts`, `workforce_time_entries`,
`workforce_leave_requests`, `workforce_payroll_periods`, `workforce_payslips`.

`workforce-math.util.ts` computes clock work minutes with capped breaks,
bucketed overtime beyond a configurable threshold, leave accrual with
carry-forward caps, progressive income-tax slabs, payslip components where
net always equals gross less deductions, salary proration, attendance scoring
and chargeable leave days excluding weekends and holidays.

Workflows: employee master → shifts → draft clock entries (automatic overtime)
→ approval; leave requests compute chargeable days at creation, then submit →
approve with overlap and balance guards; payroll periods are created →
calculated (transactional payslip rebuild from approved entries and leaves,
including overtime pay and tax) → approved → paid → locked. Approved and paid
periods propagate status to their payslips. Every write is audited and emits a
domain event.

## 2. Customs & Cross-Border Trade Compliance (`/workspace/customs`)

**Backend** `backend/src/customs-trade/` · **API** `/api/v1/private/customs`
**Migration** `20261218010000-CustomsTradeCompliance.ts` (6 tables, reversible)

Entities: `customs_hs_classifications`, `customs_declarations`,
`customs_duty_assessments`, `customs_screenings`, `customs_origin_certificates`,
`customs_events`.

`customs-math.util.ts` builds CIF assessable values from incoterms, calculates
duty/cess on value and tax on the duty-inclusive base, applies de minimis
thresholds, validates and canonicalises HS codes, screens counterparties by
normalised token overlap against a supplied watchlist, checks certificate
validity and produces an additive risk score with human-readable reasons.

Workflows: declaration → classify against an active HS code → assess duty
(draft) → confirm → paid → screen (blocked dispositions force a hold) →
record/verify certificate of origin → clear. Clearance is blocked by unpaid
duty, a blocked screening, a missing import certificate, a critical risk band
or missing documents; attempts persist the hold and its reasons. An append-only
event timeline records every transition.

## 3. Bill of Materials, Kitting & Assembly (`/workspace/bom`)

**Backend** `backend/src/bill-of-materials/` · **API** `/api/v1/private/bom`
**Migration** `20261218020000-BillOfMaterials.ts` (6 tables, reversible)

Entities: `bom_headers`, `bom_lines`, `bom_kits`, `bom_assembly_orders`,
`bom_component_consumptions`, `bom_events`.

`bom-math.util.ts` performs depth-first multi-level explosion with wastage,
yield conversion, cycle detection and a node cap; finds where-used parents;
checks kit feasibility against free stock; grades assembly yield; and suggests
lead-time/safety-stock replenishment.

Workflows: create a draft BOM with lines → activate (cycle-checked) → define a
kit → create an assembly order with a stock feasibility snapshot → release is
blocked while any component is short → start → issue components → complete with
a persisted yield score. Where-used and explosion previews are read endpoints;
replenishment suggestions reuse the same requirement set. All mutations write
audit events and an entity timeline.

## Integration

- `WorkforceModule`, `CustomsModule` and `BomModule` are registered in
  `backend/src/app.module.ts`.
- Three feature-gated sidebar entries and three fully data-bound workspace
  pages (tabs, summary strips, filters, action modals, empty/loading states)
  were added under `frontend/src/app/workspace/`.
- Organisation isolation on every read/write; organisation id always comes
  from `req.user`; document numbers are server-generated; update bodies use
  explicit whitelists; RBAC guards on every endpoint; multi-table writes use a
  transaction; every mutation writes an `AuditService` event and emits a
  domain event through the optional webhook bus.
- **Verification**: 28 new Jest tests across 3 suites all pass. All three
  backend modules type-check with no errors of their own, and all three
  frontend pages plus the sidebar type-check cleanly.
- **Build caveat**: a whole-repository `npm run build` is currently red because
  of pre-existing, unrelated modules imported by the reconciled
  `app.module.ts` (audit/auth/category-management and other modules contain
  camelCase/snake_case and syntax errors from earlier work). No errors are
  reported in the three modules in this cycle. A full green build is not
  claimed.

## Known boundaries

- Payroll uses the configured pay components and progressive tax slabs in this
  module; it does not post to the general ledger or file statutory returns.
- Customs screening matches only against a caller-supplied watchlist; it does
  not subscribe to a live sanctions feed. Duty is computed from stored rates,
  not from a external tariff service.
- Assembly stock feasibility uses the stock snapshot supplied by the caller;
  it does not reserve inventory in the inventory module.
- No signed-in browser QA, load testing or certification is claimed.
