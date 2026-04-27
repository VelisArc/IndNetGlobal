# System Architecture

The B2B Platform is designed with a modular, scalable, and secure architecture, separating the public marketplace from the private operational intelligence graph.

## 1. Frontend Layer

* **Frameworks:** React + Next.js (TypeScript)
* **Architecture:** SSR (Server-Side Rendering) for public pages (Marketplace, Geo Listings) + Dashboard SPA (Single Page Application) hybrid for the private company workspace.
* **Styling:** Tailwind CSS + custom component-based design system.
* **State Management:** Appropriate React state management for complex UI (like BOM builders and workflow graphs).

## 2. Backend API Layer

* **Frameworks:** Node.js + TypeScript, NestJS.
* **Architecture:** Modular monolithic or microservices approach (NestJS modules for Authentication, Org Management, Product Catalog, Private Workflow, Geo Commerce).
* **Protocols:** REST (for standard CRUD and simple integrations) + GraphQL (for complex, nested data retrieval like BOM graphs and nested categories).
* **Security Gateway:** Rate limiting, WAF, API Key management.

## 3. Data & Storage Layer

* **Primary Source of Truth:** PostgreSQL (Strict relational schemas, constraints, JSONB for flexible attributes).
* **Search Engine:** Elasticsearch or OpenSearch (Keyword search, faceted search, semantic search).
* **Caching & Fast Data:** Redis (Session management, caching frequent lookups, rate limiting counters).
* **File Storage:** Object Storage (e.g., AWS S3, Cloudflare R2) for PDFs, catalogs, images, technical datasheets, compliance docs.

## 4. Processing & Event System

* **Event-Driven Services:** Message Queues (RabbitMQ/Kafka/Redis Streams) for handling async events like quote requests, order status changes, and document generation.
* **Audit Logging:** Every critical action triggers an immutable audit log event.
* **Background Workers:** Processing batch imports, generating reports.

## 5. AI & Intelligence Layer

* **Framework:** Python microservices (FastAPI).
* **Capabilities:** Async jobs for processing PDFs, extracting specs, AI matching, translation, and scoring.
* **Integration:** Communicates with the core Node.js backend via message queues or internal APIs.

## 6. Infrastructure & Operations

* **Deployment:** Containerized via Docker.
* **Orchestration:** Kubernetes (or ECS/Nomad) depending on scale.
* **CI/CD:** Automated testing and deployment pipelines.
* **Observability:** Tracing, logs, and metrics (e.g., Datadog, Prometheus, Grafana, ELK stack).
* **Feature Management:** Feature flags for controlled rollouts (e.g., Phase 3 Geo-Commerce).

## 7. Security Architecture

* **Data Isolation:** Strict organization-level isolation (Row-Level Security in Postgres or application-level tenancy checks).
* **Encryption:** At rest and in transit.
* **Access Control:** RBAC (Role-Based Access Control) with granular permissions.
* **Compliance:** 2FA, session management, and document access controls.
