# Catalog variants

Workspace catalog managers can open **Manage variants** on a product to configure
SKUs, unit prices, available stock and availability. Existing SKUs are immutable.
Deactivate retired variants to preserve order history. SKUs are globally unique
in the existing variant catalog.

The management API is `GET /api/v1/public/catalog/admin/products/:id/variants`
and `PUT` at the same path with `variants` and the returned `revision`.
Despite the catalog route prefix, these operations require an authenticated
workspace manager and enforce product ownership. Include every existing variant
with its ID and unchanged SKU. A stale revision returns 409, including when a
purchase has changed available stock. Reload before editing again.

The public product detail exposes active variants and indicates whether the
listing has variants. Checkout requires an active `variant_id` when any variants
exist. Variant prices are fixed per SKU and take precedence over product quantity
tiers. Listings without variants continue to use product quantity tiers.

Order creation locks the product and deducts available variant stock in the
same transaction as the order and audit record. Cancellation and refunds before
shipment restore stock once. Refunds after shipment require the seller to update
stock after physical returns are received. Product-level orders do not track
variant stock. Order records retain the selected variant name, SKU and price.

Deploy the `MarketplaceOrderVariants20261227233000` migration before serving
traffic on an existing database. Its rollback refuses to discard variant order
history.
