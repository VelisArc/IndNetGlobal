# Expansion Cycle 2026-12-08 — Frontend Type-Safety & Broken-Workflow Repair

## 1. State discovered

The repository has ~5,300 backend TypeScript files and ~700 frontend files across
400+ feature directories. Previous cycles recorded large error inventories, but
the *current* state was not verified. This cycle established ground truth by
running the real compiler instead of trusting the archived logs:

- `tsc -p tsconfig.cycle-20261208.json` on the Business Continuity workspace
  page: **36 errors**.
- Whole-project frontend `tsc --noEmit`: **60 errors** after the BCM page was
  fixed (the BCM errors had previously masked the rest of the inventory).
- Backend `tsc -p tsconfig.json --noEmit`: **cannot complete** — Node exhausts
  its heap while checking the very large import graph. This is an environment /
  program-size limit, not a clean bill of health. No whole-backend green build
  is claimed.

The errors were not cosmetic. Several were runtime-blocking bugs:

- `DashboardView` rendered `formatDate(...)` without receiving that prop
  (`ReferenceError` on the dashboard tab).
- `BIAsView` rendered `filters`/`setFilters` that it never received
  (`ReferenceError` on the Impact Analyses tab).
- The "Complete Exercise" button had an empty `onClick={() => {}}` and
  `handleCompleteExercise` was a comment-only stub.
- The antd shim's `Form.List` was a dummy: `children([], { add: () => {}, remove: () => {} })`,
  so dynamic row forms could neither add nor remove rows.
- Two modules exported the same `apiClient` symbol with incompatible types,
  which corrupted the inferred type of every consumer of `@/lib/api-client`.

## 2. Completed work

### Business Continuity workspace (`frontend/src/app/workspace/business-continuity/page.tsx`)
- 36 → 0 scoped type errors.
- `businessContinuityManagementApi` now unwraps the axios envelope, so query
  results are domain objects, not `AxiosResponse` wrappers.
- Nullable zod form values are normalised (`?? undefined`) at every mutation
  boundary instead of being sent to non-nullable DTOs.
- The dashboard and BIA views now receive the props they already used.
- Exercise completion is a real flow: selected exercise state, a score /
  lessons-learned dialog, a working mutation, cache invalidation and cleanup.
- Incident resolution is reachable from the incident dialog (previously the
  resolve handler existed but no UI called it).
- All five subcomponents now have explicit prop interfaces instead of `: any`,
  and list/pagination callbacks are typed.

### Shared UI shim (`frontend/src/lib/shims/antd.tsx`)
- Replaced the dummy `Form.List` with a stateful implementation (`add`,
  `remove` for a single index or a list of indices, `move`) that mirrors rows
  into the owning form instance so `onFinish` receives the array.

### API clients
- `src/lib/api-client/client.ts`: removed the conflicting re-export of the raw
  axios instance; the `APIClient` class already unwraps responses and handles
  token refresh.
- `src/lib/new-modules-api.ts`: documented and applied a typed response
  unwrapper for the BCM API.

### Other workspace pages
- Six pages (`biodiversity-impact`, `cbam-compliance`, `change-management`,
  `conflict-minerals`, `nature-risk`, `product-carbon-footprint`) now render
  `unknown` record values via `String(count)`.
- `cbam-compliance`: numeric inputs parse their values before writing to
  numeric form fields.
- `cloud-finops`: recommendation filter state is typed with
  `OptimizationStatus`/`OptimizationType` instead of `string`.
- `fpna`: corrected the DTO import (`FpnaCreatePlanDto`) and imported the
  shim's `InputNumber`.
- `nature-risk`: imported the `Award` icon from the fallback icon module.
- `third-party-risk`: page-local domain interfaces now derive from the
  canonical `@/lib/api-client` types instead of drifting copies; nullable
  fields are guarded at their use sites.
- `IntelligenceHubDashboard`: KPI category keys are constrained to the real
  `kpi_dashboard` keys and an invalid icon import was removed.

### Tooling
- Added `npm run typecheck` to `frontend/package.json`.
- Kept `frontend/tsconfig.cycle-20261208.json` as a reusable scoped config for
  the Business Continuity workspace.

## 3. Verification

- Scoped BCM check: `0` errors (`tsc -p tsconfig.cycle-20261208.json`).
- Full frontend check progressed **60 → 12 → 7 → 0** error lines during the
  cycle and reported a clean exit (`EXIT=0`) after the final source fix.
- A later concurrent edit to `payroll-management/page.tsx` (outside this
  cycle) introduced a missing `return` in the `Form.List` render prop and a
  `remove` signature mismatch; both were repaired here. The final
  whole-project re-verification after those repairs completed with
  **0 errors and exit code 0**.
- Compilation is the only automated verification performed. No browser
  exercise, API integration run, or database migration was executed.

## 4. Known limitations / not verified

- **Backend:** a whole-program typecheck still exhausts the Node heap (~2 GB
  default limit); raising the heap to 8 GB in this environment failed with a
  V8 zone allocation error. Scoped module checks remain the only viable backend
  verification here. This predates this cycle and was not introduced by it.
- Frontend runtime behavior of the repaired dialogs was not exercised in a
  browser; the guarantees are type-level and code-path-level only.
- The stale typecheck process that was consuming ~2 GB was terminated; a
  concurrent editor changed `payroll-management/page.tsx` mid-cycle and the
  resulting breakage was repaired before the final clean verification. If
  other editors are still active, re-run `npm run typecheck` before relying on
  the result.

## 5. Next cycle candidates

- Introduce sharded backend typechecking (per module group) so the full estate
  can be verified without a single multi-gigabyte TypeScript program.
- Replace the remaining hand-written shims where the real dependency is
  available, starting with `antd` form/list semantics.
- Add runtime smoke tests for the BCM create/complete/resolve flows.
