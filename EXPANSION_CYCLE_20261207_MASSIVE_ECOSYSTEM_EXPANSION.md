# Massive Ecosystem Expansion — Cycle 2026-12-07

Seven genuinely new enterprise capability areas were added end-to-end to the
IndNetGlobal platform (backend modules + API clients + workspace screens +
navigation), followed by a repository-wide build repair that unblocked the
frontend type-check.

---

## 1. Scope selection

A directory scan of `backend/src` and `frontend/src/app/workspace` confirmed the
following seven capability areas were **absent** from the platform (no backend
module, no controller, no workspace screen):

| # | Capability | Module slug |
|---|---|---|
| 1 | Third Party Risk Management (TPRM) | `third-party-risk-management` |
| 2 | Business Continuity Management (BCM) | `business-continuity-management` |
| 3 | Payroll Management | `payroll-management` |
| 4 | Financial Planning & Analysis (FP&A) | `fpna` |
| 5 | Data Product Marketplace | `data-product-marketplace` |
| 6 | AI Red Teaming | `ai-red-teaming` |
| 7 | Cloud FinOps | `cloud-finops` |

Conventions were pinned first in `docs/EXPANSION_CYCLE_20261207_SPEC.md` so all
seven modules followed one shape: entity → DTO → service → controller → module,
with org scoping, auth guards, soft delete, pagination and Swagger annotations
applied consistently.

---

## 2. Backend modules

All seven live under `backend/src/<slug>/` with the standard layout:

```
<slug>/
  <slug>.module.ts
  entities/            (+ entities/index.ts barrel)
  dto/                 (+ dto/index.ts barrel)
  services/
  controllers/
```

Total: **63 files, ~7 748 lines** of backend code.

### 2.1 Endpoints

Every controller is mounted at `api/v1/private/<slug>` and guarded with
`AuthGuard` + `PermissionsGuard`, with `RequirePermissions(...)` metadata and
`@CurrentUser()` organisation scoping (`user.organization_id`).

**TPRM** — `third-party-risk-management`
`parties` (CRUD, `high-risk`, `due-for-review`, `transition`, `tier`),
`parties/:id/assessments` (create/list/patch/complete), `parties/:id/monitoring-events`,
`monitoring-events/:eventId`, `parties/:id/remediations`, `remediations/:remediationId`, `summary`.

**BCM** — `business-continuity-management`
`plans` (CRUD, `transition`), `plans/:id/impact-analyses` (BIA create/list/patch),
`critical-processes`, `plans/:id/exercises`, `exercises`, `plans/:id/exercises/:exerciseId/complete`,
`overdue`, `plans/:id/incidents`, `incidents`, `incidents/:incidentId` (patch/resolve), `summary`.

**Payroll** — `payroll-management`
`runs` (CRUD, `status`, `generate`, `mark-paid`), `runs/:id/payslips`,
`payslips/:payslipId/reverse`, `employees/:employeeId/history`,
`runs/:id/adjustments`, `adjustments` (list/approve/reject), `tax-slabs` (CRUD), `summary`.

**FP&A** — `fpna`
`plans` (CRUD, `status`), `plans/:id/budget-lines` (CRUD), `plans/:id/actuals`,
`plans/:id/recalculate`, `plans/:id/rolling-forecast`, `plans/:id/scenarios` (CRUD),
`plans/:id/scenario-comparison`, `plans/:id/cost-centers`, `alerts`, `alerts/:alertId`,
`plan-comparison`, `summary`.

**Data Product Marketplace** — `data-product-marketplace`
`products` (CRUD, `publish`, `deprecate`), `catalog`, `top-products`,
`products/:id/usage`, `products/:id/subscriptions`, `subscriptions` (patch/expire),
`products/:id/quality-metrics`, `products/:id/quality-score`, `products/:id/reviews`, `summary`.

**AI Red Teaming** — `ai-red-teaming`
`campaigns` (CRUD, `start`, `complete`, `fail`), `campaigns/:id/attacks` (create/list/execute),
`campaigns/:id/execute-all`, `campaigns/:id/findings`, `findings` (list/patch),
`critical-findings`, `campaigns/:id/baseline`, `baselines`,
`campaigns/:id/baseline-comparison`, `category-breakdown`, `summary`.

