# Replenishment plan export

The Stock Control plan tab offers a filtered server-side CSV export alongside
the current-page export. It uses the applied warehouse, search and planning
assumptions shown in the workspace. The authenticated endpoint is
`GET /api/v1/private/inventory-control/plan/export` and accepts the same query
parameters as the plan endpoint. Pagination parameters are ignored.

The export includes warehouse IDs, inventory position, observed demand,
coverage, thresholds, suggested quantities and planning assumptions. It is
limited to 10,000 rows. `X-Export-Count` and `X-Export-Truncated` report the
result size and whether the limit was reached. CSV cells use the shared
spreadsheet formula protection.

Rows are calculated in batches against live inventory. Each row includes its
evaluation timestamp. Concurrent changes can affect the export while it runs;
it is a planning aid and does not reserve stock or place orders.
