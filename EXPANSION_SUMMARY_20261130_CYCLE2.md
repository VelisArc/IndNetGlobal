# IndNetGlobal — Massive Ecosystem Expansion Cycle (2026-11-30, Cycle 2)

This cycle added **three new enterprise subsystems** with real backend logic,
tenant-scoped persistence, additive PostgreSQL migrations, fully data-bound
workspace pages, sidebar navigation, audit events, domain events and explicit
state machines. No placeholder endpoints or dead actions were introduced.

Every module follows the repository conventions: snake_case entity columns,
`organization_id` scoping from `req.user`, whitelisted update bodies, `ParseUUIDPipe`
on identifiers, RBAC guards, transactions where multiple tables are written,
`AuditService` events on every mutation, and post-commit domain events through
`EventEmitter2`.

---

## 1. AI Supplier Risk Intelligence (`/workspace/ai-supplier-risk-intelligence`)

**Backend** `backend/src/ai-supplier-risk-intelligence/` · **API** `/api/v1/private/ai-supplier-risk`
**Migration** `20261219000000-AISupplierRiskIntelligence.ts` (8 tables, reversible)

Eight entities: `supplier_risk_profiles`, `risk_signals`, `risk_models`, `risk_alerts`,
`risk_mitigation_plans`, `supplier_watchlists`, `risk_assessment_history`,
`peer_benchmarking`.

### What it does

- **Eight-dimension risk model** — financial, operational, compliance, ESG, cyber,
  geopolitical, reputational and strategic scores, each with a 0–100 score and a
  `critical|high|medium|low|minimal` band. Overall score is a weighted sum
  (financial 25%, operational 20%, compliance/ESG 15% each, cyber 10%, the rest 5% each).
- **Deterministic heuristic scoring core** — signal severity × confidence ×
  recency decay (365-day window), aggregated into each dimension; falling back from
  an ML model automatically when no active model is registered.
- **Explicit assessment workflow** — create profile → ingest signals → assess →
  persist immutable history → trigger alerts → mitigate → re-assess. Trend direction
  (`improving|stable|deteriorating`) is computed from the last five assessments.
- **Alert lifecycle** — `open → acknowledged → investigating → mitigating →
  resolved|dismissed|escalated`, with SLA due timestamps, breach flags, escalation
  levels and delegated notification delivery.
- **Mitigation plans** with objectives, owners, actions, milestones, budgets,
  estimated/actual risk reduction and a `planned → in_progress → completed →
  verified` state machine.
- **Watchlists** with criteria-driven auto-membership, evaluation frequency and
  notification fan-out.
- **Peer benchmarking** with percentile/rank against industry groups.
- **Risk heatmap and portfolio summary** endpoints for leadership views.
- **Scheduled jobs** — daily reassessment of due profiles, hourly signal expiry,
  daily peer-benchmark refresh and six-hour watchlist evaluation.

Frontend page has seven data-bound tabs (overview, heatmap, suppliers, signals,
alerts, mitigation, watchlists, models), summary strips, filters, detail dialog,
run-assessment and alert-status mutations.

---

## 2. Advanced Contract Intelligence (`/workspace/advanced-contract-intelligence`)

**Backend** `backend/src/advanced-contract-intelligence/` · **API** `/api/v1/private/contract-intelligence`
**Migration** `20261219010000-AdvancedContractIntelligence.ts` (6 tables, reversible)

Six entities: `contract_analyses`, `contract_clauses`, `contract_obligations`,
`contract_generation_jobs`, `contract_comparisons`, `clause_library`.

### What it does

- **Contract analysis workflow** — `pending → analyzing → completed|failed`.
  Attempts LLM orchestration first, falls back to a rule-based clause taxonomy
  when no chain/model is configured. Extracts clauses with headings, risk bands,
  deviation notes, amounts/dates/durations/parties/percentages, and obligations
  with owners, due dates and recurrence.
- **Risk engine** — per-clause risk scoring (`critical=100, high=75, medium=50,
  low=25, none=0`), weighted overall score, risk counts, top risks and generated
  insights (critical/high risk escalation, obligation tracking, clean-contract path).