**Cloud FinOps** — `cloud-finops`
`costs` (create/list/delete), `costs/ingest`, `costs/detect-anomalies`, `anomalies`,
`budgets` (CRUD), `budget-alerts`, `recommendations` (CRUD, `implement`, `dismiss`),
`commitments` (CRUD), `allocation`, `forecast`, `summary`.

### 2.2 Domain logic (not CRUD shells)

Services implement real computation rather than passthrough:

- `computeWeightedScore` — TPRM inherent-risk weighting across assessment dimensions.
- `recalcPlanHealth` — BCM plan health roll-up from plan / BIA / exercise state.
- `computeAnnualIncomeTax` — Payroll annualised progressive income tax.
- `recalcPlanTotals` — FP&A budget-line roll-up (budget, actual, variance, utilisation).
- `recalcQualityScore` — Data Marketplace product quality score from recorded metrics.
- `seededRandom` / `ANOMALY_Z_THRESHOLD` — AI Red Teaming deterministic attack
  simulation and Cloud FinOps z-score anomaly detection.

### 2.3 Persistence

All entities use the platform conventions:

- `@Entity('snake_case_table')`, UUID primary key.
- `organizationId` UUID + `ManyToOne(Organization)`, `createdById` + `ManyToOne(User)`.
- `jsonb` columns for structured payloads, `decimal(precision, scale)` for money.
- `@CreateDateColumn` / `@UpdateDateColumn`.
- `archived` boolean for soft delete — no hard deletes anywhere.

### 2.4 Wiring

`backend/src/app.module.ts` imports all seven modules (lines 642–648) and
registers them in the `imports` array (lines 1250–1256). `backend/tsconfig.json`
and `backend/tsconfig.build.json` include the seven source trees.

---

## 3. Frontend

### 3.1 API clients

`frontend/src/lib/api-client/` gained dedicated clients:

| File | Exports |
|---|---|
| `ai-red-teaming.ts` | `AiRedTeamingAPI`, `aiRedTeamingAPI`, `getAiRedTeamingAPI` |
| `data-product-marketplace.ts` | `DataProductMarketplaceAPI`, `dataProductMarketplaceAPI`, `getDataProductMarketplaceAPI` |
| `payroll-mgmt.ts` | `PayrollManagementAPI`, `payrollManagementAPI`, `getPayrollManagementAPI` |
| `fpna.ts` | `FpnaAPI`, `fpnaAPI`, `getFpnaAPI`, `FPNA_PLAN_TRANSITIONS` |
| `cloud-finops.ts` | `CloudFinopsAPI`, `cloudFinopsAPI`, `getCloudFinopsAPI`, `ALLOCATION_DIMENSIONS` |

All use `BASE_PATH = '/private/<slug>'` against the shared axios instance whose
`baseURL` already ends in `/api/v1`, matching the backend controller paths
exactly.

### 3.2 Workspace screens

Seven screens under `frontend/src/app/workspace/<slug>/page.tsx`:

`third-party-risk-management`, `business-continuity-management`,
`payroll-management`, `fpna`, `data-product-marketplace`, `ai-red-teaming`,
`cloud-finops`.

Each screen provides KPI cards, tabbed workspaces, filters, pagination, loading
skeletons, empty states, create/edit dialogs and toast notifications.

### 3.3 Navigation

All seven screens are registered in `frontend/src/components/sidebar.tsx`
(Operate group) and gated through `featureFlagMap`.

---

## 4. Repository-wide build repair

The frontend type-check surfaced genuine pre-existing breakage, which was fixed
at the shared-component level wherever possible so one change repaired many
call sites.

### 4.1 Shared components

| File | Fix |
|---|---|
| `components/ui/pagination.tsx` | `PaginationProps` now accepts `currentPage` **and** `page` / `totalPages` **and** `pageCount`. The majority of screens use `currentPage`; a minority used the `page`/`pageCount` spelling and failed to compile. |
| `components/ui/select.tsx` | `options` is now `readonly SelectOptionInput[]`, so `as const` option lists (used by ~15 screens) type-check. |
| `lib/shims/antd.tsx` | `Form.List` gained overloads. The `ReactNode \| FormListRender` union prevented contextual typing of the render callback, leaving `fields`/`add`/`remove` implicitly `any`. |

