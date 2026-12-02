# Expansion cycle — Supplier Diversity & Inclusion Programme

This cycle adds a genuinely new enterprise procurement capability to the
IndNetGlobal ecosystem and rehabilitates quarantined modules that were already
implemented but excluded from the production build.

## New module: `supplier-diversity`

Enterprise buyers increasingly run supplier-diversity programmes: they register
ownership claims, collect independently verified certificates, set spend goals,
require participation in tenders, and report attainment. No existing module in
this repository covered that workflow. The new module is additive and isolated
by `organization_id` on every read and write.

### Backend

| File | Purpose |
| --- | --- |
| `backend/src/supplier-diversity/entities/supplier-diversity.entity.ts` | Six entities with check constraints and indexes: `DiversitySupplierProfile`, `DiversityCertification`, `DiversitySpendGoal`, `DiversityTenderRequirement`, `DiversityAssessment`, `DiversityProgramConfig`. |
| `backend/src/supplier-diversity/supplier-diversity-math.util.ts` | Pure scoring maths: ownership/category strength, certification validity and scoring, transparency, supplier-base resilience, weighted assessment score and bands, goal attainment and gap, tender participation (60/40), period keys/windows, least-squares trend and spend aggregation. |
| `backend/src/supplier-diversity/supplier-diversity.service.ts` | Full lifecycle: profile registration and independent verification (self-verification blocked), certification ledger with date validation, daily expiry sweep with profile downgrade, goal calculation from real purchase orders joined to verified supplier profiles, tender rules with an award-eligibility check, evidence-backed assessments, dashboard, programme config and CSV export. |
| `backend/src/supplier-diversity/supplier-diversity.controller.ts` | 30 REST endpoints under `api/v1/private/supplier-diversity` with JWT, org scope and role guards. |
| `backend/src/supplier-diversity/supplier-diversity.module.ts` | Registers TypeORM entities (including `PurchaseOrder` for spend), `AuditModule` and the daily cron scheduler. |
| `backend/src/migrations/20261210020000-SupplierDiversity.ts` | Six additive PostgreSQL tables with checks, uniqueness and query indexes; safe no-op on SQLite. |

### Tests

`supplier-diversity-math.util.spec.ts` and `supplier-diversity.service.spec.ts`
add 32 passing tests covering validation rejections, transition guards,
self-verification, certification date ordering, expiry sweep downgrade,
real purchase-order spend calculation, attainment forecasting and volatility,
assessment evidence and RFC-style CSV escaping.

### Frontend

`frontend/src/app/workspace/supplier-diversity/page.tsx` provides six tabs —
Overview, Supplier Profiles, Certifications, Spend Goals, Tender Rules and
Assessments — with summary KPIs, filtered registers, create modals, real action
buttons wired to the API, loading skeletons, empty states and toast feedback.
The route is registered in the workspace sidebar behind the procurement feature
flag.

### Deep integration

`SourcingService.awardBid` now injects `SupplierDiversityService` as an optional
dependency and checks `checkAwardEligibility(orgId, rfxId)` before opening the
award transaction. When an RFx has a tender rule with `enforce_on_award` enabled
and the participation/award targets are unmet, the award is rejected with a
`ConflictException` naming the reason. The dependency is optional, so the
sourcing module keeps working when the diversity module is absent.

### Goal forecasting

`GET /goals/:id/forecast` projects the final period attainment from the
observed run rate, widens the projection band using the coefficient of variation
of daily purchase-order spend, and classifies the goal as `on_track`, `at_risk`,
`off_track` or `insufficient_data`. It returns concrete remediation actions and
never mutates the stored goal. The frontend Goals tab renders the projection,
range, observed fraction, volatility, confidence and actions on demand.

## Verification performed

* `tsc -p backend/tsconfig.diversity.json` — 0 errors for the new backend module.
* `jest src/supplier-diversity --runInBand` — 32/32 tests passing.
* `tsc -p frontend/tsconfig.diversity.json` — 0 errors for the new page.
  The narrow helper configs (`backend/tsconfig.diversity.json`,
  `backend/tsconfig.sourcing.json`, `frontend/tsconfig.diversity.json`,
  `backend/tsconfig.batchA.json`, `backend/tsconfig.batchD.json`) exist because
  a whole-repository `tsc` run exhausts the Windows paging file while several
  agents work in parallel.
* The module is imported by `backend/src/app.module.ts`; its directory is not
  excluded by `tsconfig.build.json`, so it participates in the production build.
  New entities load automatically through `autoLoadEntities`.

## Known boundaries

* Spend is derived from purchase orders whose status is not draft/cancelled/
  rejected. A supplier counts as diverse only when a verified, active diversity
  profile is linked to the same `supplier_id`. Legacy purchase orders with no
  supplier link are reported in total spend but never as diverse spend.
* Tender participation is evaluated from supplier IDs supplied by the caller;
  the module does not infer participant diversity from RFx bid records. The
  award-eligibility endpoint is a read-only check intended for the sourcing
  workflow to consume.
* Certification evidence is a reference string and optional document URL; the
  module verifies status transitions, not the authenticity of an uploaded file.
* No certification, load-test coverage or signed-in browser QA is claimed.
