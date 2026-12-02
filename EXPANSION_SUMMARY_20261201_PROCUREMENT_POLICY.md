# IndNetGlobal — Expansion Cycle 2026-12-01: Procurement Policy & Approval Matrix

## New subsystem
- **Procurement Policy Engine** (`/workspace/procurement-policy`, `api/v1/private/procurement-policy`): tenant-scoped policy rules (spend thresholds, category/supplier restrictions, approval requirements, delegation, escalation) with scope resolution; approval matrices with amount bands, approver roles/users, sequential/parallel/any-one routing and escalation windows; delegation of authority with amount/time/scope guards; transaction evaluation producing allowed/blocked/approval_required/escalated/warned with violation list and required approval chain; append-only evaluation ledger; executive summary.
- **Math core**: `procurement-policy-math.util.ts` — band resolution, approval chain, delegation validity, threshold checks, severity aggregation. 12 unit tests pass.
- **Migration** `20261231060000-ProcurementPolicy.ts` adds four additive PostgreSQL tables.
- **Frontend**: full workspace page with policies, matrices, delegations, evaluate and evaluations tabs plus summary cards.
- **Verification**: scoped backend `tsc` reports 0 errors in the new module; 12 Jest tests pass; new frontend page and sidebar report 0 TypeScript errors. No whole-project green build, signed-in browser QA or certification claimed.
- **Known boundaries**: policy evaluation is advisory (does not block external systems); approval chain resolution is amount-band based, not full multi-level delegation chains; no live notification dispatch for escalations. No certification claimed.
