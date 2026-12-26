# Spend analysis

The workspace analytics page groups purchase orders by supplier, category,
month, department or region. Select one or more dimensions and optionally
provide inclusive UTC calendar dates. Without dates the API uses the last
365 days. Currency is always a separate grouping, so amounts in different
currencies are never added together.

Workspace administrators, procurement managers and finance viewers can use
`GET /api/v1/private/analytics/spend-cube` and
`GET /api/v1/private/analytics/spend-cube/export`. Both accept a comma-separated
`dimensions` list and optional paired `start` and `end` dates in YYYY-MM-DD
format. The CSV is generated from live data using the applied filters and
spreadsheet-safe escaping.

## Quote variance

`GET /api/v1/private/analytics/savings` compares eligible purchase orders with
their linked quotes. Draft, cancelled and rejected orders are excluded. A quote
must belong to the workspace or be linked to its request or inquiry, and its
currency must match the order. Missing or incompatible quotes are reported as
unavailable. These figures measure quote-to-order variance, not budget savings.

The response groups totals by currency and reports comparable-order coverage,
gross savings, overruns and the net variance rate. Legacy scalar totals are null
when multiple currencies are present. Optional paired `start` and `end` UTC
dates, `currency`, `page` and `limit` filter the report. The export endpoint
`GET /api/v1/private/analytics/savings/export` accepts the same filters except
pagination and returns up to 10,000 orders. Narrow the period or currency for
larger exports. Workspace administrators, procurement managers and finance
viewers can access the report from Workspace Analytics.
