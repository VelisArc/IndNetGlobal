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
