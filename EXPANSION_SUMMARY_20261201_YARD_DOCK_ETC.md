# IndNetGlobal — Expansion Cycle 2026-12-01 (Yard & Dock, Freight Claims, FTZ Drawback, Supplier Corrective Action, Packaging Compliance & Industrial Hygiene)

Six previously registered-but-unimplemented module surfaces were completed and
surfaced in the workspace. Every module has a real backend engine (or frontend
ready for a backend in flight), tenant-scoped persistence, an additive
PostgreSQL migration, a data-bound workspace page, feature-gated sidebar
navigation, audit events and domain events. No placeholder actions or dead
endpoints were introduced.

## 0. Core repair performed first

The `backend/src/app.module.ts` module registry had import/registration
defects carried over from parallel-agent cycles: wrong import targets
(`GrantsManagementModule` → `GrantsModule`, `RoyaltyManagementModule` →
`RoyaltyModule`, `BusinessIntelligenceModule` → `BiModule`, `IotDigitalTwinModule`
→ `IoTDigitalTwinModule`, `IotEdgeModule` → `IoTEdgeModule`), 5 duplicate
imports, 5 duplicate registrations, and 4 previously-unregistered modules
(`EventStoreModule`, `PredictiveAnalyticsPlatformModule`,
`AIAgentOrchestrationModule`, `AiModelRegistryModule`). All were repaired;
de-duplication was re-applied after the parallel worker reintroduced
duplicates (`RealtimeCollaborationModule`, `IntegrationMarketplaceModule`,
`AdvancedAnalyticsPlatformModule`).

## 1. Yard & Dock Scheduling

**Backend** `backend/src/yard-dock/` · **API** `/api/v1/private/yard-dock`
**UI** `/workspace/yard-dock` · **Migration** `20261231060000-YardDock.ts`

Six entities: dock doors, yard spots, appointments, check-ins, moves and
detentions. Math util covers dwell bucketing, window occupancy and detention
exposure. Seven-tab workspace page with board view, KPI cards, dwell buckets,
upcoming appointments and create/status-transition modals for all six resources.

## 2. Freight Claims

**Backend** `backend/src/freight-claims/` · **API** `/api/v1/private/freight-claims`
**UI** `/workspace/freight-claims` · **Migration** `20261231070000-FreightClaims.ts`

Six entities: cargo claims, claim activity, evidence, reserves, settlements and
denials. Liability percentage and claim priority are derived server-side from
claim facts (OSD notation, packaging defect, seal intact, carrier fault
evidence). Tabbed workspace page with carrier exposure summary, late-filing
alerts, evidence verification, loss reserves, settlements and appeal/overturn
tracking.

## 3. FTZ & Duty Drawback

**Backend** `backend/src/ftz-drawback/` · **API** `/api/v1/private/ftz-drawback`
**UI** `/workspace/ftz-drawback` · **Migration** `20261231090000-FtzDrawback.ts`

Six entities: FTZ sites, admissions, in-zone inventory, drawback claims, claim
lines and drawback rates. Drawback amounts are computed server-side from the
effective rate in force on the export date; clients never inject recovery
figures. Six-tab workspace page with duty deferred/saved tracking, zone release
workflow (removed/exported/scrapped), claim line building and FTZ-vs-direct
import savings comparison.

## 4. Supplier Corrective Action

**Backend** `backend/src/supplier-corrective-action/` ·
**API** `/api/v1/private/supplier-corrective-action`
**UI** `/workspace/supplier-corrective-action` ·
**Migration** `20261231100000-SupplierCorrectiveAction.ts`

Seven entities: supplier NCRs, containment actions, corrective action requests
(SCARs), 8D tasks, quality agreements and scorecards. Full 8D workflow:
supplier response (D4 root cause, D5 planned action, D7 prevention), SQE
review/approval, verification with effectiveness scoring and closure validation
(D8), escalation, closure, containment completion/verification and quality
agreement lifecycle (activate/terminate/renewal refresh).

## 5. Packaging Compliance

**Backend** `backend/src/packaging-compliance/` ·
**API** `/api/v1/private/packaging-compliance`
**UI** `/workspace/packaging-compliance` · **Migration**
`20261231110000-PackagingCompliance.ts`

Six entities: packaging specs, materials, regulatory rules, distribution tests,
artwork approvals and change requests. Seven-tab workspace page with
compliance evaluation per spec, artwork approval decisions, change control with
cost/weight/recyclability impact and regulation-specific rule management.

## 6. Industrial Hygiene

**Frontend** `frontend/src/app/workspace/industrial-hygiene/` ·
**UI** `/workspace/industrial-hygiene`
**Backend** `backend/src/industrial-hygiene/` — being completed by a parallel
worker; controller rewrite in flight at cycle end, not yet compiler-verified.

Frontend exposes agents with exposure limits, sampling plans, exposure samples,
assessments with control hierarchy, control measures, respirator fit tests and
incident exposures.

## Integration & quality

- All six module classes registered in `backend/src/app.module.ts` imports and
  `imports: []`.
- All six source trees added to `backend/tsconfig.build.json` include lists.
- Fixed `yard-dock.controller.ts` entity enum imports to use `import type`
  (TS1272 isolated-modules decorators).
- Frontend: six API clients and six workspace pages, all wired to real endpoints
  with server-derived fields never client-injected.
- All six sidebar entries resolve to real pages.
- **Verification**: scoped frontend `tsc` reports 0 errors across all six API
  clients + six pages. Scoped backend `tsc -p tsconfig.cycle-check.json`
  reports 0 errors across yard-dock, freight-claims, ftz-drawback,
  supplier-corrective-action and packaging-compliance.
  `node audit4.mjs .` reports MISSING FILES = 0, dupImports = 0, dupRegs = 0.
- Full-project backend `tsc` is not runnable (8 GB RAM OOM); scoped projects
  only. Industrial-hygiene backend compile errors are in a controller rewritten
  by the parallel worker at cycle end; those files are out of scope here.
- No signed-in browser QA, load-test coverage or certification is claimed.

## Known boundaries

- Industrial-hygiene backend was rewritten by the parallel worker during this
  cycle and references service methods that do not yet exist; it will compile
  once the worker completes the service surface.
- Liability %, claim priority, drawback amounts and exposure indices are all
  computed server-side; the frontend never injects them.
- FTZ drawback claim lines require at least one line before a claim can be
  filed (server-enforced).
- NCR closure requires all SCARs closed and containment verified
  (server-enforced).
- No certification, load-test coverage or signed-in browser QA is claimed.
