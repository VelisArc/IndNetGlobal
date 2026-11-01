# Database Schema

PostgreSQL. TypeORM entities live beside their modules; schema changes ship only
through migrations in `backend/src/migrations`. Production runs with
`DB_MIGRATIONS_RUN=true` and `DB_SYNCHRONIZE=false`.

## Identity and tenancy

| Table | Notes |
| --- | --- |
| `organizations` | tenant root; `type` is `Buyer`…`WarehouseOperator` or `personal`; status and verification status |
| `users` | login identity, role, `organization_id`, profile fields |
| `teams`, `team_members` | workspace groups and membership |
| `sessions` | refresh-token sessions, revocation and expiry |
| `api_keys` | hashed keys, role template, scopes, rotation/revocation metadata |
| `invitations`, `password_reset`, `email_verification`, `registration_otps` | auth lifecycle records |
| `security` | security events and lockouts |

## Company identity and verification

`company_profiles`, `company_addresses`, `company_contacts`,
`company_certifications`, `company_bank_details`, `company_documents`,
`company_logo_assets`, `capabilities`. Completeness is required before a company
workspace is activated; verification decisions are recorded with the acting
platform user.

## Catalogue

`categories`, `brands`, `products`, `product_images`, `product_variants`,
`product_groups`, `price_tiers`, `specifications`, `attributes`,
`attribute_values`, `supplier_product_links`, `oem_requests`.
Public visibility requires `is_active`, `status = active` and
`visibility = public`.

## Ecosystem and sourcing

`organization_connections` (company invites and acceptance),
`product_connections` (listing-level buyer→supplier),
`inquiries` (product inquiries and B2B sourcing requests; metadata carries
request type, product snapshot, quantity and open-pool state),
`marketplace_orders`, `marketplace_shipping_requests`.

## Procurement

`blueprints`, `blueprint_items`, `bom_items`, `quote_requests`, `quotes`,
`quote_line_items`, `approvals`, `approval_policies`, `approval_steps`,
`purchase_orders`, `order_items`, `budgets`, `cost_centers`, `deliveries`,
`supplier_product_matches`, `supplier_blacklists`, `shipments`,
`shipment_items`.

## Inventory and logistics

Warehouses, inventory items, movements, lots, reservations and transfers
(workspace inventory module); carriers, shipment tracking, container shipments,
customs entries and rate quotes (shipments module).

## Collaboration and governance

`documents`, `document_versions`, `chat_threads`, `chat_messages`,
`notifications`, `notification_delivery_log`, `audit_logs`,
`audit_integrity_checkpoints`, `activity_events`, `platform_broadcasts`,
`platform_feature_flags`, `feedback_reports`, `subscription_plans`,
`organization_subscriptions`.

## Rules

- Every tenant-owned table carries `organization_id` with an index.
- List endpoints rely on composite indexes for `(organization_id, status,
  created_at)` and their primary filter columns.
- Foreign keys use UUIDs; deletes are soft (`is_active`, `status`) for records
  referenced by audit history.
- Activity and audit rows are append-only; never update or delete them to fix a
  display issue.
- Adding a table requires: entity, migration (idempotent, Postgres guard),
  module registration (`autoLoadEntities` covers it), indexes and a QA suite
  touchpoint.
