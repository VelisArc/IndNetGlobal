# API Specification

Base URL: `https://api.indnet.in/api/v1`
Alternate API host: `https://api.indnetglobal.com/api/v1`

Both hosts expose the same API and allow both frontend origins.

## Versioning and format

- The version is in the path (`/api/v1`). Breaking changes ship as `/api/v2`.
- Requests and responses are JSON (`application/json`), except uploads
  (`multipart/form-data`), XML sitemaps and e-signature downloads.
- Identifiers are UUID v4 strings. Timestamps are ISO 8601 UTC.
- List endpoints accept `page` (1-based) and `limit`. The server caps `limit`
  (`page` max 100000, catalogue `limit` max 60–100 depending on the endpoint).
- Sorting uses `sort_by` and `sort_order` (`ASC`/`DESC`).
- Every response includes `X-Request-Id`; report it with any support issue.

## Authentication

Three modes exist; the route decides which are accepted.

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
Created by a workspace owner or admin in **Workspace → API Keys**. Only a hash
is stored; the full key is shown once. Keys carry a role-derived scope set and
can be rotated, disabled, enabled or revoked. They can only reach workspace
routes and only the scopes granted to them.

`POST /private/api-keys` accepts either an explicit `scopes` array or a
`template_id`. When `scopes` is omitted, the template's permissions are applied
and still filtered by the caller's role; an unknown template returns `400` and
a template outside the caller's role returns `403`. This makes provisioning
fully scriptable: list `/private/api-keys/templates`, create with a
`template_id`, use the one-time `api_key`, then rotate or revoke by id. API key
management is a company capability — personal workspaces receive `403`.

### Platform API key
```http
x-api-key: indnet_platform_<secret>
```
Issued to platform operators in **Admin → API Keys**. Platform keys use the
platform scope set and can reach `/private/admin/*`; they are never valid for
workspace-only configuration that requires a human actor.

### Public routes
Routes annotated `@Public()` need no credentials (catalogue, plans, public
profiles, signature links, OAuth callbacks, registration OTP steps).

## Error format

```json
{
  "statusCode": 403,
  "message": "Insufficient scope for this endpoint",
  "error": "Forbidden",
  "requestId": "6f1c…"
}
```

Common codes: `400` validation, `401` missing/expired token or key, `403`
role/scope/org mismatch, `404` not found or not visible to the tenant, `409`
conflict (duplicate email, duplicate connection), `413` upload too large, `429`
throttled, `503` maintenance mode or provider unavailable. Stack traces are
never returned.

## Endpoint groups

| Prefix | Purpose | Auth |
| --- | --- | --- |
| `/auth` | signup OTP flow, login, refresh, logout, OAuth, email verification, password reset, sessions | mixed/public |
| `/public/catalog` | categories, products, product detail, public search | public |
| `/public/organizations` | public company directory and profiles | public |
| `/public/orgs/:id/identity` | public identity name/kind for profile links | public |
| `/public/signatures` | tokenised e-signature view and signing | public |
| `/orgs` | own company profile, addresses, certifications, setup status | bearer/key |
| `/private/iam` | organisation, users, teams, connections, product connections | bearer/key |
| `/private/marketplace` | listings owned by the workspace, images, orders | bearer/key |
| `/private/procurement` | blueprints, BOM, sourcing workflow, quotes (`/quotes`) | bearer/key |
| `/inquiries` | product inquiries, sourcing requests, ecosystem | bearer/key |
| `/private/inventory` | warehouses, items, movements, lots, reservations, transfers | bearer/key |
| `/private/shipments` | carriers, shipments, tracking, customs, containers, rates | bearer/key |
| `/private/documents` | document vault, versions, checklist, scan, watermark | bearer/key |
| `/private/chat` | threads, messages, reactions, receipts, uploads, pins, reports | bearer/key |
| `/private/notifications` | notification list, read state, preferences | bearer/key |
| `/private/notifications/deliveries` | own paginated delivery history with recipient/provider details omitted | bearer/key |
| `/private/analytics` | dashboards, saved reports, exports | bearer/key |
| `/private/assistant` | workspace AI assistant | bearer/key |
| `/private/activity` | activity ledger | bearer/key |
| `/private/audit` | audit log | bearer/key |
| `/private/feedback` | report a problem (public POST allowed) | mixed |
| `/private/payment` | invoices and seller payment records | bearer/key |
| `/private/payment/gateway` | subscription checkout and webhooks | mixed |
| `/subscription`, `/plans` | plan catalogue, own subscription, usage limits | mixed/public |
| `/private/api-keys` | workspace key management | bearer only |
| `/private/admin/*` | platform console, moderation, key management, monitoring | platform key/bearer + role |
| `/geo` | geo hierarchy and map data | mixed |
| `/search` | public search and suggestions | public |

## Workspace API-key scopes

```
products:read      products:write      suppliers:read     suppliers:write
connections:read   connections:write   inquiries:read     inquiries:write
quotes:read        quotes:write        orders:read        orders:write
inventory:read     inventory:write     shipments:read     shipments:write
documents:read     documents:write     analytics:read     analytics:write
payments:read      payments:write      feedback:write     account:read
account:write      profile:read        profile:write      team:read
team:write         settings:read       settings:write     favorites:read
favorites:write    geo:read            geo:write          chat:read
chat:write         notifications:read  notifications:write assistant:read
audit:read         subscription:read   subscription:write
```

Platform scopes: `organizations:*`, `users:*`, `teams:*`, `catalog:*`,
`payments:*`, `feedback:*`, `audit:read`, `ecosystem:*`, `configuration:*`,
`billing:*`, `analytics:read`, `connections:*`, `chat:*`, `notifications:*`.

A key's role template determines its scope set:

| Template | Intended use |
| --- | --- |
| `workspace_owner` / `org_admin` | full workspace automation |
| `procurement_manager` | catalogue, suppliers, inquiries, quotes, orders, inventory, shipments, documents, analytics, chat |
| `approver` | read workflows plus approval decisions |
| `finance_viewer` | read-only quotes, POs, payments, subscription |
| platform templates | read-only, support, operations, admin |

## Endpoint examples

```bash
# Public catalogue
curl https://api.indnet.in/api/v1/public/catalog/products?limit=20&page=1

# Workspace call with a key
curl -H "x-api-key: $INDNET_WORKSPACE_KEY" \
     https://api.indnet.in/api/v1/private/iam/product-connections

# Session call
curl -H "Authorization: Bearer $ACCESS_TOKEN" \
     "https://api.indnet.in/api/v1/inquiries/ecosystem"
```

## Rules and policies

- Public endpoints never return personal organisations or non-public products.
- Workspace endpoints always filter by the authenticated organisation; there is
  no cross-tenant read path except platform roles.
- Product payments are outside the API: sellers provide COD/UPI/payment links.
  Razorpay endpoints exist only for subscription billing.
- API keys cannot be used for endpoints that require a human actor (key
  management, role changes that need step-up, destructive platform actions).
- Throttling applies per IP/user; repeated `429` responses should be retried
  with backoff.
- Uploads are validated by extension, MIME type and size; feedback screenshots
  are limited to 3 files × 5 MB.

## Discovery

- OpenAPI JSON: `/api/docs-json` (served through the site, also at the API host)
- Interactive reference: `/api/docs`
- Entity discovery for AI agents: `/llms.txt`
- Route inventory used by QA: `backend/scripts/backend-routes.json`
