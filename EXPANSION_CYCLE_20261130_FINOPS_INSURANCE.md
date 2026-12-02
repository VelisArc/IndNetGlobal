# Expansion Cycle — 2026-11-30 (Cost Allocation, Insurance, Data Protection)

Three previously absent enterprise domains were designed, implemented,
integrated and verified in this cycle. Each is a real, tenant-scoped subsystem:
additive PostgreSQL migrations, typed entities, pure-math cores with unit tests,
RBAC / org-scope protected controllers, audit events, domain events, a
transactional write path, a fully data-bound workspace page and sidebar
navigation.

## 1. Cost Allocation / FinOps (`/workspace/cost-allocation`)

**Backend** `backend/src/cost-allocation/` · **API** `/api/v1/private/cost-allocation`

Six tables: `cost_pools`, `cost_allocation_rules`, `cost_allocation_runs`,
`cost_allocation_lines`, `cost_center_budgets`, `cost_allocation_events`.
Migration `20261218000000-CostAllocation.ts` is additive and reversible with
tenant/code uniqueness, amount checks and lookup indexes.

The pure-math core (`cost-allocation-math.util.ts`) resolves drivers
(`equal`/`quantity`/`value`/`usage`/`weight`), splits a pool total with the
**largest-remainder method in integer cents**, assigns residual cents to the
largest fractional remainders with a deterministic index tie-breaker, and
guarantees exact parity (no cent is created or destroyed). It also provides
budget-variance bands, UTC period keys and a stable FNV-1a run hash over a
canonical, order-independent line representation.

Workflow: create a pool → define rules → preview an allocation (pure, no
writes) → create a draft run (transactional pool + line writes, pool moves to
`allocated`) → independent approval (self-approval blocked) → post to cost
centre budgets (transactional, idempotent once posted) or void an unposted run.
Every transition appends to an event timeline and writes an audit record; every
read and write is scoped by `organization_id` from `req.user`.

## 2. Insurance Policy & Claims (`/workspace/insurance`)

**Backend** `backend/src/insurance-management/` · **API** `/api/v1/private/insurance`

Six tables: `insurance_policies`, `insurance_policy_coverages`,
`insurance_claims`, `insurance_claim_assessments`,
`insurance_claim_settlements`, `insurance_events`. Migration
`20261218010000-InsuranceManagement.ts` adds them additively and reversibly
with tenant/number uniqueness, positive-sum-insured check and lookup indexes.

The pure-math core (`insurance-math.util.ts`) implements actual/actual premium
pro-rating with the as-of date clamped to the coverage window, deductible +
copay claim calculation with the remaining aggregate limit as a hard cap,
conservative status-based claim reserves, loss ratio, coverage validation, a
strict claim transition map and deterministic policy numbering.

Workflow: create a draft policy → add validated coverages → activate (blocked
with no coverage) → file a claim against an active policy inside its coverage
window → validate → assess (persisted calculation with `within_policy` flag) →
independent approval (self-approval blocked) → settle transactionally
(settlement record, claim paid/reserve, coverage `paid_to_date`, policy
`total_claims`, event timeline). Claims against inactive policies, incidents
outside coverage and losses above sum insured are refused.

## 3. Data Masking & Tokenisation (`/workspace/data-protection`)

**Backend** `backend/src/data-protection/` · **API** `/api/v1/private/data-protection`

Four tables: `masking_policies`, `token_mappings`, `masking_runs`,
`protection_events`. Migration `20261218020000-DataProtection.ts` is additive and
reversible with unique tenant/field and tenant/token constraints.

The pure-math core (`data-protection-math.util.ts`) detects email/phone/card/
Aadhaar/PAN PII, validates cards with the Luhn checksum, produces
format-preserving masks with a fixed hidden-part length (so masks do not leak
the original value's length), and generates deterministic HMAC-SHA256 tokens
with a version prefix plus one-way SHA-256 fingerprints. Dotted field paths are
selected and replaced on a deep clone, so a source payload is never mutated.

Workflow: create per-field masking policies (mask / tokenize / redact) → apply
them to an arbitrary JSON payload → tokenised values are stored as AES-256-GCM
ciphertext in the vault with IV and auth tag, and can only be revealed through a
restricted, individually audited `detokenize` endpoint. Every masking run and
reveal writes an audit event and a protection event. Production startup refuses
to process payloads unless `DATA_PROTECTION_KEY` is configured.

## Integration

- All three modules registered in `backend/src/app.module.ts`.
- Feature-gated sidebar entries plus `account-access.ts` labels (duplicate
  `/workspace/contracts` label from concurrent work was removed as a build fix).
- `api` default-import contract, `Button`/`Badge` variant types and `Card`
  onClick signature were respected so both pages type-check.
- Fixed a pre-existing syntax error in
  `zero-trust-security.service.ts` (`requireString(dto.user_id: userId, ...)`)
  that blocked the baseline compile.

## Verification

- 39 new Jest tests pass across 3 suites (16 cost allocation + 13 insurance +
  10 data protection).
- All three backend modules and their migrations report **0 TypeScript errors**
  in scoped tsconfigs (`tsconfig.cost-allocation.json`,
  `tsconfig.insurance-management.json`, `tsconfig.data-protection.json`).
- All three new frontend pages and the edited sidebar report **0 TypeScript
  errors** (`frontend/tsconfig.cost-allocation.json`, run through
  `with-heap.mjs`). Two genuine defects found by the new data-protection tests
  (empty PII kind list for non-string values and a variable-length email mask)
  were fixed rather than worked around.

**No whole-project green build is claimed.** During this cycle the shared tree
was being modified concurrently by another generator; full-project `tsc`
reported shifting errors in unrelated shared files (`audit`, `auth`,
`notifications`, `realtime`, `advanced-quality`). Those files were not changed
here, and the scoped verification above isolates this change set.

## Known boundaries

- Cost allocation derives drivers from caller-supplied targets; there is no live
  feed from warehouse or order tables. Posting updates only the budgets that
  already exist for a matching centre/period; it does not auto-create them.
- Allocation is a cent-exact arithmetic engine, not a general ledger posting:
  no journal entry is produced in the finance ledger.
- Insurance does not connect to an external insurer or payment gateway;
  settlements are recorded, not executed. Coverage limits are per-coverage
  aggregates, and no actuarial tariff or claims-reserving model is claimed.
- Tokenisation is deterministic and keyed, not a certified vault or HSM; tokens
  are identifiers, not credentials. Revealing a token is a privileged, audited
  operation, but access control relies on the existing workspace role model.
  Detection is pattern-based (no ML classifier) and should not be treated as
  exhaustive PII discovery.
- No signed-in browser QA, load-test coverage or certification is claimed.