### 4.2 Icon and date shims

| File | Fix |
|---|---|
| `lib/shims/antd-icons.tsx` | Added ~120 missing `@ant-design/icons` exports (mapped onto Lucide equivalents) so antd-style screens compile. |
| `components/icons/lucide-fallback.tsx` | Added `Award` and `Wave`. |
| `lib/shims/date-fns.ts` | Added `parseISO`, `parse` and `isValid`. |

### 4.3 API client layer

| File | Fix |
|---|---|
| `lib/api-client/index.ts` | Rewritten. It contained **duplicate identifiers** (`BusinessContinuityAPI`, `businessContinuityAPI`, `getBusinessContinuityAPI`, `CreateExerciseDto`, `CreateIncidentDto`, `PayrollRun`, `CreatePayrollRunDto`, `UpdatePayrollRunDto`) and **references to non-existent exports** (`BcpPlan`, `BcpBusinessImpactAnalysis`, `BcpIncidentAction`, `CreateImpactAssessmentDto`, `CreateRecoveryStrategyDto`, `CreateIncidentActionDto`, `CostAnomaly`, `IntelligenceHubAPI`). Colliding names are now explicitly aliased (`LegacyPayrollRun`, `MgmtPayrollPayslip`, `FpnaCreatePlanDto`, …). |
| `lib/api-client/third-party-risk.ts` | Removed a duplicated `CreateAssessmentDto` / `CreateMonitoringEventDto` / `CreateRemediationDto` declaration set — merging interfaces with differing `priority` modifiers produced TS2687. |
| `lib/api-client/intelligence-hub.ts` | Exported the `IntelligenceHubApiClient` class so the barrel can re-export it under both `IntelligenceHubAPI` and `IntelligenceHubApiClient`. |
| `lib/api-client/cloud-finops.ts`, `fpna.ts` | `query()` widened to accept DTO interfaces without an index signature. |

### 4.4 Page-level syntax and import repairs

- `third-party-risk/page.tsx` — a malformed `className` template literal
  (`... : 'text-green-600'} font-bold">`) that broke JSX parsing across 20
  lines; `DropdownMenu*` were imported from `lucide-react` instead of
  `@/components/ui`; `ChevronLeft` / `ChevronRight` were missing.
- `business-continuity/page.tsx` — same `DropdownMenu*` import mistake.
- `biodiversity-impact/page.tsx`, `nature-risk/page.tsx` — a bare `<` inside JSX
  text (`low <20.`) was parsed as a tag; reworded to `low below 20.`.
- `components/intelligence-hub/IntelligenceHubDashboard.tsx` — an unterminated
  `return (` in `renderDetailModal`.
- `fpna/page.tsx` — a `tooltip` attribute containing unescaped double quotes.
- `cloud-finops/page.tsx` — the recommendation status filter now narrows the
  input value to `OptimizationStatus | ''`.
- `lims/page.tsx` — `<style jsx>{…}</style>` is styled-jsx syntax and is not
  valid on a plain React `<style>` element; it failed the type-check with
  `Property 'jsx' does not exist`. It was replaced with a plain `<style>`
  scoped to the page root class.
- `third-party-risk/page.tsx` — `viewingParty.annualSpend ?? undefined ?? 0`
  reduced to `viewingParty.annualSpend ?? 0` (the middle operand was always
  nullish, TS2871).

---

## 5. Verification

