# Workspace reports

The analytics page manages procurement, supplier performance, inventory and
financial report definitions. Administrators and procurement managers can save
definitions, generate snapshots and delete reports. Authorized viewers can
preview and download generated snapshots.

Procurement definitions retain the selected dashboard range and currency.
Other report types currently use the workspace's current data. Generating a
definition creates a separate snapshot, preserving the definition for reuse.
CSV exports use the stored snapshot and spreadsheet-safe escaping.

The report list supports `summary=true` to omit snapshot data. Retrieve a
report by ID to inspect its full contents. All report operations are scoped
to the authenticated workspace.

Each newly generated snapshot records its definition ID. The History action
lists snapshots for that definition with pagination. Deleting a definition
preserves its generated snapshots in the report list. Older snapshots have no
definition link and remain available in that list.

Apply migration 20261228200000-ReportSnapshotHistory before deploying the API.
Generation and its audit entry commit together. The history endpoint is
GET /api/v1/private/analytics/reports/:id/history with page and limit parameters.
