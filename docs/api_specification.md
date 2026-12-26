# API Specification

Last updated: December 26, 2026 · API version: `2.1.0`

Base URL: `https://api.indnet.in/api/v1`
Alternate API host: `https://api.indnetglobal.com/api/v1`
Frontend same-origin proxy: `https://indnet.in/api/v1` / `https://indnetglobal.com/api/v1`

Both API hosts expose the same backend and allow both frontend origins.

## Versioning and format

- The version is in the path (`/api/v1`). Breaking changes ship as `/api/v2`.
- Requests and responses are JSON (`application/json`), except uploads
  (`multipart/form-data`), CSV exports, XML sitemaps, and e-signature downloads.
- Identifiers are UUID v4 strings (except provider payment-gateway order IDs).
  Timestamps are ISO 8601 UTC.
- List endpoints accept `page` (1-based) and `limit`. The server caps `limit`
  (`page` max 100000, catalogue `limit` max 60–100 depending on the endpoint).
- Sorting uses `sort_by` and `sort_order` (`ASC`/`DESC`).
- Every response includes `X-Request-Id`; report it with any support issue.
- Authenticated and credentialed responses return `Cache-Control: private, no-store`.

## Authentication

Three modes exist; the route decides which are accepted. Never send both
`Authorization: Bearer` and `x-api-key` on the same request (`401`).

### Bearer session
```http
Authorization: Bearer <access_token>
```
Short-lived access token plus a rotating refresh token issued at login. The
browser client refreshes transparently. Private routes are pinned to the token's
`organization_id`; `x-org-id`, when sent, must match it.

### Workspace API key
```http
x-api-key: indnet_workspace_<secret>
```
Created by an eligible company role in **Workspace → API Keys**. Keys carry 384
bits of entropy, are stored only as SHA-256 hashes, and are displayed once
(with optional PEM envelope download for storage — Base64 encoding is not
encryption). Keys are rechecked against the owner's current role and company
eligibility on every request.

- `POST /private/api-keys` accepts either an explicit `scopes` array or a
  `template_id`. When `scopes` is omitted, the template's permissions are applied
  and filtered by the caller's role; an unknown template returns `400` and a
  template outside the caller's role returns `403`.
- `POST /private/api-keys/:id/rotate` rotates the secret immediately by default,
  or accepts `overlap_seconds` (`0`–`3600`, capped by key expiry) to keep the
  previous hash valid during zero-downtime rollout. Disabling or revoking clears
  both hashes immediately.
- Workspace API key management is a company capability — personal workspaces
  receive `403`, and API keys cannot call key-management routes (bearer session
  required).

### Platform API key
```http
x-api-key: indnet_platform_<secret>
```
Issued to platform operators in **Admin → API Keys**. Platform keys use the
platform scope set and can reach `/private/admin/*`, `/verifications`,
`/geo/entities` mutations, `/private/search/synonyms` (shared publishing), and
platform payment-gateway routes (`/private/payment/gateway/providers`, `orders`,
`refunds`, `refund-reviews`). Key management under `/private/admin/api-keys`
always requires an interactive bearer session.

### Public routes
Routes annotated `@Public()` need no credentials (catalogue, plans, public
profiles, signature links, OAuth callbacks, registration OTP steps, carrier and
billing webhooks).

## Error format

```json
{
  "statusCode": 403,
  "message": "This endpoint requires a platform-scoped API key",
  "error": "Forbidden",
  "requestId": "6f1c…"
}
```

Common codes: `400` validation, `401` missing/invalid/expired/revoked credential,
`403` role/scope/session-only/company-profile restriction, `404` not found or not
visible to the tenant, `409` conflict, `410` retired workflow (e.g. legacy
`quote-requests`), `413` upload too large, `429` throttled, `503` maintenance
mode or provider unavailable. Stack traces are never returned.

## Endpoint groups