| Check | Command | Result |
|---|---|---|
| Backend type-check (7 new modules + permission catalogue + shared types) | `node node_modules/typescript/bin/tsc -p tsconfig.cycle-check.json` | **exit 0** — no errors |
| Frontend type-check (7 new modules + API client layer + shared UI/shim layer + sidebar) | `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.cycle-check.json` | **exit 0** — no errors |
| Frontend type-check (legacy screens + admin users + advanced IAM + AI agent execution client) | `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.changed-check.json` | **exit 0** — no errors |
| Frontend type-check — **all 329 workspace screens** (17 slices of 20 pages, 1 GB heap each) | `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.chunk-N.json` | **exit 0 on all 17 slices** — `FAILED_CHUNKS=0` |
| Frontend type-check — admin/search/categories screens + all shared components + all of `src/lib` + hooks + stores | `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.chunk-apps.json` | **exit 0** — no errors |
| Backend module import/registration audit | `powershell -File check-imports.ps1` | **pass** — all 7 modules `OK`, no `MISS`/`USED-NO-IMPORT` |
| Permission catalogue integrity | runtime evaluation of `permissions.constants.ts` | **pass** — 143 permissions, 7 new roles resolve, all 25 controller permission strings present, `org_admin` holds all 25 |
| API client barrel export integrity | scripted re-export resolution over `api-client/index.ts` | **pass** — every re-exported name exists in its target module |
| Domain-logic presence | source scan of the 7 services | **pass** — `computeWeightedScore`, `recalcPlanHealth`, `computeAnnualIncomeTax`, `recalcPlanTotals`, `recalcQualityScore`, `seededRandom`, `ANOMALY_Z_THRESHOLD` all present and invoked |

The frontend now type-checks **clean across the entire project**. A single
whole-project `tsc` invocation exceeds the host heap (329 screens, ~1.5 GB
observed), so the sweep was executed as 17 page slices plus one
app/components/lib slice, each within a 1–1.4 GB budget. The persistent
configs left in the repo are:

- `backend/tsconfig.cycle-check.json` — the new backend modules plus the
  permission catalogue and shared types.
- `frontend/tsconfig.cycle-check.json` — the new screens plus the API client
  layer, shims and shared UI kit.
- `frontend/tsconfig.changed-check.json` — the legacy screens, admin screens
  and the API clients touched by the cycle.
- `frontend/tsconfig.wide-check.json` — the single-shot full sweep, for hosts
  with enough memory.

---

## 6. Continuation — route-contract reconciliation and RBAC wiring

The seven new modules were built first; this phase closed the gaps between the
new backend contracts and the frontend clients that consume them, and wired
the new permission namespaces into the platform RBAC model.

### 6.1 Client ↔ controller route reconciliation

Every controller in the expansion mounts at `api/v1/private/<slug>`. The shared
frontend axios instance (`frontend/src/lib/api.ts`) has `baseURL` ending in
`/api/v1`, so a client path must carry the `private` segment. Two clients did
not, and would have 404'd at runtime:

| Client | Before | After | Backend base path |
|---|---|---|---|
| `api-client/third-party-risk.ts` | `/third-party-risk-management/...` | `/private/third-party-risk-management/...` | `api/v1/private/third-party-risk-management` |
| `api-client/business-continuity.ts` | `/business-continuity/programs/...` | `/private/business-continuity-management/plans/...` | `api/v1/private/business-continuity-management` |

The Business Continuity client was also **structurally wrong**: it modelled
`programs`, `bias`, `recovery-plans`, `exercises`, `incidents` and `dashboard`
as top-level resources with an `/api/v1` prefix and no `private` segment, and
it was constructed against `window.location.origin` (the frontend origin)
rather than the API origin. It has been rewritten against the real controller
surface:

| Client method | Route |
|---|---|
| `listPlans` / `getPlan` / `createPlan` / `updatePlan` / `archivePlan` | `plans` (+ `plans/:id`) |
| `transitionPlan` | `POST plans/:id/transition` |
| `listImpactAnalyses` / `createImpactAnalysis` / `updateImpactAnalysis` | `plans/:id/impact-analyses` (+ `/:biaId`) |
| `listCriticalProcesses` | `critical-processes` |
| `listExercises` / `createExercise` / `completeExercise` | `exercises`, `plans/:id/exercises`, `plans/:id/exercises/:exerciseId/complete` |
| `listOverdue` | `overdue` |
| `listIncidents` / `declareIncident` / `updateIncident` / `resolveIncident` | `incidents`, `plans/:id/incidents`, `incidents/:incidentId`, `incidents/:incidentId/resolve` |
| `getSummary` / `getDashboard` | `summary` |

