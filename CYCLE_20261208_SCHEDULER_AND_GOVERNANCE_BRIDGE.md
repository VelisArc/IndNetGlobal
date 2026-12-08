# Cycle 2026-12-08 — FinOps scheduler & governance bridge

## Scope

This cycle completes two backlog items explicitly left open by the previous
governance/execution-intelligence cycle:

1. **AI FinOps budget evaluation had no scheduler.** `AiFinopsService.evaluateBudgets`
   existed and was reachable only through a user-triggered API call, so budgets
   were never evaluated and threshold alerts never fired on a running platform.
2. **Obligation breaches had no governance follow-through.** A breached
   obligation raised a webhook and a risk score but created no accountable
   remediation decision, leaving the breach without an owned resolution path.

Both additions are tenant scoped, failure isolated, idempotent and covered by
unit tests. No database migration was needed: both modules already persist all
entities through the baseline schema.

## 1. AI FinOps budget scheduler

New files:

- `backend/src/ai-finops/ai-finops.scheduler.ts`
- `backend/src/ai-finops/ai-finops.scheduler.spec.ts`

`AiFinopsScheduler.evaluateActiveBudgets()` runs hourly
(`CronExpression.EVERY_HOUR`) and:

- discovers distinct organisations with active budgets via a `DISTINCT`
  query-builder projection;
- calls `AiFinopsService.evaluateBudgets(orgId)` once per organisation, which
  recomputes spend, raises threshold/breach alerts and dispatches
  `ai_finops.budget_alert`;
- aggregates `organizations / evaluated / raised / breached / failed`;
- isolates per-tenant failures so one broken organisation cannot stop the rest;
- guards against overlapping cron ticks with a re-entrancy flag.

`AiFinopsModule` now imports `ScheduleModule.forRoot()` (required for `@Cron`
to run in this repository's module-level scheduling pattern) and registers the
scheduler as a provider.

A related correctness bug was fixed in the same pass: `evaluateBudgets` and the
scheduler only selected `status = 'active'` budgets, so a budget that breached
once was permanently excluded from future sweeps and could never return to
`active`. Both now include `active` and `breached` while still excluding
`paused` and `archived` budgets.

Two stale assertions in `ai-finops.service.spec.ts` were also corrected: a
`0.0005 USD` limit with `1 USD` of spend necessarily raises `budget_exceeded`
(not `threshold_exceeded`), and five days of history caps the maximum z-score at
about 2, so an anomaly fixture must use a 1.5-sigma baseline instead of 2.5.

## 2. Obligation breach → Decision Register bridge

Modified files:

- `backend/src/obligation-register/obligation-register.service.ts`
- `backend/src/obligation-register/obligation-register.module.ts`

New file:

- `backend/src/obligation-register/obligation-decision-bridge.spec.ts`

On a confirmed breach (no verified evidence), the sweep now records a proposed
compliance decision with:

- `reference = OBL-<obligation id>` (40 chars, fits the column), giving a stable
  idempotency key across repeated sweeps;
- `category = compliance`, impact derived from the obligation priority;
- `linked_records` pointing at the obligation and `metadata` carrying breach
  count, escalation level and overdue days.

The dependency is `@Optional()` and the decision module is imported by the
obligation module only (no cycle). Decision failures are logged and swallowed:
the breach has already been committed and must not be rolled back by a
governance side effect. Verified-evidence roll-forwards never create a decision.

A companion `ObligationRegisterScheduler` was added for the same subsystem:
`scanAllOrganizations()` was previously only reachable from the administrative
REST endpoint, so deadlines were never enforced on a running platform. It now
runs hourly with a re-entrancy guard and returns
`organizations / affected / skipped`; `ObligationRegisterModule` imports
`ScheduleModule.forRoot()` and registers the scheduler as a provider.

## File inventory for this cycle

```
backend/src/ai-finops/ai-finops.scheduler.ts                    (new)
backend/src/ai-finops/ai-finops.scheduler.spec.ts               (new)
backend/src/ai-finops/ai-finops.service.ts                      (modified)
backend/src/ai-finops/ai-finops.service.spec.ts                 (modified)
backend/src/ai-finops/ai-finops.module.ts                       (modified)
backend/src/obligation-register/obligation-register.service.ts  (modified)
backend/src/obligation-register/obligation-register.module.ts   (modified)
backend/src/obligation-register/obligation-register.scheduler.ts (new)
backend/src/obligation-register/obligation-register.scheduler.spec.ts (new)
backend/src/obligation-register/obligation-decision-bridge.spec.ts (new)
backend/tsconfig.cycle-scheduler.json                           (scoped probe)
frontend/src/lib/shims/antd-icons.tsx                           (modified)
frontend/src/lib/api-client/client.ts                           (modified)
frontend/src/lib/api-client/cloud-finops.ts                      (modified)
frontend/src/lib/api-client/fpna.ts                              (modified)
frontend/src/lib/api-client/third-party-risk.ts                  (rebuilt)
CYCLE_20261208_SCHEDULER_AND_GOVERNANCE_BRIDGE.md                (this report)
```

## Verification

- `jest src/ai-finops/ai-finops.scheduler.spec.ts` — **4/4 pass** (aggregation,
  failure isolation, empty tenant set, overlap guard).
- `tsc -p tsconfig.cycle-scheduler.json --noEmit` — **0 errors** across the
  three touched backend modules and their transitive imports.
- `jest src/ai-finops/ai-finops.scheduler.spec.ts
  src/ai-finops/ai-finops.service.spec.ts
  src/obligation-register/obligation-decision-bridge.spec.ts
  src/obligation-register/obligation-register.scheduler.spec.ts` — **29/29 pass**
  across 4 suites, exit code 0. This covers the bridge payload/reference/failure
  isolation, both schedulers' aggregation and overlap guards, budget recovery
  after a breach, and the pre-existing FinOps service behaviours.

## Frontend observations made while verifying

At the start of this cycle a full `tsc --noEmit` reported **234 error lines**
across `business-continuity`, `cloud-finops`, `fpna`, `third-party-risk`,
`payroll-management`, the intelligence-hub dashboard and several ESG pages.
Mechanical root causes were repaired in shared code:

- `src/lib/shims/antd-icons.tsx`: removed 7 duplicated import specifiers and 6
  duplicated exports (plus one conflicting `ExperimentOutlined`), and imported
  the five previously unresolved Lucide icons.
- `src/lib/api-client/client.ts`: exported the shared `apiClient` singleton so
  module clients that do not own a class stop importing a non-existent symbol.
- `src/lib/api-client/cloud-finops.ts` and `fpna.ts`: `query()` now accepts any
  typed filter object rather than requiring an index signature.
- `src/lib/api-client/third-party-risk.ts`: rebuilt against the real backend
  controller (`/parties`, `/summary`, nested assessment/event/remediation
  routes), removed duplicate DTO declarations and added a dashboard adapter.

A separate process was concurrently editing frontend and backend files during
this cycle; those shared-file changes were not re-verified to completion here
and must be re-checked with a clean full typecheck before being claimed as green.

## Known limitations / not claimed

- The backend build (`tsconfig.build.json`) reported **734 pre-existing TS
  errors** at cycle start, concentrated in modules recently added to the build
  include list (intelligence-hub, cross-module-intelligence, ai-agent-swarm,
  advanced-workflow-orchestration and others). This cycle did not fix them.
- The three modules named in the previous cycle as syntactically corrupted
  (`autonomous-supply-chain-orchestrator`, `data-quality-observability`,
  `intelligent-document-pipeline`) were not touched.
- No browser/QA run, database migration run or production deployment was
  performed; only isolated unit tests were executed.
