# IndNetGlobal Architecture

IndNetGlobal is a B2B supplier-discovery and procurement platform. It is a
modular monolith API with a separately deployed Next.js frontend. This document
describes the production topology, request flows and the rules that keep tenant
data isolated.

## Production topology

```text
Browser
  │  HTTPS
  ▼
Cloudflare edge (TLS, WAF, DNS, HTTP→HTTPS)
  ├── indnet.in / www.indnet.in ─────────┐
  ├── indnetglobal.com / www ────────────┤
  │                                      ▼
  │                    Cloudflare Worker `indnetglobal-frontend`
  │                    (Next.js 15 App Router via OpenNext)
  │                                      │
  │                                      │  /api/v1/* rewrite + direct API calls
  │                                      ▼
  └── api.indnet.in / api.indnetglobal.com ──► nginx :443
                                                 │ reverse proxy
                                                 ▼
                                      NestJS API :3001 (systemd `indnet-backend`)
                                                 ├── PostgreSQL (local, `indnetglobal`)
                                                 ├── Redis (local; Socket.IO adapter, throttling)
                                                 └── local uploads directory
```

- **Frontend** is one Worker build serving both apexes. It is built automatically
  from `main` on push. Static assets are edge-cached; application routes render
  per request because canonical URLs, sitemaps and robots are host-aware.
- **API** is a single NestJS process. nginx terminates TLS (Cloudflare Full mode;
  origin certificate) and proxies `/api/v1` to `127.0.0.1:3001`.
- **Database** is PostgreSQL managed on the same host. Migrations run at boot
  when `DB_MIGRATIONS_RUN=true`; `DB_SYNCHRONIZE` stays `false`.
- **Redis** backs Socket.IO fan-out and throttling. The process degrades to
  in-memory behaviour if Redis is unavailable.
- **Email** is sent through Resend; `indnet.in` and `indnetglobal.com` are both
  verified sender domains.
- **Payments**: Razorpay checkout is used only for platform subscriptions.
  Product purchases are settled directly with the seller (COD or seller UPI or
  payment link).

## Request flows

### Public catalogue
1. Browser calls the public API (`/api/v1/public/catalog/*`, `/api/v1/public/*`)
   or loads a server-rendered page.
2. NestJS reads through TypeORM. Public responses exclude non-public products,
   private organisations and personal identities.
3. The Worker caches static assets; API responses set their own cache headers.

### Authenticated workspace
1. Sign-in returns a short-lived access token and a rotating refresh token.
2. Requests carry `Authorization: Bearer <access token>`; refresh is transparent
   in the browser client.
3. `JwtAuthGuard` validates the token, `OrgScopeGuard` pins the request to the
   token's `organization_id` (an `x-org-id` header may only repeat it), and
   `RolesGuard` applies endpoint roles.
4. Every mutation records an activity-ledger entry with the acting user, so
   workspace admins and platform staff can attribute changes.

### API-key integrations
1. A workspace owner creates a scoped key; only the hash is stored.
2. Calls send `x-api-key`. The guard resolves the key, verifies status and
   expiry, maps it to its organisation and role, and enforces the route's
   required scope.
3. Platform keys and workspace keys are separate scopes; a workspace key can
   never call platform-admin routes.

### Realtime
Socket.IO clients authenticate with the same JWT, join organisation rooms and
receive connection, inquiry, chat and notification events. Events are fanned out
through Redis when configured.

## Data model overview

- `organizations` — tenant root; `type` distinguishes company vs `personal`.
- `users`, `teams`, `team_members` — identity and role assignment.
- `company_profiles`, `company_addresses`, `company_certifications` — public
  company identity, completeness and trust signals.
- `products`, `product_images`, `product_variants`, `product_price_tiers`,
  `categories`, `brands` — catalogue. `listing_type` separates physical
  products from professional service listings; services use the quote flow.
- `product_connections`, `connections` — listing-level and company-level links.
- `inquiries` — product inquiries and B2B sourcing requests (metadata carries
  request type, product, quantity and open-pool state).
- `quotes`, `purchase_orders`, `approvals` — procurement.
- `marketplace_orders` — direct product purchases with an immutable snapshot.
- `disputes` — order-linked buyer/seller cases with a threaded history, seller
  resolution proposal, buyer acceptance, platform escalation and admin decision.
- `razorpay_webhook_events` — idempotency ledger for subscription webhooks.
- `warehouses`, `inventory_items`, `inventory_movements`, `stock_lots`,
  `stock_reservations`, `stock_transfers` — inventory.
- `shipments`, `carriers`, `shipment_tracking`, `customs_entries`,
  `container_shipments` — logistics.
- `documents`, `document_versions` — document vault.
- `chat_threads`, `chat_messages`, `notifications` — messaging.
- `audit_logs`, `activity_events` — governance.
- `api_keys` — hashed keys, scopes, rotation and revocation metadata.
- `auth_registration_otps` — pending email-verified signups.

Migrations live in `backend/src/migrations`; the schema is created and upgraded
only through them.

## Frontend structure

- `src/app` — App Router routes. Public pages, auth pages, `/workspace/*` and
  `/admin/*` live side by side.
- `src/components` — shared UI, public header/footer and workspace shell.
- `src/stores/auth-store.ts` — session, refresh and profile state.
- `src/lib/api.ts` — Axios client with transparent refresh, API-key support and
  silent-status handling.
- `src/lib/site-origin.ts` — resolves the request host to its canonical origin
  (`indnet.in` or `indnetglobal.com`, `www` folding into the apex).
- `src/lib/account-access.ts` — personal vs company workspace modules; the
  sidebar and the route gate read the same list.
- `src/middleware.ts` — legacy admin redirects, dossier deep links and
  `X-Robots-Tag: noindex` for private areas.

## Reliability and operations

- `GET /api/v1/health` is the liveness probe used by deploys.
- Every response carries `X-Request-Id`; error payloads include the same id.
- Backend deploy: build `dist`, copy `src dist package.json` to
  `/opt/indnetglobal/backend`, restart `indnet-backend`, then check health.
- Frontend deploy: push to `main`; Cloudflare Workers builds the Worker.
- Backups: see `docs/BACKUP.md`.
- Deep API verification: `node qa/run.mjs` (see `qa/README.md`).

## Scaling rules

- Keep database work tenant-scoped and indexed; every new table needs indexes on
  `organization_id` plus the filter columns used by its list endpoint.
- Do not introduce a second source of truth for account kind or permissions;
  extend `account-access.ts` and the backend guards instead.
- Public endpoints must never expose personal organisations or unpublished
  products.
- Any new public page needs metadata, canonical and a sitemap entry; any new
  private page must be added to the noindex list and `robots.txt`.
- The API process is single-node today. Before adding instances, move uploads to
  shared object storage and confirm Redis is required, not optional, on boot.
