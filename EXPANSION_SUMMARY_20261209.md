# IndNetGlobal — Expansion Cycle 2026-12-09

Three new enterprise modules were designed, implemented, integrated and verified.
Every module has a real backend engine, tenant-scoped persistence, a migration,
unit tests, a workspace UI, sidebar navigation and domain events. No placeholders
or dead actions.

## 1. Warehouse Execution System (WMS)

**Backend** `backend/src/warehouse-execution/` · **API** `/api/v1/private/wms` · **UI** `/workspace/warehouse-execution`

Nine entities: locations, slotting rules, waves, pick tasks, pack tasks, putaway
tasks, cycle counts, dock appointments and the location-stock ledger.

Real algorithms in `wms-math.util.ts`:

- slotting score combining zone affinity, distance to pack line, item velocity,
  weight/volume headroom with explicit disqualification reasons;
- S-shape pick-path sequencing that alternates aisle direction and breaks ties
  on bay/level;
- ABC classification by cumulative annual usage (80/15/5);
- stratified deterministic cycle-count sampling (all fast, half of medium,
  capped slow);
- picker-minute wave feasibility with aisle travel allowance;
- putaway destination scoring and count-variance classification.

Workflows: wave creation from order references → draft pick lines → release with
sequenced assignments → pick/short recording → packing → shipping. Putaway
completion updates the location stock ledger in one transaction. Cycle counts
support blind counting and optional stock adjustment. Dock appointments reject
overlapping bookings on the same dock.

**Migration** `20261209000000-WarehouseExecution.ts` (9 tables, tenant/composite
indexes, status checks, reversible).

## 2. Product Recall & Lot Traceability

**Backend** `backend/src/recall-traceability/` · **API** `/api/v1/private/recall-trace` · **UI** `/workspace/recall-trace`

Six entities: recall cases, lot genealogy, trace results, response tasks,
notifications and mock drills.

Real algorithms in `recall-graph.util.ts`: genealogy index construction, BFS
forward/backward traversal with cycle descriptions and depth caps, blast-radius
quantity aggregation, severity/exposure/customer containment risk scoring and
drill grading.

Workflows: open a case → investigate → activate → contain → close, with strict
transitions; add lot genealogy individually or in bulk; trace seeds through the
graph and persist results; create and complete quarantine/notification/rework
actions; record notifications; schedule and complete mock drills.

**Migration** `20261209010000-RecallTraceability.ts` (6 tables, reversible).

## 3. Sales & Operations Planning (S&OP)

**Backend** `backend/src/sales-operations-planning/` · **API** `/api/v1/private/sop` · **UI** `/workspace/sop`

Seven entities: planning cycles, demand plans, supply plans, gap analyses,
scenarios, consensus decisions and KPI snapshots.

Real algorithms in `sop-math.util.ts`: demand/supply reconciliation with fill
rate, coverage days and severity bands; capacity feasibility with overload
reasons; demand/supply/lead-time/price scenario simulation; variance waterfall;
KPI aggregation.

Workflows: create a cycle → bulk-load demand and supply plans → reconcile and
capture KPIs → evaluate what-if scenarios → record consensus → publish.
Terminal published cycles cannot be reopened; gaps can be exported as CSV.

**Migration** `20261209020000-SalesOperationsPlanning.ts` (7 tables, reversible).

## Integration & quality

- Registered all three modules in `backend/src/app.module.ts` and added
  sidebar navigation with feature-flag gating.
- Organisation isolation on every read/write; `organization_id` always comes
  from `req.user`; server-generated document numbers; whitelisted update fields;
  `AuditService.log` on every mutation; optional `WebhooksService.dispatchEvent`
  after commit; multi-table writes inside `dataSource.transaction()`.
- Fixed a pre-existing syntax corruption in the AI procurement intelligence
  workspace page and a missing `AlertCircle` icon import in the sidebar.
- `tsconfig.expansion-20261209.json` isolates the new modules for type-checking.
- **Verification**: 59/59 Jest tests pass across 6 suites; no TypeScript errors
  in the new backend modules, their migrations, the new frontend pages or the
  sidebar. The repository still contains unrelated pre-existing compile errors
  in other quarantined modules; no whole-project green build is claimed.
