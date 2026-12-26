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
shipment restore stock once. Refunds after shipment leave stock unchanged until
physical returns are recorded. Product-level orders do not track
variant stock. Order records retain the selected variant name, SKU and price.

For tracked variant orders, sellers can record physically received, resale-ready
units from **Purchases → Seller → Physical returns**. The receipt, stock balance,
variant history and audit entry commit together. Partial receipts are supported
up to the ordered quantity. A request UUID makes retries safe, including after
an uncertain response. Orders without a matching reservation history or with
already released stock require manual reconciliation. A return receipt does not
issue a refund or restock damaged goods.

The seller-only API is `GET/POST
/api/v1/private/marketplace/orders/:id/variant-returns`. GET accepts `page`.
POST requires `request_id` (UUID), positive integer `quantity` and `reason`.
Deploy `MarketplaceVariantReturns20261229100000` before enabling the API.
Receipts and stock events are append-only on PostgreSQL.

Deploy the `MarketplaceOrderVariants20261227233000` migration before serving
traffic on an existing database. Its rollback refuses to discard variant order
history.

## Retrying checkout

Checkout accepts an optional UUID `client_request_id`. A repeated request from
the same workspace and user with the same normalized order details returns the
original order, including its current status. Reusing the key with different
details returns 409. The browser retains the key in session storage until it
receives a successful response. After an ambiguous response, retry the same
details or review purchases before starting a separate order.

The unique workspace/request index also protects concurrent submissions.
Legacy clients that omit the key can still create orders, but cannot safely
retry an uncertain submission. Deploy the
`MarketplaceOrderRequests20261227234000` migration before enabling this API.

## Freight acceptance

Accepting a courier quote locks the order and request, updates the freight
amount and order total, and records the acceptance and audit entry in one
transaction. Repeating the same acceptance returns the existing result.
Another quote cannot replace an accepted quote. The quote currency must match
the order currency when supplied. Notifications are delivered after commit.
