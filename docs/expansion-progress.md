# Expansion continuity

Preserve these completed capabilities on subsequent cycles; inspect their current
implementation before adding overlapping features.

| Milestone | Implemented capability |
| --- | --- |
| Operations Center (`bbb2586` / `8a7655f`) | Tasks, dependencies, checklists, history, exception triage, supplier delivery scorecards, overdue reminders |
| Stock Control (`e330901` / `379a4b7`) | Blind stocktakes, independent review, atomic reconciliation, version protection, replenishment planner, shared safe CSV |
| Inbound Receiving (`75c2dfd`) | Expected-stock ledger, PO-line allocation, partial/quality receipts, request idempotency, linked receipt lots, incoming balance/planner integration, late/quality Operations tasks, supplier receipt-quality counts |
| Supplier returns + three-way match (this cycle) | Receipt-backed return claims with independent approval, reservation/lot/on-hand safety, idempotent requests, outbound movements, Operations recovery tasks, workspace return register and true PO/receipt/invoice matching |
| Directory filters (`fd7e8c8`) | City/state and verification discovery filters |
| Current: Production release safety | Shared startup/deploy configuration policy, verified TLS, coalesced readiness and draining, private response caching, safer error diagnostics, atomic private backups, unique checksum-verified restore drills, deployment lock and mandatory predeployment backup, resilient session refresh, consistent directory filters/pagination |
| Supply-chain settlement, landed costs & line-level 3-way match (latest) | Supplier RMA acknowledgement, replacement inbound plan auto-settlement, credit-note reconciliation & dispute escalation, idempotent landed-cost allocation with moving-average inventory valuation, structured PO-to-invoice generation & line-level 3-way match, replenishment-to-PO creation, executive supply-chain health telemetry |
| Enterprise Operations, Quality, Webhooks & Rate Contracts (2026-11-29 expansion) | Standing Supplier Rate Contracts & compliant PO generation, Multi-Warehouse Command Center (transfers register, lot/expiry traceability, stock reservations, ABC/valuation/alerts, bulk CSV), Enterprise Treasury Hub (credit/debit notes, payment terms, recurring billing sweeps, bank reconciliation, dunning, FX rates, printable receipts), Quality Management (IQC inspections, NCRs & CAPA lifecycle, COPQ), Outbound Webhooks (HMAC-SHA256 signed endpoints, topic subscriptions, delivery ledger & dead-letter replay) |
| Durable Webhook Delivery (2026-11-29 follow-up) | Persisted delivery queue, multi-instance-safe PostgreSQL claims, asynchronous HTTP delivery, four bounded exponential retry delays, crash-recovery leases, accurate queue/latency summaries, next-attempt visibility, DNS-rebinding-resistant pinned targets, no redirects, and bounded response excerpts |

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
at receipt time; retroactive lot allocation and purchase-order un-receipt reversals
are not implemented. Supplier returns are separate receipt-backed claims and do not
rewrite PO received counters. PO invoice matching uses line-level quantities when
structured order-line IDs are present, and document totals for legacy invoices.
No certification, load-test coverage or signed-in browser QA is claimed.

Current production contract: [release and recovery procedures](production-release.md).
Offsite backup transfer needs the secondary SSH key and trusted host provisioning;
uploaded file bytes need a separate backup policy. CI is now published as an
active GitHub workflow with disposable PostgreSQL checks. No full-project
certification is claimed.

Next valuable frontier: supplier-side return acknowledgement and credit-note
reconciliation, receipt-level invoice line matching, landed-cost allocation, and
bulk import/export contracts where actual customer workflows justify them. These
settlement features are now implemented below; the next cycle should reassess gaps
against the latest schema and customer workflows. Preserve receiving idempotency,
return reservation safety and tenant boundaries throughout those extensions.

