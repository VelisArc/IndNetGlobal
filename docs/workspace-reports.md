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
