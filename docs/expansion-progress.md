# Expansion continuity

### Document access and scanning

Workspace members can receive, preview, download and revise shared documents
according to explicit grants. Managers can revoke access. Revision-bound scan
results quarantine affected files and invalidate pending signatures and OCR.
See [document sharing](document-sharing.md) and [document scanning](document-scanning.md).

## Signing, receiving and discovery recovery

The current cycle adds private document signing request management and review
downloads, partial supplier-return recovery with idempotent movement records,
and saved-search alert failure tracking and orderly shutdown. Signing checks
file ownership again at submission. See the linked workflow guides for the
individual API contracts and operational limits.

## Transactional workspace notifications

Marketplace and procurement order creation and operations assignments now stage
in-app notifications and email jobs with their business transactions. See
[transactional notification behavior and limits](transactional-notifications.md).

Lot expiry signals now connect tracked inventory to Operations Center triage.
See [lot expiry operations](lot-expiry-operations.md) for scope and escalation.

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
at receipt time. Retroactive allocation and partial supplier-return recovery
are supported under the constraints in the receiving guide.
No certification, load-test coverage or signed-in browser QA is claimed.

Current production contract: [release and recovery procedures](production-release.md).
Offsite database backup copies require external storage provisioning;
uploaded file bytes need a separate backup policy. CI/CD runs in
`.github/workflows/ci.yml` with disposable PostgreSQL checks and automated
zero-downtime deployment to the OCI VM and Cloudflare Worker. No full-project
certification is claimed.

The receiving guide describes receipt-to-invoice matching, controlled returns,
lot allocation and recovery. Preserve receiving idempotency and tenant
boundaries when extending bulk import and export workflows.

## Scheduled job visibility

Platform monitoring reports retention, recurring invoice, operations, search alert and notification delivery job status, last success, duration and consecutive failures. Completed outcomes are stored in the shared database, including across blue/green releases. Running state remains local to the instance serving the monitoring request. If the shared read fails, the response identifies its process-local fallback. A job is stale after twice its normal interval plus two minutes without completion. Disabled jobs are reported separately. Provider and database failures remain in application logs.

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
# Geo listing operations

Public Geo Commerce now searches live listings and accepts enquiries. Workspace
Geo provides listing management, qualification and assignment. Public listing
responses exclude internal moderation fields. Enquiry retries can use a
client request UUID. See [Geo listings and enquiries](geo-listings.md).

Procurement award, PO approval and return credit consistency procedures and
read-only migration checks are documented in
[Procurement and return consistency](procurement-consistency.md).

### Sourcing and shipping consistency

RFQ dispatch, quote submission and marketplace shipping transitions share transactional audit and notification handling. See [sourcing and shipping consistency](sourcing-shipping-atomicity.md).

### Signing, discovery and return recovery

Document managers can reissue or cancel signing links and signers can review the authorized file. Saved-search alerts retain successful baselines and expose retry state. Supplier returns support idempotent partial physical recovery with stock, lot, commitment and credit reconciliation. See the corresponding lifecycle, discovery and receiving guides for limits and migration requirements.

### Scheduled workspace reports

Saved report definitions can generate recurring snapshots with transactional history,
audit entries and owner notifications. See [scheduled reports](report-schedules.md).
