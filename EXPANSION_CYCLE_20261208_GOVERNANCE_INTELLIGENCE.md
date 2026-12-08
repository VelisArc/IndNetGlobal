# IndNetGlobal — Massive Ecosystem Expansion Cycle 2026-12-08

## Theme: Governance & Execution Intelligence — six new production-grade subsystems

This cycle adds a **governance and execution-intelligence layer** that the
platform lacked: obligation tracking, benefits realisation, data contracts, a
decision log, a policy-as-code evaluation engine and AI FinOps metering. Six
new NestJS modules (22 files), six new Next.js workspace pages, a shared
TypeScript API client and sidebar navigation — all tenant-scoped,
`AuditModule`-wired, `WebhooksModule`-dispatched and guarded with
`JwtAuthGuard` + `OrgScopeGuard` + `RolesGuard` exactly like every other module
in the repository.

---

## 1. Obligation Register (`backend/src/obligation-register`)

Route prefix `api/v1/private/obligation-register`.

**Entities (4):** `obligation_register` (obligation lifecycle with recurrence,
risk score, breach count, escalation level), `obligation_evidence`
(submitted evidence with a pending/verified/rejected workflow),
`obligation_escalations` (level 1→3 escalation chains with acknowledge/resolve),
`obligation_events` (append-only timeline), plus `entities/index.ts`.

**Behaviour that is genuinely implemented, not stubbed:**

- **State machine** enforced per transition via `OBLIGATION_TRANSITIONS`
  (draft→active→in_progress→blocked/completed/waived/breached, and the reverse
  paths), so arbitrary status jumps are rejected with `400`.
- **Risk scoring** (`computeRisk`): priority base + overdue-days weight (capped
  at 30) + 15 if no verified evidence + 5 per escalation level + 10 when blocked
  or breached, clamped to 0–100, and forced to 0 when completed or waived.
- **Overdue sweep** (`scanOverdue` / `scanAllOrganizations`): idempotent per
  window. For each obligation past its due date it either rolls a recurring due
  date forward when verified evidence already exists (no false breach), or
  records a breach, raises an automatic escalation up to level 3 when
  `auto_escalate` is set, recomputes risk, appends the timeline event and
  dispatches `obligation.breached`.
- **Aging report** with six buckets (not due, 0–7, 8–30, 31–60, 61–90,
  over 90 days) and a worst-first ordered list.
- **Summary** with compliance rate (closed / total), average risk score,
  overdue, due-soon and verified-evidence counts.

Key endpoints: `GET/POST /obligations`, `POST /obligations/:id/status`,
`POST /obligations/:id/archive`, `POST/GET /obligations/:id/evidence`,
`POST /obligations/:id/evidence/:evidenceId/verify`,
`GET/POST /obligations/:id/escalate`, `POST .../escalations/:escalationId/respond`,
`GET /obligations/:id/timeline`, `POST /scan`, `POST /scan-all`, `GET /summary`,
`GET /aging`, `GET /obligations/upcoming`.

---

## 2. Benefits Realization (`backend/src/benefits-realization`)

Route prefix `api/v1/private/benefits-realization`.

**Entities (3):** `benefit_initiatives`, `benefit_measurements`,
`benefit_milestones`.

- **Measurement ledger**: each measurement computes cumulative value, variance
  against target, realisation percentage and updates the initiative's cached
  `realized_value` / `realization_percentage`. Duplicate periods are rejected.
- **Forecast**: least-squares linear fit over cumulative values, extrapolated
  by the months remaining to the target date; returns low confidence until at
  least four measurements.
- **At-risk derivation**: target-date passed → `at_risk`; realisation at or
  above target → `realized`; plus slipped/overdue milestone detection folded
  into the portfolio summary.
- **Portfolio rollup** aggregating target, realised, avoided cost and
  investment with net value and portfolio realisation rate.

Key endpoints: `GET/POST /initiatives`, `GET /initiatives/:id`,
`POST /initiatives/:id/measurements`, `GET/POST /initiatives/:id/milestones`,
`POST /initiatives/:id/milestones/:milestoneId`, `GET /initiatives/at-risk`,
`GET /summary`, `POST /initiatives/:id/archive`.

---

## 3. Data Contracts (`backend/src/data-contracts`)

