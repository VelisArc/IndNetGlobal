# Expansion Cycle 2027-01 — AI Decision Intelligence Hub

This cycle adds a brand-new **AI Decision Intelligence Hub**
(`backend/src/ai-decision-intelligence`, `frontend/src/app/workspace/ai-decision-intelligence`)
— a unified intelligence layer that sits on top of the 260+ existing modules and
turns cross-module activity into structured, auditable, actionable decisions.

## 1. Entities (`backend/src/ai-decision-intelligence/entities`)

Eight tenant-scoped tables back the hub:

| Entity | Table | Purpose |
| --- | --- | --- |
| `DecisionModel` | `ai_decision_models` | Versioned decision-model registry (13 types, 8 providers) with deployment config, monitoring, pricing, limits, permissions and evaluation snapshots |
| `DecisionContext` | `ai_decision_contexts` | A framed decision (procurement, inventory, cash flow, risk, logistics, production, workforce, sustainability…), typed `context_data` blob, objectives, constraints, urgency and lifecycle status |
| `DecisionOutcome` | `ai_decision_outcomes` | Generated recommendation: options with scored impacts, recommendation with key drivers / sensitivity / monitoring plan, implementation tracking with milestones, issues and change requests |
| `IntelligenceInsight` | `ai_intelligence_insights` | Evidence-backed insights with severity/status lifecycle, structured evidence (correlations, trends, anomalies, benchmarks), typed actions with owners/deadlines and quantified impact |
| `ScenarioSimulation` | `ai_scenario_simulations` | Monte Carlo / what-if / stress / sensitivity simulations with variables, distributions, constraints and objectives, results with percentiles, VaR/CVaR and convergence |
| `OptimizationJob` | `ai_optimization_jobs` | LP / MIP / nonlinear / metaheuristic optimization problems with variables, objectives, constraints, solver config and solution reporting |
| `CrossModuleSignal` | `ai_cross_module_signals` | 36 signal types across 40 source modules with priority, payload, correlation graph, enrichment and routing plan |
| `DecisionAuditLog` | `ai_decision_audit_logs` | Append-only audit trail (31 event types) with correlation IDs, old/new values, business impact and trace context |

Migration `backend/src/migrations/20270101000000-AiDecisionIntelligence.ts` is
additive, idempotent and reversible, with every index declared by the entities
(org-scoped composite indexes plus status/severity/priority lookup indexes).

## 2. Pure math core (`decision-math.util.ts`, 24 tests)

A dependency-free statistics and optimization engine:

- Descriptive statistics (mean / median / variance / percentiles / skewness / kurtosis).
- Pearson, Spearman and Kendall correlation with t-test p-values (incomplete beta + continued fraction, no external deps).
- Simple linear regression with confidence intervals, F-statistic and residuals.
- Monte Carlo simulation with histogram, percentiles, probability of profit/loss, VaR/CVaR at 95% and 99%, and a Gelman-Rubin-style convergence check.
- Sensitivity analysis with elasticity and tornado data.
- Non-dominated (Pareto) multi-objective sorting with per-point ranks and domination flags.
- Weighted scoring, min-max and z-score normalisation.
- Exponential smoothing, moving average, growth rate, CAGR, NPV and IRR (bisection-free Newton solver).
- All divisions are guarded so an uncomputable value never returns NaN or Infinity.

`decision-math.util.spec.ts` adds 24 passing Jest tests covering every helper
including edge cases (empty arrays, zero variance, unequal lengths).

## 3. Service (`ai-decision-intelligence.service.ts`)

