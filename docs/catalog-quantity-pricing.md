# Catalog quantity pricing

Workspace catalog managers can edit quantity tiers from the Products list.
Ranges are inclusive. A maximum of zero is unbounded. Active matching tiers
set the unit price; quantities outside a range use the product's base price.
The marketplace checkout and public product view use the same range rules.

The admin API provides GET and PUT
`/api/v1/public/catalog/admin/products/:id/price-tiers`. PUT accepts the
complete `tiers` array and the `revision` returned by GET. Overlapping ranges
are rejected. A stale revision returns 409, so reload before retrying.
Replacement and audit logging commit together under a product lock.
Existing orders retain their recorded unit price.

Run `node test/catalog-pricing.integration.cjs` after the backend build.