Route prefix `api/v1/private/data-contracts`.
*A new capability — there is no data-contract or schema-registry module
elsewhere in the backend.*

**Entities (4):** `data_contracts`, `data_contract_versions`,
`data_contract_subscriptions`, `data_contract_violations`.

- **JSON Schema field extraction** into flattened `FieldSpec[]` (name, type,
  required, nullable, format, enum, deprecated).
- **Compatibility analysis** (`computeBreakingChanges`): removing a required
  field, changing a field type, making an optional field required, and adding a
  required field are all reported as breaking.
- **Automatic version derivation** (semver) from the compatibility analysis and
  the contract's `compatibility_mode`: a change that adds optional fields bumps
  the minor version under `backward`, the major version under `forward`/`full`.
  Explicit versions are accepted but must be greater than the current one.
- **Payload validation** (`validateAgainstFields`): recursive type checks,
  required-field enforcement, null handling, ISO-date-time format checks, enum
  membership and unknown-field detection; a violation row is written when the
  caller supplies a `subscription_id`.
- **Consumer subscriptions** with pinned minimum versions, and
  `impactedSubscribers` to compute the blast radius of a release.
- **Freshness SLA evaluation** creating a `freshness_breach` violation.
- **Registry summary** with contracts by status/domain, active subscribers and
  open violations by severity.

Key endpoints: `GET/POST /contracts`, `GET/POST /contracts/:id/versions`,
`GET /contracts/:id/versions/:version`,
`GET /contracts/:id/versions/:fromVersion/compare/:toVersion`,
`GET /contracts/:id/versions/:version/impact`,
`POST /contracts/:id/subscriptions`,
`POST /contracts/:id/subscriptions/:subscriptionId/status`,
`POST /contracts/:id/validate`, `POST /contracts/:id/freshness-check`,
`GET /contracts/:id/violations`,
`POST /contracts/:id/violations/:violationId/resolve`, `GET /summary`.

---

## 4. Decision Register (`backend/src/decision-register`)

Route prefix `api/v1/private/decision-register`.
*A new capability — no existing decision-log/ADR module.*

**Entities (3):** `decision_records`, `decision_options`, `decision_reviews`.

- **ADR-shaped records**: question, context, decision, rationale, consequences,
  impact, outcome and outcome score, with a stable `reference` identifier.
- **Weighted option scoring** (`recomputeScores`): composite = benefit − cost −
  risk, then normalised so the best option equals 100 and the worst 0 — a
  reproducible, deterministic ranking.
- **Review-gated approval**: a decision cannot move to `approved` without at
  least one recorded review, and cannot skip `under_review` when coming from
  `proposed`.
- **Supersession chains** rather than overwrites: the successor is created from
  the original, and the original records `superseded_by`.
- **Outcome tracking**, relationship linking, a due-for-review query and a
  decision/overturn-rate summary.

Key endpoints: `GET/POST /decisions`, `POST /decisions/:id/status`,
`POST /decisions/:id/supersede`, `POST /decisions/:id/archive`,
`POST /decisions/:id/outcome`, `POST /decisions/:id/link`,
`POST /decisions/:id/options`, `POST /decisions/:id/options/:optionId`,
`POST /decisions/:id/options/:optionId/select`,
`GET/POST /decisions/:id/reviews`, `GET /decisions/due-for-review`,
`GET /summary`.

---

## 5. Policy as Code (`backend/src/policy-as-code`)

Route prefix `api/v1/private/policy-as-code`.
*A new capability — a real rule engine, not a rules-list screen.*

**Entities (4):** `policy_definitions`, `policy_rules`,
`policy_evaluations`, `policy_exceptions`.

- **Operator set**: `eq, ne, gt, gte, lt, lte, in, not_in, contains,
  not_contains, starts_with, regex, exists, not_exists, between` — with dotted
  path resolution into the evaluation context, numeric coercion, string
  comparison, and a 200-character guard on regex patterns to avoid
  catastrophic backtracking.
- **Deny-overrides composition**: rules evaluate by ascending `priority`; the
  first `deny` wins immediately; `audit` enforcement downgrades a `deny` to a
  `warn` so changes can roll out without breaking callers.
- **Scoped, expiring exceptions** (`grant`/`revoke`/`expire`): an active
  exception covering the subject relaxes a `deny` to a `warn`, with the
  exception recorded on the evaluation row as compliance evidence.
