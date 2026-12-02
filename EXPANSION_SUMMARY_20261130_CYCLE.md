# IndNetGlobal — Massive Ecosystem Expansion Cycle (2026-11-30)

Four genuinely absent enterprise subsystems were designed, implemented, wired
into the running application and verified in this cycle. Each module ships
real backend logic, tenant-scoped persistence, an additive PostgreSQL
migration, pure-math unit tests, a data-bound workspace page, sidebar
navigation, audit events and domain events. No placeholder actions, dead
endpoints or superficial stubs were introduced.

## 1. Credit Control (`/workspace/credit-management`)

**Backend** `backend/src/credit-management/` · **API** `/api/v1/private/credit`

Five entities: `credit_policies`, `credit_accounts`, `credit_holds`,
`credit_reviews`, `credit_transactions`.

`credit-math.util.ts` implements utilization, headroom, auto-hold threshold
evaluation with hysteresis-based auto-release, risk scoring from past-due/
utilization/holds/breached promises, risk-adjusted limit suggestion,
aging-weighted exposure and a complete order-placement credit decision.

Workflows: one active org policy; draft → active → suspended → closed accounts;
an append-only signed exposure ledger with charges, payments and adjustments;
manual and threshold-triggered auto holds with release audit; limit-review
requests that apply approved limits atomically with a `limit_change` ledger
entry. Charges and payments use pessimistic row locks inside transactions;
invoiced exposure blocks account closure.

**Migration** `20261218030000-CreditManagement.ts` (5 tables, reversible).

## 2. Marketing Campaign Automation (`/workspace/campaigns`)

**Backend** `backend/src/campaigns/` · **API** `/api/v1/private/campaigns`

Six entities: `campaign_segments`, `campaigns`, `campaign_variants`,
`campaign_sends`, `campaign_events`, `suppression_entries`.

`campaign-math.util.ts` implements rule-based audience matching (12 operators,
AND/OR), deterministic FNV-1a weighted A/B variant assignment, engagement
funnel rates, suppression-aware send-plan generation and minimum-sample-guarded
winner selection.

Workflows: draft → active segments with evaluation; draft → scheduled → running
⇄ paused → completed/cancelled campaigns with variant and schedule gates;
recipient-level queued send ledger; delivery engagement events; unsubscribe /
complaint events auto-add suppression entries; per-variant A/B reports. Launch
records sends locally — no external email/SMS provider is contacted.

**Migration** `20261218030100-Campaigns.ts` (6 tables, reversible).

## 3. Lot & Serial Traceability (`/workspace/lot-traceability`)

**Backend** `backend/src/lot-traceability/` · **API** `/api/v1/private/lots`

Five entities: `lots`, `lot_movements`, `lot_links`, `serial_numbers`,
`lot_alerts`.

`lot-math.util.ts` implements calendar-day expiry, alert bands, FEFO ranking
and allocation with shortfall reporting, append-only ledger balance replay,
cycle-safe bidirectional genealogy traversal, recall scope computation and
expiry dashboard buckets.

Workflows: register lots quarantined with an opening receipt; quality gates
before release; signed movements with state-machine and non-negative-balance
guards; split/merge/transform genealogy edges; serial registry with status
tracking; forward/backward trace and recall preview; idempotent expiry /
quarantine / quality alert generation with acknowledgement states. This module
tracks evidence, not inventory valuation.

**Migration** `20261218030200-LotTraceability.ts` (5 tables, reversible).

## 4. Usage Metering & Billing (`/workspace/usage-billing`)

**Backend** `backend/src/usage-billing/` · **API** `/api/v1/private/usage`

Four entities: `usage_meters`, `usage_events`, `usage_aggregates`,
`usage_invoice_lines`.

`usage-math.util.ts` implements UTC daily/weekly/monthly billing windows, five
aggregation strategies (sum/count/max/last/unique_count), half-open window
filtering, event deduplication, quota overage and money rating, and meter
summaries.

Workflows: meter definitions with quotas and prices; idempotent single and
batch event ingestion (409 on duplicate IDs); idempotent window recomputation
that freezes invoiced aggregates; window closing; draft invoice-line generation
with an issued/void lifecycle; usage reports. No external payment or tax
engine is called.

**Migration** `20261218030300-UsageBilling.ts` (4 tables, reversible).

## Integration & quality

- Registered all four modules in `backend/src/app.module.ts` and added their
  source trees to `backend/tsconfig.build.json` (the production build manifest).
- Organisation isolation on every read/write: `organization_id` always comes
  from `req.user`; document numbers are server-generated; update bodies pass
  through explicit whitelists; RBAC guards and `ParseUUIDPipe` on every id;
  multi-table writes use `dataSource.transaction()` with row locks where
  exposure/quantity can race; every mutation writes an `AuditService` event and
  emits a domain event through the optional webhook bus.
- Frontend: four fully data-bound workspace pages with summary strips, tabs,
  tables, create/action modals, filters, empty and loading states, plus four
  feature-gated sidebar entries.
- **Verification**: scoped TypeScript check of the four new module trees:
  **0 errors**. Jest: **36/36 tests pass across 4 new suites**. Frontend
  type-check reports **0 errors in all new pages and sidebar changes**.
- The repository already contained unrelated pre-existing type errors across
  the wider backend/frontend trees before this change set; no whole-project
  green build is claimed. The new code adds none. A completed whole-project
  `tsc -p tsconfig.build.json --noEmit` run reported only one unrelated
  pre-existing failure (`src/idempotency/idempotency.controller.ts` missing
  `../idempotency.service`) and zero errors in the four new module trees;
  repeated runs of that oversized program are unstable in this environment
  (OOM/stack-overflow), so the scoped type-check is the reliable gate.

## Known boundaries

- Credit charges/payments are ledger postings from callers, not an automatic
  posting from sales orders or payments — those integrations are intentionally
  explicit endpoints.
- Campaign launch writes a local send ledger; delivery/open/click events are
  recorded via API and no external provider credentials or HTTP delivery are
  used.
- Lot traceability does not post inventory valuation or reserve physical yard
  capacity; recall scope is a preview generated from stored genealogy.
- Usage rating uses configured flat unit prices and quotas; no tax, proration,
  currency conversion or external invoice posting is claimed.
- No signed-in browser QA, load-test coverage or certification is claimed.
