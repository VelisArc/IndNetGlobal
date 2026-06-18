# Database Schema

## Implemented Core Entities
- organizations, users, teams
- categories, products, product_variants, specifications
- supplier_profiles, verification_cases
- blueprints, bom_items, supplier_product_matches
- quote_requests, quotes, quote_line_items
- approvals
- purchase_orders, order_items

## Isolation
- Private procurement entities are scoped by `organization_id`.