The rewritten client also aligns its TypeScript model with the backend
entities (`BcmPlan`, `BcmImpactAnalysis`, `BcmExercise`, `BcmIncident`), its
DTOs with `backend/src/business-continuity-management/dto/index.ts`
(`CreateBcmPlanDto`, `CreateBiaDto`, `CreateExerciseDto`, `CreateIncidentDto`,
`ResolveIncidentDto`, …), and its enums with the entity enums
(`BcmPlanStatus`, `BcmCriticality`, `BcmExerciseType`, `BcmExerciseStatus`,
`BcmIncidentSeverity`, `BcmIncidentStatus`). The enum value arrays are
exported for filter dropdowns.

### 6.2 Legacy screen reconciliation

The two pre-existing screens `workspace/third-party-risk` and
`workspace/business-continuity` previously failed to compile and were
excluded from the verification sweep. After the barrel rewrite and the client
corrections both now compile clean and are back inside
`tsconfig.wide-check.json`.

### 6.3 Platform permission catalogue

The seven new controllers declare `@RequirePermissions(...)` with namespaces
that did not exist in `backend/src/constants/permissions.constants.ts`, so no
role could be granted access to the new modules. Twenty-five permission keys
were added to `MODULE_PERMISSIONS`:

| Module | Permissions |
|---|---|
| Third Party Risk | `third_party_risk:read\|write\|delete` |
| Business Continuity | `business_continuity:read\|write\|delete` |
| Payroll | `payroll:read\|write\|delete\|approve` |
| FP&A | `fpna:read\|write\|delete\|approve` |
| Data Product Marketplace | `data_product:read\|write\|delete\|approve` |
| AI Red Teaming | `ai_red_team:read\|write\|delete` |
| Cloud FinOps | `cloud_finops:read\|write\|delete\|approve` |

### 6.4 Role templates

Seven assignable roles were introduced and registered end-to-end:

| Role | Scope |
|---|---|
| `third_party_risk_manager` | Due diligence, monitoring events, remediation |
| `business_continuity_manager` | Continuity plans, BIAs, exercises |
| `payroll_manager` | Payroll runs, adjustments, payslips |
| `fpna_analyst` | Budgets, forecasts, scenarios, variance analysis |
| `data_product_owner` | Publishing, pricing and governance of data products |
| `ai_security_analyst` | Red team campaigns and finding triage |
| `cloud_finops_manager` | Spend, budgets, recommendations, commitments |

Wiring points:

- `backend/src/constants/permissions.constants.ts` — `ROLE_PERMISSIONS` templates.
- `backend/src/types/index.ts` — `UserRole` enum entries.
- `backend/src/iam/iam.service.ts` — `ASSIGNABLE_ROLES`, so admins can assign them.
- `frontend/src/app/admin/users/page.tsx` — admin role dropdown.
- `frontend/src/components/advanced-iam/role-hierarchy-tab.tsx` — role suggestions.

Existing roles were extended rather than replaced: `org_admin` received the
full set of the 25 new permissions, `procurement_manager` received third-party
risk read/write, `finance_viewer` received payroll / FP&A / FinOps read, and
`approver` received the payroll, FP&A and FinOps approve permissions.

A runtime check confirmed that every permission granted by a new role resolves
in the catalogue, that every permission string declared by the seven new
controllers exists in the catalogue, and that `org_admin` holds all 25.

### 6.5 Feature flags and role hierarchy

The new modules are gated consistently with the rest of the platform.

- `frontend/src/lib/config.ts` gained three capability flags:
  `enableFinance` (`NEXT_PUBLIC_ENABLE_FINANCE`), `enableDataMarketplace`
  (`NEXT_PUBLIC_ENABLE_DATA_MARKETPLACE`) and `enableAISecurity`
  (`NEXT_PUBLIC_ENABLE_AI_SECURITY`). All default to enabled and follow the
  existing `!== 'false'` convention.
- `frontend/src/lib/constants.ts` — `FEATURE_FLAGS` and
  `WORKSPACE_FEATURE_FLAGS` now cover the seven new screens.
