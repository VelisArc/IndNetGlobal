# IndNetGlobal — Expansion Cycle 2026-12-18 (Finance, Product & Governance)

Three previously absent enterprise subsystems were designed, implemented,
integrated and verified. Each module has real logic, tenant-scoped persistence,
an additive PostgreSQL migration, pure-math unit tests, a data-bound workspace
page, sidebar navigation, audit events, domain events and explicit state
machines. No placeholder actions or dead endpoints were introduced.

## 1. Accounts Receivable Collections & Dunning (`/workspace/collections`)

**Backend** `backend/src/ar-collections/` → **API** `/api/v1/private/collections`

Seven entities: `collection_policies`, `collection_cases`, `aging_snapshots`,
`dunning_campaigns`, `dunning_notices`, `promises_to_pay`,
`collection_activities`.

`collections-math.util.ts` implements five standard aging buckets, value-weighted
days-past-due, a bounded 0–100 collection risk score (age, log-scaled exposure,
dispute, promise-to-pay, customer tier), escalating dunning cadence, escalation
rules (exhausted notices or severe aged high-value exposure), promise-to-pay
health bands and a collectable-value ratio.

Workflows: draft → active collection policies; case creation from customer,
invoice, outstanding balance and age with automatic bucket/priority scoring;
status and assignment transitions; immutable per-day aging snapshots with
upsert; campaign generation of notices with a capped cohort and policy-gate
(executing a campaign requires an active policy); notice state machine
(`pending → sent → acknowledged`, with `failed`/`cancelled` branches);
promise-to-pay creation (blocked by an existing active PTP) with
`active → fulfilled/breached/cancelled` and case closure/escalation effects;
collector activity timeline. Every case mutation writes an audit event and a
domain event; multi-table writes use a single transaction.

**Migration** `20261218000000-ARCollections.ts` (7 tables, reversible).

## 2. Kitting & Product Bundles (`/workspace/kitting`)

**Backend** `backend/src/kitting/` → **API** `/api/v1/private/kitting`

Five entities: `kits`, `kit_components`, `kit_assembly_orders`,
`kit_assembly_lines`, `kit_events`.

`kitting-math.util.ts` applies wastage allowances to per-unit requirements
(rejecting invalid >100% input rather than manufacturing demand), explodes a
bill of materials against declared stock, computes the tightest mandatory
constraint as the feasible build quantity, ignores optional-component
shortfalls for build blocking, and prices bundles deterministically in fixed,
sum-of-components and discount-percentage modes with margin and customer saving.

Workflows: kit definition with unique org-scoped code; governed component add
and remove; activation gated on having at least one component; availability
simulation; assembly order creation with resolved per-component lines and
captured unit/total cost; `draft → in_progress → completed` with a hard block
when mandatory lines are short, plus `cancelled`; append-only kit event log.
Stock is declared by the caller — the engine does not claim to reserve or post
inventory.

**Migration** `20261218010000-Kitting.ts` (5 tables, reversible).

## 3. Records Retention & Legal Hold (`/workspace/records-retention`)

**Backend** `backend/src/records-retention/` → **API** `/api/v1/private/retention`

Six entities: `retention_policies`, `retained_records`, `legal_holds`,
`legal_hold_records`, `disposal_runs`, `retention_events`.

`retention-math.util.ts` computes retention due dates, calendar-day-bounded
days-until-due, lifecycle states where a legal hold overrides the retention
clock, a strict disposal decision gate (only unheld, non-terminal, overdue
records qualify), portfolio disposal statistics and a compliance percentage
that penalises overdue unheld records.

Workflows: draft → active retention policies; record registration with a
policy-derived or explicit retention period; legal hold placement over a
capped set of records with per-record hold counters and event rows; adding a
record to an active hold; hold release that decrements counters, restores
record state and re-evaluates eligibility; disposal preview and batch
execution with per-record revalidation, policy-driven or overridden terminal
action, run counters and a full event trail. "delete"/"anonymize" are
represented by a terminal `disposed` status — the audit row is never
physically erased.

**Migration** `20261218020000-RecordsRetention.ts` (6 tables, reversible).

## Integration & verification

- Registered `CollectionsModule`, `KittingModule` and `RetentionModule` in
  `backend/src/app.module.ts`; added three feature-gated sidebar entries and
  three fully data-bound workspace pages with summary strips, tabs, filters,
  action modals, empty/loading states and toast feedback.
- Organisation isolation on every read and write: `organization_id` always
  comes from `req.user`; document numbers are server-generated; update bodies
  use explicit whitelists; RBAC guards and `ParseUUIDPipe` on every id;
  multi-table writes use `dataSource.transaction()`; every mutation writes an
  `AuditService` event and emits a domain event through the optional webhook bus.
- **Verification**: 23 new Jest tests across 3 suites, all passing. Backend
  type-check of the three modules, their migrations and their direct
  dependencies reports no errors in the new files; frontend type-check of the
  three new pages plus sidebar integration reports no errors.
- The whole-repository TypeScript build currently fails in many unrelated,
  pre-existing modules (webhooks, wallet, zero-trust, vector-search and
  others). No whole-project green build is claimed for this cycle.

## Known boundaries

- Collections computes aging from case data supplied by callers; it does not
  read the accounts-receivable ledger or send email/SMS. Campaign notices are
  generated and stored only.
- Kitting availability uses caller-declared stock; assemblies are advisory and
  never post an inventory receipt or reservation.
- Retention disposal changes governed status, not underlying storage; physical
  purge/anonymisation of referenced documents is out of scope.
- No signed-in browser QA, load test or certification is claimed.
