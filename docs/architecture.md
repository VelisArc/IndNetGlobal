# System Architecture

## Runtime Layers
- Frontend: Next.js (public marketplace + private workspace)
- Backend: NestJS modular monolith (API + procurement services)
- Data: PostgreSQL in production, SQLite in local dev
- Realtime: Socket.IO with Redis-compatible adapter for multi-instance fanout
- Cache/Coordination: Render Key Value or Redis-compatible service
- Search: OpenSearch/Elasticsearch (planned)
- AI: Python workers (planned)

## Scale Profile
- Frontend and backend are horizontally scalable behind Render web services.
- Backend exposes `/healthz` for liveness and `/readyz` for database readiness.
- PostgreSQL uses bounded connection pools with timeouts to avoid connection storms.
- PostgreSQL scale indexes are managed by migrations and cover tenant scoping, status filters, created-at timelines, chat fanout, audit trails, marketplace search, and procurement queues.
- WebSocket fanout uses Redis when `REDIS_URL` is configured, so multiple API instances can serve active users.
- Static frontend builds use Next.js compression, cache-aware image settings, and security headers.
- Deployments should keep at least two instances online for zero-downtime rollouts.

## Design Rule
- Public graph for discoverability
- Private graph for operational intelligence
- Controlled bridges only (RFQ, invite, scoped chat)