- **Obligation monitoring** — `pending → in_progress → complied|breached|waived`
  with evidence records, financial impact and completion notes; a daily cron
  notifies assignees of obligations due within seven days.
- **Contract generation** — natural-language requirements plus governed library
  clauses and variables produce a structured Markdown draft; `draft → generating →
  review → approved|rejected` with human review and audit trail.
- **Semantic comparison** — line-level added/removed/unchanged sets plus token
  Jaccard similarity matching for modified clauses, risk-increase/decrease lists
  and a net-change summary.
- **Clause library** — versioned governed clauses with jurisdiction, risk level,
  variables, activation state and usage counts.

Frontend page has four data-bound tabs (analyses, obligations, generation,
clause library), six summary cards, analysis/generation dialogs and a detail
dialog for insights and generated content.

---

## 3. ML Feature Store & Model Registry (`/workspace/ml-feature-store`)

**Backend** `backend/src/ml-feature-store/` · **API** `/api/v1/private/ml-feature-store`
**Migration** `20261219020000-MLFeatureStore.ts` (5 tables, reversible)

Five entities: `ml_feature_definitions`, `ml_feature_values`, `ml_training_datasets`,
`ml_model_registry`, `ml_experiment_runs`.

### What it does

- **Governed feature definitions** — name/version uniqueness, types
  (`numeric|categorical|boolean|timestamp|text|embedding`), transformation
  expressions, schema, lineage and serving mode; `draft → active → deprecated →
  archived` lifecycle.
- **Online feature store** — typed value writes with validation, TTL expiry,
  point lookups and entity feature-vector retrieval, with per-feature usage
  counters and last-computed timestamps.
- **Offline statistics** — count, null rate, distinct count, mean/std/min/max for
  numeric features, refreshed daily.
- **Training datasets** — multi-feature snapshot builder with entity filters,
  row/column counts, missing-value statistics, byte size and checksum;
  `building → ready|failed`.
- **Model registry** — framework/type/version metadata, dataset and feature
  lineage, metrics, parameters, artifacts and drift config, with a guarded stage
  machine `development → staging → production → archived` (production promotion
  stamps deploy time and actor).
- **Experiment tracking** — start/log/end runs with parameters, metrics, tags,
  notes and computed duration.
- **Scheduled jobs** — expired value cleanup and daily feature-statistics refresh.

Frontend page has four data-bound tabs (features, datasets, models, runs),
summary cards, create-feature/register-model dialogs and a model promotion action.

---

## Integration & quality

- All three modules were registered in `backend/src/app.module.ts`; three
  feature-gated sidebar entries and three fully data-bound workspace pages were
  added.
- Organisation isolation on every read and write; document identifiers are
  server-generated; update bodies go through explicit whitelists; multi-table
  writes use transactions where applicable; every mutation writes an audit event
  and emits a domain event after commit.
- **Verification**: targeted TypeScript compilation of all three new backend
  modules (`tsconfig.verify-min.json`) and all three new frontend pages
  (`tsconfig.json`) reports **no errors in the new code**. Unrelated pre-existing
  errors elsewhere in the shared tree are outside this change set; no whole-project
  green build is claimed.
- This environment is memory-constrained; full-project builds could not be
  completed here. No signed-in browser QA, load-test coverage or certification is
  claimed.

## Known boundaries

- Risk scoring uses stored signals and configured weights — no live news,
  sanctions or financial feeds are integrated. ML inference is delegated to the
  existing LLM orchestration module; when unavailable, deterministic heuristics
  are used.
- Contract analysis consumes structured metadata rather than raw uploaded PDFs;
  clause extraction is taxonomy-driven with optional LLM enrichment. Generation
  produces a structured draft locally — it does not post to an external e-sign
  provider.
- The feature store is a relational online/offline store using JSONB values and
  stored expressions, not a pgvector-backed real-time streaming store; similarity
  search remains in the dedicated `vector-search` module.