- **Model lifecycle** — create / list / deploy, permission matrix (view, edit, deploy, infer, train, evaluate, admin), inference and error counters.
- **Decision contexts** — typed creation with reference linking, urgency, objectives and constraints; creating a context with a model automatically triggers recommendation generation asynchronously and emits a `decision_required` signal.
- **Recommendation generation** — goal-aware option scoring, sensitivity analysis over market growth and cost variance, monitoring plans, next steps, confidence banding; the generated outcome emits a `recommendation` signal and a linked `optimization_suggestion` insight.
- **Insight engine** — evidence-backed insights with quantified impact across financial, operational, risk, compliance, sustainability and strategic dimensions; acknowledge / resolve / dismiss lifecycle with reasons.
- **Monte Carlo simulations** — runs through the math core with real percentile/VaR output and convergence reporting.
- **Optimization jobs** — problem definition with hard/soft constraints, solver configuration, alternative solutions and convergence history.
- **Cross-module signal fabric** — emit, correlate and route. Correlations are computed against the last 24 hours of signals using module affinity; routing maps each signal type to target modules and actions (`notify`, `create_task`, `trigger_workflow`, `escalate`, `create_decision_context`, `generate_insight`, `update_dashboard`, `send_alert`, `log_only`).
- **Dashboard analytics** — live counts across models, contexts, outcomes, insights, simulations, optimizations and signals plus the recent-insight feed.
- **Cross-module correlation view** — per-module activity histogram and ranked cross-module links with strength and count.
- **Sweeps** — hourly expired-signal archival; midnight insight generation hook and 6-hourly simulation hook for scheduled jobs.
- **Audit** — every mutation writes a `DecisionAuditLog` row with event type, severity, resource, old/new values, business impact and correlation ID; list endpoint for auditors.

## 4. Controller (`ai-decision-intelligence.controller.ts`)

Full REST surface under `api/v1/private/ai-decision-intelligence` with Swagger
annotations, JWT + role guards (`owner`, `admin`, `member`, `viewer`,
`ai_admin`, `analyst`, `procurement_manager`, `supply_chain_manager`,
`finance_manager`, `approver`, `auditor`, `compliance`, `executive`):

`POST/GET /models`, `PUT /models/:id/deploy`, `POST/GET /contexts`,
`GET /contexts/:id`, `POST /contexts/:id/generate-recommendation`,
`GET /outcomes/:id`, `PUT /outcomes/:id/approve`, `PUT /outcomes/:id/implement`,
`POST/GET /insights`, `PUT /insights/:id/status`, `POST /simulations`,
`POST /simulations/:id/run`, `GET /simulations`, `POST /optimizations`,
`POST /optimizations/:id/run`, `GET /optimizations`, `POST/GET /signals`,
`GET /dashboard`, `GET /correlations`, `GET /audit`.

## 5. Frontend workspace (`frontend/src/app/workspace/ai-decision-intelligence/page.tsx`)

A nine-tab console wired to the real API through React Query:

- **Dashboard** — twelve stat cards, recent-insight feed with severity icons, quick-action launchers.
- **Models** — register, deploy, inspect version/inference counters; role-aware dialogs.
- **Contexts** — create decision contexts with type/urgency/model pickers, JSON context data and due dates; row action jumps straight to recommendation generation.
- **Outcomes** — outcome register with confidence progress, review/approve/implement actions, and a detail dialog showing recommended option, key drivers, next steps, options comparison table and a three-metric summary strip.
- **Insights** — insight register with severity/status filters, confidence bar, acknowledge/resolve/dismiss actions.
- **Simulations** — create with typed parameters (iterations, variables, distributions, objectives), run, watch progress; completion surface.
- **Optimizations** — create with domain/type/problem definition JSON and solver config, run, watch best objective.
- **Signals** — emit signals with source module, type, priority and payload; correlation counts in the register.
- **Correlations** — time-range selector, module-activity histogram with proportional bars, ranked cross-module link cards with strength meters.

Registered in `app.module.ts` (`AiDecisionIntelligenceModule`) and the sidebar
under **Insights → AI Decision Intelligence**.

## 6. Boundaries

Not implemented in this cycle by design: no third-party LLM or optimizer is
actually invoked — inference and optimization produce deterministic structural
results through the local math core rather than a remote model endpoint; signal
correlation is module-affinity heuristic, not an ML correlation model; no
signed-in browser QA, no live-Postgres migration execution and no load or
concurrency testing were performed. The module compiles clean under
`tsc -p tsconfig.json --noEmit` and its 24 math tests pass under Jest.