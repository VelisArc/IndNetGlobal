# Recurring operations schedules

Workspace operations managers can create, edit, pause and resume recurring tasks from Operations Center. Each schedule has a title, description, priority, optional active assignee, checklist and daily, weekly or monthly frequency. The next occurrence is entered in local time and stored as UTC. Recurrence continues in UTC through daylight-saving changes. Monthly schedules retain their original day and clamp to the last day of shorter months.

The worker runs every minute by default. Set `OPERATIONS_SCHEDULES_ENABLED=false` to disable it on an instance. Platform job health reports its status. PostgreSQL serializes generation with other workspace task changes. Task creation, assignment notification, schedule advancement and history are committed together. The occurrence source key prevents duplicate tasks. Creation requests require a client UUID that can be reused after a lost response. Updates require the current version.

After downtime the worker creates the latest due occurrence and records how many older occurrences were skipped. An inactive schedule owner or assignee pauses generation. A manager can edit and resume the schedule after correcting the assignment. The manager saving an edit becomes the schedule owner. Unexpected failures are recorded with exponential retry delays up to one hour. Schedule history remains available after pausing.

Apply migration `20261227150000-OperationsSchedules` before deploying the backend. The endpoints are under `/api/v1/private/operations/schedules`. Lists and history are paginated. A schedule update sends the complete template, enabled state and version.
