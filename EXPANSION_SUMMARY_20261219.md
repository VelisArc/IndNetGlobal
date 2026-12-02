# IndNetGlobal — Expansion Cycle 2026-12-19

Three previously absent enterprise subsystems were designed, implemented,
registered, surfaced in the workspace and verified. Every module has a real
backend engine, tenant-scoped persistence, an additive PostgreSQL migration,
pure-math unit tests, a data-bound workspace page, feature-gated sidebar
navigation, audit events and webhook domain events. No placeholder actions or
dead endpoints were introduced.

## 0. Core repair performed first

The shared audit/auth/notifications layer had a set of camelCase/snake_case
mismatches that made every new module importing it fail to type-check. Repaired:
`AuditService.findByOrganization/findByResource/getActionSummary/generateReport`,
the matching `AuditController` call sites, `AuthService` account creation/login
context/revocation, `AuthSecurityService` OAuth state binding, `SessionService`
revocation, the login controller context and notification creation. A EHS math
variable mismatch was also fixed. A scoped compile of the shared dependency
graph is now clean, so these fixes benefit every module in the repository.

## 1. Financial Consolidation & Intercompany Accounting

**Backend** `backend/src/consolidation/` · **API** `/api/v1/private/consolidation`
**UI** `/workspace/consolidation` · **Migration** `20261219010000-FinancialConsolidation.ts`

Seven entities: legal entities, period trial balances, trial balance lines,
intercompany legs, period FX rates, immutable consolidation runs and
elimination entries.

`consolidation-math.util.ts` implements:

- balanced trial-balance summation with signed account classes and a one-cent
  tolerance;
- direct/inverse/USD-cross rate resolution with explicit null for missing
  rates instead of guessed market prices;
- multi-level effective ownership with cycle detection and a depth cap;
- intercompany leg matching (period, counterparty, currency, amount tolerance,
  reference preference, single use per leg);
- double-sided balance/P&L eliminations plus manual eliminations;
- closing-rate balance sheet, average-rate P&L, historical-rate equity,
  translation reserve, minority interest and a balance check;
- read-only provenance warnings for every excluded or imbalanced input.

Workflows: register a hierarchy → open and independently review a balanced
trial balance → lock periods → record and match intercompany legs → upsert
closing/average/historical rates → calculate a run → independently post and
lock it. Posted periods cannot be recalculated. Document numbers and run
snapshots are server-generated; all multi-table writes are transactional.

## 2. Learning, Training & Certification

**Backend** `backend/src/training/` · **API** `/api/v1/private/training`
**UI** `/workspace/training` · **Migration** `20261219020000-TrainingCertification.ts`

Six entities: governed courses, role/department requirements, assignments,
certificates, competency skills and an append-only event timeline.

`training-math.util.ts` implements weighted assessment scoring, pass/fail
thresholds, UTC-safe expiry states with a warning window, mandatory assignment
priority, roster-based compliance matrices that do not count expired
certificates as compliant, recertification queues, 0–5 competency gap severity
and coverage, training statistics and seat feasibility.

Workflows: draft → active → retired courses, mandatory requirement mapping,
manual and roster-driven assignment generation, start → score → pass/fail,
automatic dated certificate issuance on a passing score, certificate
revocation with reason, skill assessment, compliance overview/roster matrix,
recertification queue, event timeline and CSV-ready assignment export.

## 3. Lease Accounting & Right-of-Use Assets

**Backend** `backend/src/lease-accounting/` · **API** `/api/v1/private/leases`
**UI** `/workspace/leases` · **Migration** `20261219030000-LeaseAccounting.ts`

Four entities: lease contracts, generated payment obligations, period
amortisation schedules and lifecycle events.

`lease-math.util.ts` implements inclusive month counting, end-of-month-safe
date arithmetic, annual-to-monthly effective rates, annuity present value,
right-of-use asset assembly, 90% fair-value / 75% life classification with
short-term and low-value exemptions, straight-line depreciation and an
amortisation schedule whose final period absorbs rounding residuals so the
liability closes to zero.

Workflows: draft lease → activation computes PV, classification, ROU, payment
ledger and accounting schedule → payments paid/waived → periods posted in
order → remeasurement rebuilds only unposted future periods → termination
records gain/loss, skips future payments and removes unposted schedule rows.

## Integration & quality

- Registered `ConsolidationModule`, `TrainingModule` and `LeaseModule` in
  `backend/src/app.module.ts`, added all three source trees to
  `tsconfig.build.json`, and added three feature-gated sidebar entries.
- Organisation isolation on every read and write: `organization_id` always
  comes from `req.user`. Update bodies are whitelisted DTOs, IDs are UUIDs,
  document/certificate numbers are server-generated, independent review is
  enforced where relevant, multi-table writes use `dataSource.transaction()`,
  every mutation writes an `AuditService` event and emits a webhook domain
  event through the optional global bus.
- **Verification**: 54 new Jest tests pass across 3 suites (28 consolidation,
  13 training, 13 leases). Each new backend tree plus its migration compiles
  with 0 errors under a scoped `tsc` project; the three new frontend pages and
  the sidebar compile with no errors of their own.
- The repository still contains unrelated pre-existing compile errors and
  quarantined modules; a whole-project green build is **not** claimed. No
  signed-in browser QA, load-test coverage or certification is claimed.

## Known boundaries

- Consolidation investment elimination relies on explicit manual entries; the
  engine does not infer parent carrying amounts from unspecified GL accounts.
  NCI is derived before group eliminations and CTA is the closing-vs-average
  translation residual, not a tax-adjusted OCI schedule.
- Training uses caller-supplied roster data for compliance matrices; it does
  not read the HR employee master or send external completion notifications.
- Lease classification uses the stated bright-line heuristics, not a legal
  opinion; discount rates are supplied by the caller, and lease payments do
  not trigger a cash/bank posting outside this module.
