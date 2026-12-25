# Workspace storage allowance

The subscription usage page and upload enforcement use the same calculation.
Active documents count their current file and retained revisions, with repeated
URLs counted once per document. Active listing images also count while their
product is active. Archived documents and products are excluded from the plan
calculation even if their bytes remain in storage.

Document uploads, revision changes and listing image uploads acquire the workspace
quota lock before checking and writing. PostgreSQL serializes competing writes
across API instances. Restoring an existing revision reuses its file and does not
charge its size again. SQLite checks are sequential because its driver does not
support the PostgreSQL row lock.

Document sizes use the stored two-decimal MB value. New multipart uploads round
up to the next 0.01 MB. Revision references supplied through the API still depend
on the recorded size; historical or externally supplied sizes are not independently
verified. This is a plan allowance calculation, not a measurement of total disk
usage. Operators should separately monitor and back up retained files.
