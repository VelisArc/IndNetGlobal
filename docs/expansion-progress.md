# Expansion continuity

Preserve these completed capabilities on subsequent cycles; inspect their current
implementation before adding overlapping features.

| Milestone | Implemented capability |
| --- | --- |
| Operations Center (`bbb2586` / `8a7655f`) | Tasks, dependencies, checklists, history, exception triage, supplier delivery scorecards, overdue reminders |
| Stock Control (`e330901` / `379a4b7`) | Blind stocktakes, independent review, atomic reconciliation, version protection, replenishment planner, shared safe CSV |
| Inbound Receiving (`75c2dfd`) | Expected-stock ledger, PO-line allocation, partial/quality receipts, request idempotency, linked receipt lots, incoming balance/planner integration, late/quality Operations tasks, supplier receipt-quality counts |
| Directory filters (`fd7e8c8`) | City/state and verification discovery filters |
| Production release safety | Shared startup/deploy configuration policy, verified TLS, coalesced readiness and draining, private response caching, safer error diagnostics, atomic private backups, unique checksum-verified restore drills, deployment lock and mandatory predeployment backup, resilient session refresh, consistent directory filters/pagination |
| Supplier Returns/RMA, Bulk Data Exchange, AP Ops & Unified Signals (2026-12-25) | Immutable `inbound_rma_returns` + `inbound_rma_return_events` with idempotent receipt reversal/RTV, lot & reservation protection, trigger-safe incoming commitment reopening, RMA lifecycle (`requested → dispatched → acknowledged → credited/closed/cancelled`), credit note linkage, three-way match net-accepted & credit-note reconciliation; shared RFC 4180 formula-safe CSV util + dry-run/atomic bulk imports & 10,000-row server exports for Inventory, Inbound Plans/Returns, Purchase Orders, Invoices & Operations Tasks; AP completeness (recurring schedule list/edit/pause/delete, shared reference FX rate CRUD, persisted `payment_dunning_history` + notifications, exact decimal credit/debit/payment guards, invoice state machine, currency-grouped summary); Operations Center signals for `inbound_return`, overdue `invoice` & submitted `stocktake`, scorecard RMA/claim counts, bulk task update |

The current cycle also makes legacy procurement delivery recording transactional,
guards terminal PO changes and item deactivation against open incoming commitments,
and shares fixed-point quantity arithmetic and workflow timeline presentation.
PostgreSQL guards protect these commitments from older application writers too;
stock-changing updates must advance the inventory version. Application rollback
leaves the additive database guards installed.
Shared input labels, help text and validation errors now have explicit accessible
associations and invalid-state attributes; no formal accessibility audit is claimed.

Known boundaries: direct adjustments retain their documented existing behavior;
incoming plans are explicitly created, not inferred from all historical orders.
Supplier names without a PO/profile link are not guessed. Lot tracking is optional
at receipt time or through controlled full-receipt allocation. Dispatched or
acknowledged supplier returns can be recovered before credit is issued, with
physical-return confirmation and stock, lot and commitment checks.
No certification, load-test coverage or signed-in browser QA is claimed.

Current production contract: [release and recovery procedures](production-release.md).
Offsite database backup copies require external storage provisioning;
uploaded file bytes need a separate backup policy. CI/CD runs in
`.github/workflows/ci.yml` with disposable PostgreSQL checks and automated
zero-downtime deployment to the OCI VM and Cloudflare Worker. No full-project
certification is claimed.

Next valuable frontier: extend bulk contracts where actual customer workflows
justify them, and improve stock traceability across outbound movements.

## Scheduled job visibility

Platform monitoring reports per-instance retention, recurring invoice and operations reminder job status, last success, duration and consecutive failures. Status is process-local and resets on restart. A job is stale after twice its normal interval plus two minutes without completion. Disabled reminders are reported separately. Provider and database failures remain in application logs.

### Scheduled maintenance hardening

Recurring invoice generation now locks each due schedule on PostgreSQL and commits
the invoice and schedule advancement together. Templates are scoped to the
schedule workspace. Calendar advancement uses UTC and clamps month ends. A failed
schedule does not block other schedules. Retention sweeps isolate individual
cleanup failures and prevent overlapping runs within a process.

### Document history and private file recovery

Document revisions now preserve the original file and restore by appending a
new revision. PostgreSQL serializes revision changes on the document row.
Changing a revision invalidates cached OCR and cancels pending signatures.
Signature submission uses a conditional update to prevent duplicate signing.
The deployment installs a daily checksum-verified file backup service with
isolated restore and optional separate-filesystem replication. See
[private runtime file recovery](file-backups.md) for configuration and limits.

### Document legal holds and supplier return recovery

Independent document holds protect against manual and retention deletion, with
audited placement and release, workspace management and PostgreSQL safeguards.
See [document legal holds](document-legal-holds.md). Supplier return recovery
restores confirmed physical stock and eligible purchase commitments before
credit issuance, with an immutable movement and return history.

### Existing receipt lot allocation

Untracked receipts can be assigned to a lot without changing aggregate stock.
Allocation history, controlled revocation, return-lot enforcement and
PostgreSQL safeguards preserve receipt provenance. See
[inbound receiving](inbound-receiving.md).

### Outbound lot issues

Inventory supports audited lot-specific issues and confirmed reversals.
Stock reductions protect tracked lots. See [inventory lot issues](inventory-lot-issues.md).
Lot issues can fulfill a specific reservation and restore that reservation on
reversal. Reservation history includes the corresponding fulfillment records.
Warehouse transfers also preserve source and destination lot provenance
through dispatch and receipt. See [inventory lot issues](inventory-lot-issues.md).
