# Scheduled workspace reports

Workspace administrators and procurement managers can schedule saved report
definitions from Workspace Analytics. Each schedule generates a separate
immutable snapshot and a notification for its current owner. Snapshots
appear in the definition's history and use the existing CSV export.

The API lives under `/api/v1/private/analytics/report-schedules`.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `?definition_id=UUID` | List active or paused schedules for a definition with optional page and limit |
| POST | `/` | Create with `definition_id`, `request_id`, `frequency`, `next_due_at`, and `enabled` |
| PATCH | `/:id` | Update with frequency, next date, enabled state and current `version` |
| POST | `/:id/archive` | Archive with current `version`; preserve existing snapshots |
| GET | `/:id/history` | Paginated occurrence and snapshot history |

Use a UUID request ID and reuse it with the same payload after an uncertain
create response. Conflicting reuse returns 409. Updates transfer ownership to the
editing manager. An enabled schedule requires a future next run. The UI accepts
local time and sends an ISO timestamp. Daily, weekly and monthly recurrence
uses UTC; monthly dates clamp to the last day of shorter months while retaining
the original day. After downtime, only the latest due occurrence is generated
and the number of skipped occurrences is recorded.

The worker checks every minute. It rechecks the owner's active status and role,
and the definition's workspace and parameters, before committing a snapshot,
run record, audit entry, notification and next due date together. PostgreSQL
locks serialize concurrent workers. An unauthorized owner or missing definition
pauses the schedule. Generation failures retry with exponential delay up to one
hour. A manager can edit and resume a paused schedule. Set
`REPORT_SCHEDULES_ENABLED=false` to disable the worker on an instance.
Platform job health includes report schedules. Scheduled report notifications follow
the owner’s in-app settings. Email requires both the global email setting and
explicit opt-in for Scheduled Reports. Emails contain a generic notice and no
report name or data. Private report events are excluded from workspace webhooks.

Apply `ReportSchedules20261230120000` before deploying. The migration creates
the schedule and run tables and their indexes. SQLite development uses schema
synchronization; PostgreSQL deployment requires migrations. The focused check is
`node test/report-schedules.integration.cjs` from the backend after building.
The optional PostgreSQL mode uses the isolated integration database helper.

Archive all schedules for a definition before deleting the definition. Scheduled
snapshots are retained with their run history and cannot be deleted through the
report API. Deleting an unscheduled snapshot remains available. Report deletion
and its audit entry commit together.

Apply migration ReportLifecycleLookupIndexes20261231110000 for indexed
schedule and snapshot deletion checks on PostgreSQL.