## Cycle: 2026-11-29 deployment & massive ecosystem expansion
- Re-verified backend build, Jest (156 tests / 28 suites) and frontend Next.js build.
- **Supply-Chain Settlement, Landed Cost & RMA Recovery**: Added `InboundLandedCost` allocation (freight/customs/insurance/handling/packaging/inspection) updating receipt effective unit cost and moving-average inventory valuation; added supplier return RMA acknowledgement, replacement inbound plan generation, credit-note reconciliation, and dispute escalation.
- **Standing Supplier Rate Contracts (`/workspace/contracts`)**: Added `RateContract` entity, PostgreSQL migration (`20261129180000`), spend ceiling enforcement, status lifecycle (`draft`/`active`/`suspended`/`expired`/`terminated`), contract editing & released-PO tracking, and one-click compliant PO release UI.
- **Enterprise Outbound Webhooks & Event Bus (`/workspace/webhooks`)**: Added AES-256-GCM encrypted webhook endpoints (`20261129200000`), SSRF-protected URL/DNS validation, HMAC-SHA256 payload signatures, live domain event emission across Procurement, Inbound, Quality, Sourcing, and Payment, delivery audit ledger, test pings, and dead-letter replay.
- **Supplier Quality Management & NCR/CAPA (`/workspace/quality`)**: Added Incoming Quality Control (IQC) inspections with dynamic parameter checklists (`20261129210000`), auto-NCR opening on rejection, 8D/CAPA lifecycle transitions (`open` -> `containment` -> `root_cause` -> `capa_verified` -> `closed`), Cost of Poor Quality (COPQ) tracking, and supplier quality scorecards.
- **Competitive e-Sourcing RFx & Tender Award (`/workspace/sourcing`)**: Added `SourcingRfx` & `SourcingBid` (`20261129220000`), configurable TCO evaluation weights (price, lead time, quality, payment/warranty terms), multi-bid comparison matrix, shortlist workflow, and transactional one-click Award-to-PO conversion.
- **Stock Control Replenishment-to-PO**: Added multi-item selection in `/workspace/stock-control` Replenishment Planner to generate consolidated Purchase Orders via `POST /private/procurement/purchase-orders/from-replenishment`.
- **AI Supply-Chain Copilot (`/workspace/assistant`)**: Integrated open NCRs, expiring rate contracts, active RFx tenders, and dead-letter webhook signals, one-click Operations playbook execution (`POST /private/assistant/actions`), interactive natural-language Supply Chain Copilot (`POST /private/assistant/ask`), and Reorder Budget Simulator (`POST /private/assistant/simulate-reorder`).
- **Durable Webhook Delivery**: Domain events are saved to the delivery ledger before returning to business workflows. A database-backed worker sends batches asynchronously and retries failures after 30 seconds, 2 minutes, 10 minutes, and 1 hour before dead-lettering. PostgreSQL row locks with `SKIP LOCKED` coordinate multiple API instances; two-minute leases recover work after a process crash. Receivers should deduplicate using `X-IndNet-Delivery` because delivery is at least once.

## Cycle: 2026-11-29 recurring billing reliability
- Recurring invoice runs lock each due schedule inside a database transaction and commit the invoice, period key, and next occurrence atomically. A unique organization/schedule/period index provides a second idempotency guard across backend replicas.
- Monthly and quarterly runs retain their configured billing day through short months; yearly schedules retain their original month/day. Schedule creation validates calendar dates, frequency, billing day, and end-date order.
- Generated invoices use the scheduled period as their invoice date, publish the standard `invoice.created` webhook, and write an audit event. Failures remain visible on the schedule and are retried by the hourly runner.
- The interactive sweep is scoped to the requesting organization; only the internal maintenance runner processes all organizations.

Known boundaries: each schedule emits at most one overdue period per sweep, so long outages catch up over successive hourly runs. Failed runs store a safe summary rather than database error details. Recurring invoices copy the selected template's current line items and totals; usage-based proration and automatic tax recalculation are not included.

## Cycle: 2026-11-30 demand forecasting & supplier risk scoring
- **Demand Forecasting Engine** (`/workspace/forecasting`, `POST /private/forecasting/sweep`, `POST /private/forecasting/items/:id/forecast`): Added pure-math forecasting core (`forecasting-math.util.ts` with 28 passing tests) implementing Holt's linear exponential smoothing with multiplicative monthly seasonality, weighted moving average fallback, service-level safety stock with lead-time variability, EOQ lot sizing, and hold-out backtesting (MAPE, bias, hit-rate). Entities: `DemandForecast` (immutable, versioned per run), `ReorderRecommendation` (pending/accepted/rejected/expired/converted), `ForecastingPolicy` (org-level config with per-item overrides). Scheduler runs 2×/day (configurable), auto-generates reorder recommendations from forecasts, integrates with existing `POST /private/procurement/purchase-orders/from-replenishment`. Notification push for critical/high-priority recommendations.
- **Supplier Risk Scoring Engine** (`/workspace/risk`, `POST /private/risk/sweep`, `POST /private/risk/suppliers/:id/score`): Added 7-component weighted risk model (delivery, quality, commercial, responsiveness, dispute, verification, concentration) with neutral-50 baseline for missing evidence, normalised weights, band thresholds (low/moderate/elevated/high/critical), and degradation notifications. Evidence gathered from POs (on-time delivery, spend), quality NCRs, disputes, rate contracts, verification cases, and supplier profiles. Versioned snapshots with manual override (adjustment ±50 pts + reason). 13 math tests pass. Integrates with existing audit & notification systems.
- **Migrations**: `20261129231000-DemandForecastingAndReplenishment.ts` (3 tables), `20261129232000-SupplierRiskScoring.ts` (2 tables).
- **Tests**: 41 new unit tests (28 forecasting + 13 risk); all 118 existing core tests still pass.
- Recurring invoice runs lock each due schedule inside a database transaction and commit the invoice, period key, and next occurrence atomically. A unique organization/schedule/period index provides a second idempotency guard across backend replicas.
- Monthly and quarterly runs retain their configured billing day through short months; yearly schedules retain their original month/day. Schedule creation validates calendar dates, frequency, billing day, and end-date order.
- Generated invoices use the scheduled period as their invoice date, publish the standard `invoice.created` webhook, and write an audit event. Failures remain visible on the schedule and are retried by the hourly runner.
- The interactive sweep is scoped to the requesting organization; only the internal maintenance runner processes all organizations.

Known boundaries: each schedule emits at most one overdue period per sweep, so long outages catch up over successive hourly runs. Failed runs store a safe summary rather than database error details. Recurring invoices copy the selected template's current line items and totals; usage-based proration and automatic tax recalculation are not included.