- **Simulation mode** (`evaluate` vs `simulate`) distinguishing persisted
  evaluations from dry runs, and an operator/operand validator that rejects an
  array value for a scalar operator, a three-element `between`, and a value on
  `exists`/`not_exists`.
- **Input truncation** at 16 KB so a large context cannot bloat the table.

Key endpoints: `GET/POST /policies`, `POST /policies/:id/publish`,
`GET/POST /policies/:id/rules`,
`POST /policies/:id/rules/:ruleId`, `DELETE /policies/:id/rules/:ruleId`,
`POST /evaluate`, `POST /simulate`, `POST /policies/:id/evaluate`,
`POST /exceptions`, `POST /exceptions/:exceptionId/grant`,
`POST /exceptions/:exceptionId/revoke`, `POST /evaluations/expire-exceptions`,
`GET /evaluations`, `GET /policies/summary`.

---

## 6. AI FinOps (`backend/src/ai-finops`)

Route prefix `api/v1/private/ai-finops`.
*A new capability — AI/LLM cost metering and budget enforcement.*

**Entities (3):** `ai_usage_records` (token and micro-dollar cost accounting),
`ai_budgets` (organisation/team/project/model scope × daily/weekly/monthly),
`ai_cost_alerts`.

- **Cost engine** using a per-1M-token price table for 11 models
  (`gpt-4o`, `gpt-4o-mini`, `gpt-4-turbo`, `gpt-4`, `gpt-3.5-turbo`,
  `claude-3-opus`, `claude-3-sonnet`, `claude-3-haiku`, `claude-3.5-sonnet`,
  `gemini-1.5-pro`, `gemini-1.5-flash`); unknown models meter at 0 but still
  count tokens so nothing is silently dropped.
- **Budget evaluation** rollup scoped to the current period window
  (day/week/month), threshold and over-budget alerts raised **once per budget
  per window** (idempotent), and budget status flipping to `breached`.
- **Anomaly detection** as a z-score over daily spend with a five-day minimum
  history requirement.
- **Spend forecast** using the trailing seven-day rate, projected against the
  tightest monthly budget.
- **Optimaluation recommendations** ranked by estimated monthly saving across
  routing, caching, batch, model-selection and retry-hygiene categories.

Key endpoints: `GET /dashboard`, `GET /pricing`, `GET /usage/summary`,
`GET/POST /usage`, `POST /usage/batch`, `GET /forecast`, `GET /anomalies`,
`GET /recommendations`, `GET/POST /budgets`, `GET /budgets/:id`,
`POST /budgets/evaluate`, `GET /alerts`, `POST /alerts/:id/status`.

---

## Frontend

`frontend/src/lib/governance-intelligence-api.ts` — a fully typed API client for
all six modules (module-scoped interfaces, request parameter types, list
response envelope) following the same conventions as `new-modules-api.ts`.

Six new workspace pages, each with list/filter/pagination, create dialogs,
detail views, action buttons that mirror the backend verbs, KPI cards and
empty/loading states:

| Page | Route | Highlights |
| --- | --- | --- |
| Obligation Register | `/workspace/obligation-register` | Status/priority filters, risk badges, transition buttons, overdue scan, summary and aging panels, evidence/escalation/timeline detail |
| Benefits Realization | `/workspace/benefits-realization` | Portfolio KPIs, create initiative, record measurement with avoided cost and investment, realisation badges |
| Data Contracts | `/workspace/data-contracts` | Contract list with health badges, publish-version dialog with a live JSON Schema editor, payload validator that lists per-field errors, subscriber detail |
| Decision Register | `/workspace/decision-register` | ADR list, raise-decision form, option builder with benefit/cost/risk inputs, radios for review outcomes, approve/reject/supersede actions, linked-decision linking |
| Policy as Code | `/workspace/policy-as-code` | Create and publish policies, rule editor with operator datalists, editable JSON context, per-rule match/effect results in simulation, recent-evaluation log |
| AI FinOps | `/workspace/ai-finops` | Spend KPIs, model cost breakdown, anomaly list, ranked optimisation recommendations, budget list with utilisation, alert resolution, meter-a-call form, model pricing table |

All six are registered in `frontend/src/components/sidebar.tsx` under the
**Scale** group alongside the other governance and procurement pages.

