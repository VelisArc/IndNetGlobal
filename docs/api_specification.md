# API Specification

The platform utilizes a hybrid API approach: REST for standard operations and integrations, and GraphQL for complex queries (like BOM graphs).

## General Principles

* **Authentication:** Bearer tokens (JWT) passed in the `Authorization` header.
* **Rate Limiting:** Applied globally and per-endpoint based on API keys/user roles.
* **Pagination:** Cursor-based pagination for feeds/lists, offset-based for simple tables.

## REST API (Core Endpoints)

### Authentication & IAM

* `POST /api/v1/auth/login` - Authenticate and receive JWT.
* `POST /api/v1/auth/2fa/verify` - Verify 2FA token.
* `GET /api/v1/users/me` - Get current user profile and permissions.

### Organization & Public Profiles

* `GET /api/v1/orgs/{id}` - Retrieve organization public profile.
* `PUT /api/v1/orgs/me/profile` - Update own organization profile.

### Public Marketplace (Discovery)

* `GET /api/v1/catalog/products` - Search and filter public products.
* `GET /api/v1/catalog/products/{id}` - Get product details.
* `GET /api/v1/catalog/categories` - List product categories.

### Geo Commerce

* `GET /api/v1/geo/listings` - Search land/area listings.
* `POST /api/v1/geo/listings/{id}/lead` - Submit a contact lead for a listing (No payments).

### Document & Compliance

* `POST /api/v1/documents/upload` - Securely upload a document (returns storage URL).
* `GET /api/v1/documents/{id}/download` - Get a signed URL to download a document (requires auth).

### AI Services (Internal/External)

* `POST /api/v1/ai/extract-pdf` - Submit PDF for quote/spec extraction.
* `POST /api/v1/ai/match-suppliers` - Request AI supplier recommendations based on specs.

## GraphQL API (Complex Data & Workflows)

Endpoint: `POST /graphql`

### Queries

* `getCompanyBOMGraph(productId: ID!)` - Fetches the deeply nested Bill of Materials for a private product blueprint, including primary and fallback suppliers, current quoted costs, and lead times.
* `searchPlatform(query: String!, filters: SearchFiltersInput)` - Unified search across products, suppliers, and geo-listings.

### Mutations

* `updateBOMItemSupplier(bomItemId: ID!, supplierId: ID!, isPrimary: Boolean!)` - Modifies the private sourcing graph.
* `initiateApprovalWorkflow(entityId: ID!, entityType: String!)` - Triggers the internal company approval chain for a PO or Budget.
* `sendRFQ(rfqInput: RFQInput!)` - Broadcasts or targets an RFQ to specific suppliers.