| Prefix | Purpose | Auth |
| --- | --- | --- |
| `/auth` | signup OTP flow, login, refresh, logout, OAuth, email verification, password reset, sessions, `GET /auth/me` | mixed/public |
| `/public/catalog` | categories, products, product detail, public search | public |
| `/public/organizations` | public company directory and profiles | public |
| `/public/orgs/:id/identity` | public identity name/kind for profile links | public |
| `/public/signatures` | tokenised e-signature view and signing | public |
| `/orgs` | own company profile, addresses, certifications, setup status | bearer/key |
| `/private/iam` | organisation, users, teams, connections, product connections | bearer/key |
| `/private/marketplace` | listings owned by the workspace, images, orders, shipping requests | bearer/key |
| `/private/procurement` | blueprints, BOM, sourcing workflow, quotes (`/quotes`), purchase orders | bearer/key |
| `/inquiries` | product inquiries, sourcing requests, ecosystem | bearer/key |
| `/private/inventory` | warehouses, items, movements, lots, reservations, transfers | bearer/key |
| `/private/inbound` | inbound receiving plans, receipts, events | bearer/key |
| `/private/inventory-control` | stocktaking counts, replenishment plans, balance diagnostics | bearer/key |
| `/private/operations` | operational tasks and schedules | bearer/key |
| `/private/shipments` | carriers, shipments, tracking, customs, containers, rates, incidents | bearer/key |
| `/private/documents` | document vault, versions, checklist, scan, watermark | bearer/key |
| `/private/document-holds` | document legal holds and release evidence | bearer session only |
| `/private/chat` | threads, messages, requests, drafts, reactions, receipts, uploads, pins, reports | bearer/key |
| `/private/notifications` | notification list, read state, preferences, delivery history | bearer/key |
| `/private/settings` | workspace preferences and `webhook-status` | bearer/key |
| `/private/analytics` | dashboard, currency list, spend cube, saved reports, CSV exports | bearer/key |
| `/private/search` | workspace search, autocomplete, saved searches, alerts, synonyms | bearer/key |
| `/private/assistant` | workspace AI assistant (read-only for API keys) | bearer/key |
| `/private/activity` | workspace activity ledger | bearer/key |
| `/private/audit` | audit log, exports, immutability checkpoints | bearer/key |
| `/private/disputes` | workspace order disputes and proposal revisions | bearer/key |
| `/private/feedback` | report a problem (public POST allowed) | mixed |
| `/private/payment` | invoices, recurring schedules, terms, transactions, aging, dunning | bearer/key |
| `/private/payment/gateway/fees` | fee calculation helper | bearer/workspace key |
| `/private/payment/gateway/{providers,orders,refunds,refund-reviews}` | platform gateway config, orders, refunds, reconciliation, review queue | platform key/bearer + role |
| `/subscription`, `/plans` | plan catalogue, own subscription, usage limits, receipts | mixed/public |
| `/private/api-keys` | workspace key management and rotation | bearer session only |
| `/private/admin/api-keys` | platform key management and rotation | bearer session only |
| `/private/admin/*` | platform console, moderation, disputes, capabilities, action center, monitoring | platform key/bearer + role |
| `/geo` | geo hierarchy, listings, saved searches, alerts, entity admin | mixed |
| `/webhooks/*` | carrier, Razorpay, and PayU signed webhooks | public (signature verified) |

## Workspace API-key scopes (52)

```
inbound:read         inbound:write        stock-control:read   stock-control:write
stock-control:approve operations:read     operations:write     products:read
products:write       suppliers:read       suppliers:write      connections:read
connections:write    inquiries:read       inquiries:write      quotes:read
quotes:write         orders:read          orders:write         inventory:read
inventory:write      shipments:read       shipments:write      documents:read
documents:write      analytics:read       analytics:write      payments:read
payments:write       feedback:read        feedback:write       account:read
account:write        profile:read         profile:write        team:read
team:write           settings:read        settings:write       favorites:read
favorites:write      geo:read             geo:write            chat:read
chat:write           notifications:read   notifications:write  assistant:read
audit:read           audit:write          subscription:read    subscription:write
```

## Platform API-key scopes (32)

```
disputes:read        disputes:write       geo:read             geo:write
organizations:read   organizations:write  users:read           users:write
teams:read           teams:write          catalog:read         catalog:write
payments:read        payments:write       feedback:read        feedback:write
audit:read           ecosystem:read       ecosystem:write      configuration:read
configuration:write  billing:read         billing:write        analytics:read
connections:read     connections:write    chat:read            chat:write
notifications:read   notifications:write  verifications:read   verifications:write
```

A key's role template determines its initial scope set, and every request
re-checks the issuing user's current role grants:

| Template | Intended use |
| --- | --- |
| `workspace-read-only` | Read-only access across workspace scopes |
| `workspace-full-access` | Full read/write workspace automation (owner/admin) |
| `catalog-manager` | Product catalog and supplier reads |
| `procurement-agent` | Inquiries, quotes, purchase orders, analytics reads |
| `operations-agent` | Inventory, shipments, documents, procurement records |
| `finance-review` | Read-only orders, payments, analytics |
| `platform-read-only` | Platform analyst read access |
| `platform-full-access` | Full platform read/write (owner/super_admin/platform_admin) |
| `support-triage` | Account, organization, verification, and feedback triage |
| `platform-operations` | Organizations, teams, catalog moderation, connections, feedback |
| `platform-finance-review` | Payments, billing, and analytics reads |
| `platform-audit` | Read-only across all platform scopes |

## Endpoint examples

```bash
# Public catalogue
curl https://api.indnet.in/api/v1/public/catalog/products?limit=20&page=1

# Workspace call with a key
curl -H "x-api-key: $INDNET_WORKSPACE_KEY" \
     https://api.indnet.in/api/v1/private/analytics/dashboard?range=year&currency=INR

# Platform call with a key
curl -H "x-api-key: $INDNET_PLATFORM_KEY" \
     https://api.indnet.in/api/v1/private/admin/overview
```

## Rules and policies

- Public endpoints never return personal organisations or non-public products.
- Workspace endpoints filter by the authenticated organisation; cross-tenant
  reads are restricted to authorized platform roles.
- Product payments are outside the API: sellers provide COD/UPI/payment links.
  Razorpay and PayU gateway endpoints are for platform subscription billing.
- API keys cannot manage credentials (`private/api-keys`, `private/admin/api-keys`)
  or legal holds (`private/document-holds`).
- Only sessions or platform-scoped keys held by `owner`, `super_admin`, or
  `platform_admin` may publish shared (`global`/`industry`) search synonyms.
- Throttling applies per IP/client (default 120 requests/60s); retry `429`
  responses with backoff.
- Uploads are validated by extension, MIME type, and size; feedback screenshots
  are limited to 3 files × 5 MB.

## Discovery

- OpenAPI JSON: `/api/docs-json` (served through the site and API hosts)
- Interactive reference: `/api/docs`
- Entity discovery for AI agents: `/llms.txt`
- Route inventory used by CI and QA: `scripts/backend-routes.json` (751 routes)
