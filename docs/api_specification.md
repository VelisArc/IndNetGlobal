# API Specification (Current Build)

## Authentication

Base path: `/api/v1/auth`

- `POST /register`
- `POST /login`

## Private Procurement (Org Isolated)

Base path: `/api/v1/private/procurement`

All endpoints require:
- `Authorization: Bearer <access_token>`
- Optional `x-org-id` (if passed, must match JWT org)

### Blueprints
- `POST /blueprints`
- `GET /blueprints`
- `GET /blueprints/:id`

### BOM
- `POST /blueprints/:id/bom-items`
- `POST /bom-items/:id/supplier-matches`

### RFQ
- `POST /quote-requests`
- `GET /quote-requests`

### Quotes
- `POST /quotes`
- `GET /quote-requests/:id/quotes`
- `GET /quotes/:id`

### Approvals
- `POST /approvals`
- `POST /approvals/:id/decision`
- `GET /approvals`

### Purchase Orders
- `POST /purchase-orders/from-quote`
- `GET /purchase-orders`
- `GET /purchase-orders/:id`

### Audit
- `GET /api/v1/private/audit/logs`

## Public Discovery

### Catalog
Base path: `/api/v1/catalog`
- `GET /products`
- `GET /products/:id`
- `GET /categories`

### Organization Public Profile
Base path: `/api/v1/orgs`
- `GET /:id`
- `PUT /me/profile`

## Notes
- Private workflows are scoped by organization ID and are intentionally isolated from public marketplace discovery.
- `purchase-orders/from-quote` requires an approved approval record with resource type `quote` and matching `resource_id`.
- Role-based controls are enforced per endpoint using `org_admin`, `procurement_manager`, `approver`, and `finance_viewer`.
