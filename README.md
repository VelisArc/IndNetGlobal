# Research-Grade B2B Business Ecosystem Platform

This repository contains the architecture, design, and implementation roadmap for a comprehensive, research-grade B2B business ecosystem platform. This platform combines a marketplace, private workflow engine, procurement orchestration system, geo-commerce module, supplier discovery network, and an AI-driven business assistant.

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
* [Frontend Route Map](docs/frontend_routes.md)
* [Role/Permission Matrix](docs/permissions.md)
* [Workflow Diagrams](docs/workflows.md)
* [AI Agent Design](docs/ai_design.md)
* [MVP Implementation Plan](docs/mvp_plan.md)
* [Phased Roadmap](docs/roadmap.md)

## Render Deployment

This repo is prepared for Render with:

1. `indnetglobal-backend` as a Node web service
2. `indnetglobal-frontend` as a Node web service
3. `indnetglobal-db` as a free Render Postgres database

The deployment blueprint is defined in `render.yaml`.

### Important environment variables

* Frontend: `NEXT_PUBLIC_API_URL`
* Backend: `FRONTEND_ORIGIN`
* Backend: `JWT_SECRET`
* Backend: `DATABASE_URL`

### Database mode

* Local development defaults to SQLite.
* Hosted deployment automatically switches to PostgreSQL when `DATABASE_URL` is present.

### Free-tier note

Render's free Postgres is suitable for testing and hobby use, but it expires after 30 days.