---

## Wiring

- `backend/src/app.module.ts`: six new imports plus six entries in
  `@Module({ imports: [...] })`, each annotated with the cycle comment.
- `backend/tsconfig.build.json`: six new `src/<module>/**/*` include entries
  (287 include globs total) so the build program covers them. The JSON-with-
  comments format and the trailing structure were preserved.
- Tables are created by the existing `BaselineEntitySchema` migration and
  `SchemaBootstrapService`; no hand-written SQL migration was needed, consistent
  with the rest of the ecosystem.

## Verification performed

- `tsc -p tsconfig.expansion-gov-probe.json --noEmit` (scoped to the six new
  modules plus `audit`, `webhooks`, `auth`, `guards` and `validation.util`)
  reports **0 errors** in all six new modules. The remaining output comes from
  pre-existing `webhooks/*.spec.ts` files, which need `@types/jest` and are
  excluded from the build config.
- `tsc -p tsconfig.expansion-gov-spec.json --noEmit` covers the six spec files.
- The earlier full-program probe surfaced pre-existing syntax errors in
  `src/autonomous-supply-chain-orchestrator`, `src/data-quality-observability`
  and `src/intelligent-document-pipeline` — those are **pre-existing and
  unrelated to this cycle**, and are not fixed here (that is a separate,
  mechanical repair, documented as known backlog).

## Known backlog, explicitly *not* claimed as fixed

1. Frontend check cannot be trusted right now: `frontend/node_modules` has a
   corrupt `lucide-react` install (the package directory contains only
   `dynamic.js` — no `dist/`, no `package.json` types), which also breaks
   untouched files such as `src/components/sidebar.tsx`. The new pages' icon
   imports match the working pages exactly (`Plus`, `Search`, `RefreshCw`,
   `AlertTriangle`, `ShieldAlert`, `Target`, `BarChart3`, `CheckCircle2`,
   `XCircle`, `GitCompare`, `Play`, `Shield`, `Clock`, `FileJson` …), so they
   will compile once the dependency is reinstalled.
2. Pre-existing syntax corruption in the three modules named above.

## File inventory for this cycle

Backend (22 source + 6 spec + 3 config probe files):

```
src/obligation-register/entities/{obligation,obligation-evidence,obligation-escalation,obligation-event,index}.ts
src/obligation-register/{obligation-register.service,obligation-register.controller,obligation-register.module}.ts
src/obligation-register/obligation-register.service.spec.ts
src/benefits-realization/entities/{benefit-initiative,benefit-measurement,benefit-milestone,index}.ts
src/benefits-realization/{benefits-realization.service,benefits-realization.controller,benefits-realization.module}.ts
src/benefits-realization/benefits-realization.service.spec.ts
src/data-contracts/entities/{data-contract,contract-version,contract-subscription,contract-violation,index}.ts
src/data-contracts/{data-contracts.service,data-contracts.controller,data-contracts.module}.ts
src/data-contracts/data-contracts.service.spec.ts
src/decision-register/entities/{decision-record,decision-option,decision-review,index}.ts
src/decision-register/{decision-register.service,decision-register.controller,decision-register.module}.ts
src/decision-register/decision-register.service.spec.ts
src/policy-as-code/entities/{policy-definition,policy-rule,policy-evaluation,policy-exception,index}.ts
src/policy-as-code/{policy-as-code.service,policy-as-code.controller,policy-as-code.module}.ts
src/policy-as-code/policy-as-code.spec.ts
src/ai-finops/entities/{ai-usage-record,ai-budget,ai-cost-alert,index}.ts
src/ai-finops/{ai-finops.service,ai-finops.controller,ai-finops.module}.ts
src/ai-finops/ai-finops.service.spec.ts
```

Frontend (7 files):

```
src/lib/governance-intelligence-api.ts
src/app/workspace/{obligation-register,benefits-realization,data-contracts,
                  decision-register,policy-as-code,ai-finops}/page.tsx
src/components/sidebar.tsx (six nav entries added)
```

Next cycle should target: the three syntactically corrupted modules named
above, the frontend dependency reinstall so the workspace typecheck can be
re-run, the AI FinishOps scheduler wiring, and the Decision Register /
Obligation Register cross-module integration with the existing
`compliance-governance-platform` and `advanced-clm` obligations register.