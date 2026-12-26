# IndNetGlobal Documentation

Start here for the current, production-accurate documentation.

## Core

| Document | Contents |
| --- | --- |
| [architecture.md](architecture.md) | production topology, request flows, data model, scaling rules |
| [operations.md](operations.md) | deploy, rollback, health checks, DNS/TLS, secrets, monitoring |
| [api_specification.md](api_specification.md) | API versioning, auth modes, scopes, endpoint groups, errors |
| [permissions.md](permissions.md) | roles, account kinds, module access, API-key policy |
| [database_schema.md](database_schema.md) | table domains, isolation rules, migration policy |
| [frontend_routes.md](frontend_routes.md) | public, auth, workspace and admin routes with access |
| [seo_and_ai_discovery.md](seo_and_ai_discovery.md) | canonical, hreflang, sitemaps, robots, structured data, Search Console |

## Quality and operations

| Document | Contents |
| --- | --- |
| [QA_REPORT.md](QA_REPORT.md) | latest API/ecosystem run and coverage |
| [../qa/README.md](../qa/README.md) | QA harness usage, safety and cleanup |
| [BACKUP.md](BACKUP.md) | database and upload backup procedure |
| [ADMIN_FEATURE_GAP.md](ADMIN_FEATURE_GAP.md) | admin console gap list |
| [private_procurement_examples.md](private_procurement_examples.md) | procurement flow examples |
| [assistant-signals.md](assistant-signals.md) | explainable operational signals and scoring |
| [audit-evidence.md](audit-evidence.md) | audit exports, reporting and checksum checkpoints |
| [api-key-rotation.md](api-key-rotation.md) | API key rotation overlap and deployment |
| [notification-delivery-history.md](notification-delivery-history.md) | Private, paginated channel delivery history |
| [notification-delivery-queue.md](notification-delivery-queue.md) | Workspace alert preferences, delivery retries and operations |
| [chat-message-requests.md](chat-message-requests.md) | Chat message retries and delivery semantics |
| [geo-search-alerts.md](geo-search-alerts.md) | saved Geo searches and alerts |
| [feedback-triage.md](feedback-triage.md) | feedback ownership, triage history and support replies |
| [workspace-storage.md](workspace-storage.md) | storage allowance accounting and concurrent uploads |
| [document-version-uploads.md](document-version-uploads.md) | document revision uploads, downloads and restores |
| [document-legal-holds.md](document-legal-holds.md) | session-only legal holds and release evidence |
| [owner-panel-api-access.md](owner-panel-api-access.md) | owner capability register, key policy and smoke checks |
| [procurement-analytics.md](procurement-analytics.md) | currency-scoped dashboard metrics and report snapshots |
| [spend-analysis.md](spend-analysis.md) | multi-dimensional spend cube and CSV exports |
| [workspace-webhooks.md](workspace-webhooks.md) | opt-in tenant-scoped workspace webhook delivery |
| [gateway-refund-ledger.md](gateway-refund-ledger.md) | platform payment-gateway refund ledger and review queue |
| [inbound-receiving.md](inbound-receiving.md) | inbound plans, receipts and lot tracking |
| [stock-control.md](stock-control.md) | stocktaking counts, replenishment and balance diagnostics |
| [production-release.md](production-release.md) | release gates, blue/green deploy and rollback |
| [expansion-progress.md](expansion-progress.md) | completed platform expansion stages |

## Historical planning documents

These describe earlier plans and may not match the current build:

`mvp_plan.md`, `roadmap.md`, `build_progress.md`, `ai_design.md`.

## Rule

When behaviour changes, update the document that describes it in the same
change. Documentation that contradicts the code is a bug.
