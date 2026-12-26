# Retention sweeps

The maintenance worker starts one minute after boot and runs hourly. It removes
inactive sessions expired over seven days ago, password resets and email
verifications expired over one day ago, and notification delivery logs and
completed jobs older than 90 days. Pending and processing jobs are retained.
Audit logs and document evidence are outside this sweep.

Each category is processed in batches of 1,000, up to 10,000 rows per run.
Eligibility is checked again during deletion. PostgreSQL instances coordinate
through a schema-specific advisory lock. Failed categories are logged and
reported in the process-local job health snapshot; other categories continue.
Repeated batch-limit warnings indicate a backlog.

Apply `20261227232000-RetentionSweepIndexes` before deployment. The migration
creates indexes using ordinary PostgreSQL index builds, so schedule it with
appropriate write-lock and capacity considerations for large tables.

Run `node test/retention-sweep.integration.cjs` after the backend build.