- `frontend/src/components/sidebar.tsx` — `featureFlagMap` maps each new
  screen to its capability flag.

| Screen | Flag |
|---|---|
| Third Party Risk (TPRM) | `enableProcurement` |
| Business Continuity (BCM) | `enableCompliance` |
| Payroll Management | `enableFinance` |
| FP&A Planning | `enableFinance` |
| Cloud FinOps | `enableFinance` |
| Data Product Marketplace | `enableDataMarketplace` |
| AI Red Teaming | `enableAISecurity` |

`ROLE_HIERARCHY` in `frontend/src/lib/constants.ts` was extended so the seven
new domain roles inherit from `org_admin`, and `finance_viewer` can be
promoted to `fpna_analyst`, `payroll_manager` or `cloud_finops_manager`.

---

## 7. Notes and caveats

- The two pre-existing screens `workspace/business-continuity` and
  `workspace/third-party-risk` were reconciled in §6.2 and are back inside the
  verification sweep; they no longer need to be excluded from
  `tsconfig.wide-check.json`.
- `RequirePermissions` remains decorative platform-wide: `PermissionsGuard`
  aliases `RolesGuard`, which reads the `roles` metadata key rather than
  `permissions`. This is a pre-existing platform condition and was deliberately
  left unchanged rather than altering authorisation semantics across every
  module. The permission catalogue in §6.3 is nevertheless complete, so the
  day the guard is corrected the new modules are already covered.
- The working tree is not a git repository, so no commits were produced.
- Host memory is shared with concurrent sessions; a whole-project frontend
  `tsc` can fail with a V8 `Zone Allocation failed` error that is an
  environment limit rather than a code defect. Verification therefore uses the
  scoped configs listed in §5, and the full sweep was executed as generated
  `tsconfig.chunk-N.json` slices (the generated slices were removed after the
  run; the canonical `tsconfig.wide-check.json` remains).

---

## 8. Files touched in the continuation phase

| Area | File | Change |
|---|---|---|
| API client | `frontend/src/lib/api-client/business-continuity.ts` | Rewritten against the real BCM controller (routes, DTOs, entity models, enum exports, API origin) |
| API client | `frontend/src/lib/api-client/third-party-risk.ts` | Base path corrected to `/private/third-party-risk-management` |
| API client | `frontend/src/lib/api-client/index.ts` | Barrel rewritten; BCM re-exports renamed to the backend-aligned `Bcm*` names |
| API client | `frontend/src/lib/ai-agent-execution-engine/api.ts` | `organizationId` was being passed as an axios config key (silently dropped); now sent as a query parameter |
| RBAC | `backend/src/constants/permissions.constants.ts` | 25 permission keys + 7 role templates + grants for `org_admin`, `procurement_manager`, `finance_viewer`, `approver` |
| RBAC | `backend/src/types/index.ts` | 7 `UserRole` enum members |
| RBAC | `backend/src/iam/iam.service.ts` | 7 roles added to `ASSIGNABLE_ROLES` |
| Frontend | `frontend/src/lib/config.ts` | `enableFinance`, `enableDataMarketplace`, `enableAISecurity` feature flags |
| Frontend | `frontend/src/lib/constants.ts` | Feature-flag maps and `ROLE_HIERARCHY` extended for the new modules and roles |
| Frontend | `frontend/src/components/sidebar.tsx` | Navigation entries + feature-flag map for the 7 new screens |
| Frontend | `frontend/src/app/admin/users/page.tsx` | New roles in the admin role dropdown |
| Frontend | `frontend/src/components/advanced-iam/role-hierarchy-tab.tsx` | New roles in the role suggestions |
| Frontend | `frontend/src/app/workspace/third-party-risk/page.tsx` | Removed an always-nullish `?? undefined` operand |
| Frontend | `frontend/src/app/workspace/lims/page.tsx` | `<style jsx>` replaced with a scoped plain `<style>` |
| Spec | `docs/EXPANSION_CYCLE_20261207_SPEC.md` | RBAC wiring, route-contract and verification conventions added |
