# Database Schema

The core database is PostgreSQL, acting as the single source of truth. The schema is designed to enforce strict organization-level data isolation, separating public marketplace data from private workflow data.

## Core Entities & Relationships

### Identity & Access Management (IAM)

* **User:** `id`, `email`, `password_hash`, `2fa_secret`, `created_at`
* **Organization:** `id`, `name`, `type` (Buyer, Supplier, Manufacturer, etc.), `tax_id`
* **Team:** `id`, `org_id`, `name`
* **Role & Permission:** RBAC structures.
* *Relationships:* Users belong to Organizations through Teams/Roles.

### Public Profiles (Marketplace)

* **SupplierProfile / BuyerProfile / ManufacturerProfile:** `id`, `org_id`, `description`, `verified_status`, `rating`
* **VerificationCase:** `id`, `org_id`, `status`, `evidence_docs`

### Product Catalog (Public & Shared)

* **Category:** `id`, `parent_id`, `name`, `hierarchy`
* **Product:** `id`, `org_id` (Owner), `category_id`, `name`, `base_price`, `moq`, `lead_time_days`
* **ProductVariant:** `id`, `product_id`, `sku`, `price_override`
* **Specification / Attribute:** EAV (Entity-Attribute-Value) or JSONB structures linked to Products.

### Private Workflow & Procurement (Confidential Graph)

* **BOMItem (Bill of Materials):** `id`, `org_id`, `parent_product_id` (Internal Blueprint), `name`, `quantity`, `target_cost`
* **SupplierProductMatch (The Sourcing Graph):** `id`, `bom_item_id`, `supplier_org_id`, `supplier_product_id`, `is_primary`, `is_fallback`

### Transaction & Negotiation

* **QuoteRequest (RFQ):** `id`, `buyer_org_id`, `status`, `details`
* **Quote:** `id`, `rfq_id`, `supplier_org_id`, `total_amount`, `valid_until`
* **QuoteLineItem:** `id`, `quote_id`, `product_id`, `quantity`, `unit_price`
* **PurchaseOrder:** `id`, `buyer_org_id`, `supplier_org_id`, `quote_id`, `status`
* **OrderItem / Shipment / InventoryItem:** Post-order logistics tracking.

### Communication & Collaboration

* **Conversation:** `id`, `context_type` (RFQ, PO, General), `context_id`
* **Message:** `id`, `conversation_id`, `sender_user_id`, `content`, `timestamp`
* **Task / Approval:** `id`, `org_id`, `assignee_user_id`, `status`, `related_entity_id`

### Geo Commerce (Land/Area Listings)

* **GeoListing / LandParcel:** `id`, `owner_id`, `country`, `state`, `district`, `city`, `pin_code`, `status`
* **MapBoundary:** `id`, `parcel_id`, `polygon_data` (PostGIS geometry)
* **Lead:** `id`, `listing_id`, `interested_party_id`, `status`

### Trust, Compliance & System

* **Document / Certificate:** `id`, `owner_org_id`, `type` (GST, NDA, Invoice), `storage_url`, `access_control_list`
* **AuditLog:** `id`, `actor_id`, `action`, `entity_type`, `entity_id`, `timestamp`, `ip_address`
* **Dispute / RiskSignal:** Risk and moderation tracking.
