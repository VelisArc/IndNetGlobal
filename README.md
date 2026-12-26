# IndNetGlobal B2B Business Ecosystem

This repository contains the Next.js frontend and NestJS backend for the
IndNetGlobal marketplace, company workspace, procurement, inventory, receiving,
operations, company discovery and geo-commerce application.

The current [production release contract](docs/production-release.md) describes
configuration gates, deployment, recovery and known operational limits. Completed
expansion stages are recorded in [project continuity](docs/expansion-progress.md).
Private upload recovery is covered in [file backups](docs/file-backups.md).

## Core Goals

1. **Public Marketplace:** B2B product discovery, supplier discovery, RFQs, and verified business profiles.
2. **Private Company Workspace:** Confidential product blueprints, BOMs, sourcing graphs, supplier chains, approvals, orders, and documents for each organization.
3. **Geo-Commerce Module:** Land and area-based listings with hierarchy, map support, and direct contact workflows.
4. **AI Assistant:** Supplier matching, quote extraction, product spec normalization, BOM analysis, workflow generation, fraud detection, and more.
5. **Enterprise-Grade Foundation:** Strict permissions, audit logs, verification, and complete data isolation between public discoverability and private operational intelligence.

## Master Execution Principle

**Keep the public marketplace and private company graph separated.**

* **Public:** Discoverability.
* **Private:** Operational intelligence.

Controlled bridges exist between them: inviting suppliers, linking components, requesting quotes, shared workspaces, and access-limited chat.

## Best Practical Advice / Implementation Wedge

The recommended starting point (Phase 1/MVP) is **"Private Procurement + Supplier Network + BOM Workflow"**.
Later phases will introduce the IndiaMART-style public discovery and the land/geo commerce modules.

## Project Deliverables

The documentation is organized into the following key deliverables, located in the `docs/` directory:

* [System Architecture](docs/architecture.md)
* [Database Schema](docs/database_schema.md)
* [API Specification](docs/api_specification.md)
* [Owner Panel API Access](docs/owner-panel-api-access.md)
* [API Key Rotation](docs/api-key-rotation.md)
* [Procurement Analytics](docs/procurement-analytics.md) & [Spend Analysis](docs/spend-analysis.md)
* [Inbound Receiving](docs/inbound-receiving.md) & [Stock Control](docs/stock-control.md)
* [Document Legal Holds](docs/document-legal-holds.md) & [Workspace Webhooks](docs/workspace-webhooks.md)
* [Gateway Refund Ledger](docs/gateway-refund-ledger.md)
* [Security Policy](SECURITY.md)
* [Private Procurement API Examples](docs/private_procurement_examples.md)
* [Frontend Route Map](docs/frontend_routes.md)
* [Role/Permission Matrix](docs/permissions.md)
* [Operations Runbook](docs/operations.md)
* [AI Agent Design](docs/ai_design.md)
* [MVP Implementation Plan](docs/mvp_plan.md)
* [Phased Roadmap](docs/roadmap.md)

## Production database bootstrap

The repository ships a baseline plus incremental PostgreSQL migrations. On a
new database the baseline builds mapped tables; an additive schema reconciler
also protects deployments with missing tables/columns. A first deploy uses:

```env
DB_MIGRATIONS_RUN=true
DB_SYNCHRONIZE=false
```

Set `DB_BOOTSTRAP_SCHEMA=false` if you manage schema creation entirely by hand.
On existing databases the reconciler can add missing schema objects. It does not
drop, rename or retype existing objects. Production automatic synchronization is
rejected; schema changes belong in reviewed migrations.

## Health and metrics

- `GET /healthz` (also `/health`, `/api/v1/health`) — liveness and release info.
- `GET /readyz` — database check with latency, plus email/Redis configuration state.
- `GET /metrics` — Prometheus text (request counts, latency, 5xx, memory).
  Hidden in production unless `METRICS_ENABLED=true` or `METRICS_TOKEN` is set;
  with a token send `Authorization: Bearer <token>` or `x-metrics-token`.

## Verification

```bash
cd backend && npm run build && npm test
cd ../frontend && npm run build
```

Developer runtime on SQLite (isolated file):

```bash
cd backend
USE_SQLITE=true SQLITE_PATH=./data/dev.sqlite PORT=3101 node dist/main.js
```

## Cloudflare Worker (frontend)

- **Root directory:** `frontend`
- **Build and deploy command:** `npm run pages:deploy`
- **Configuration:** `frontend/worker.wrangler.jsonc` (OpenNext Worker and assets)
- **Node:** 22.13 or newer
- **Toolchain:** Next.js `15.5.29`, `@opennextjs/cloudflare` `1.20.x` and
  `wrangler` `4.172.x` as pinned in the lockfile.
- Set `NEXT_PUBLIC_API_URL=https://api.indnet.in/api/v1`
  in the build environment. Production builds fall back to that URL if
  the variable is absent; development uses `http://localhost:3001/api/v1`.

Always deploy a new build from the latest `main` commit — retrying an old
deployment rebuilds the old commit and its old dependency versions.

