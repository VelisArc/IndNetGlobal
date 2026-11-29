# Expansion continuity

Preserve these completed capabilities on subsequent cycles; inspect their current
implementation before adding overlapping features.

| Milestone | Implemented capability |
| --- | --- |
| Operations Center (`bbb2586` / `8a7655f`) | Tasks, dependencies, checklists, history, exception triage, supplier delivery scorecards, overdue reminders |
| Stock Control (`e330901` / `379a4b7`) | Blind stocktakes, independent review, atomic reconciliation, version protection, replenishment planner, shared safe CSV |
| Inbound Receiving (`75c2dfd`) | Expected-stock ledger, PO-line allocation, partial/quality receipts, request idempotency, linked receipt lots, incoming balance/planner integration, late/quality Operations tasks, supplier receipt-quality counts |
| Directory filters (`fd7e8c8`) | City/state and verification discovery filters |
| Current: Production release safety | Shared startup/deploy configuration policy, verified TLS, coalesced readiness and draining, private response caching, safer error diagnostics, atomic private backups, unique checksum-verified restore drills, deployment lock and mandatory predeployment backup, resilient session refresh, consistent directory filters/pagination |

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
at receipt time; retroactive lot allocation and return reversals are not implemented.
No certification, load-test coverage or signed-in browser QA is claimed.

Current production contract: [release and recovery procedures](production-release.md).
Offsite backup transfer needs the secondary SSH key and trusted host provisioning;
uploaded file bytes need a separate backup policy. CI is now published as an
active GitHub workflow with disposable PostgreSQL checks. No full-project
certification is claimed.

Next valuable frontier: connect immutable inbound receipts to the existing invoice/
three-way-match machinery; implement controlled supplier returns and receipt
reversals with lot/reservation safety; extend bulk import/export contracts where
actual customer workflows justify them. Preserve receiving idempotency and tenant
boundaries throughout those extensions.

## Cycle: 2026-11-29 deployment
- Re-verified backend build, Jest (139 tests / 23 suites) and frontend toolchain.
- Published a new commit and deployed backend to the primary host via the
  verified deploy-primary.sh pipeline (build, preflight config check, database
  snapshot, health/commit probe, automatic rollback on failure).
- Re-deployed the Next.js/OpenNext frontend to Cloudflare Workers.
