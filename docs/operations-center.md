# Operations Center

The company workspace route `/workspace/operations` connects team follow-ups to
purchase orders, shipments and warehouse inventory. The workspace overview links
directly to assigned, overdue and critical task views.

## Workflow

- Create tasks with an assignee, priority, deadline, checklist and optional prerequisite.
- Complete prerequisites and every checklist item before marking a task done.
- Reopen done/cancelled tasks to preserve their history while continuing work.
- Record progress as comments; field changes and comments persist in the task timeline.
- Convert a live low-stock, delayed-shipment or overdue-PO exception into a task.
  A unique workspace/source key prevents duplicate follow-ups. If an exception
  persists after completion, reopen its existing follow-up.
- View supplier performance from actual purchase orders, grouped by supplier and
  currency. On-time percentages include only orders with actual and expected dates.
  No currency conversion or predictive risk score is implied.
  New receiving operations persist the actual delivery date on the PO; older
  orders without recorded dates remain excluded from delivery percentages.
- Export the current task page or displayed supplier scorecards to CSV.

## API

All endpoints are under `/api/v1/private/operations` and require a company workspace.

| Method | Route | Purpose |
| --- | --- | --- |
| GET | `/tasks` | Paginated search; status, priority, mine, assignee_id, overdue filters |
| POST | `/tasks` | Create a task |
| GET / PATCH | `/tasks/:id` | Read/edit; PATCH requires the last-read integer `version` |
| GET | `/tasks/:id/events` | Timeline, newest first; 30 events per page |
| POST | `/tasks/:id/comments` | Add a comment |
| GET | `/summary` | Workspace counts and personal assignment count |
| GET | `/members` | Active members available for assignment |
| GET | `/signals` | Live exceptions; accurate totals, up to 50 rows per category |
| POST | `/signals/task` | Idempotent triage using `resource_type` and `resource_id` |
| GET | `/supplier-scorecards?since=YYYY-MM-DD` | Supplier/currency performance since date |

Workspace keys need explicit `operations:read` or `operations:write` scopes. Existing
keys retain their original scopes. Owners/admins/procurement managers manage all
tasks and access exceptions/scorecards. Approvers and designers edit tasks they
created or are assigned to. Viewers and finance viewers can read only. Writable
members can participate in task discussions. Linked business records are checked
against the caller's workspace; personal accounts cannot use these endpoints.

## Persistence and automation

`OperationsCenter20261113150000` adds two tables and their indexes. Changes to tasks
and history are atomic. Workspace row locks serialize dependency changes; version
checks prevent lost updates. The unique workspace/source index protects triage.

An in-app notification is sent on assignment. A background runner persists overdue
reminders and their deduplication markers together, selecting at most 100 tasks per
minute. PostgreSQL workers use `FOR UPDATE SKIP LOCKED`; reminders appear through
the existing notification polling path. Reassignment, deadline edits and reopening
reset reminder eligibility. Set `OPERATIONS_REMINDERS_ENABLED=false` to disable
the runner. Unassigned tasks and inactive assignees receive no reminders.

Validation: `cd backend && npm run test:operations` builds and exercises a disposable
in-memory database. This check never accesses production data.

## Overdue notification delivery

Assigned open work receives an overdue reminder after its deadline. The reminder and its deduplication marker are saved together. In-app delivery respects the member’s notification settings. Email requires a verified address, the global email setting and explicit opt-in for the relevant overdue notification type. Delivery uses the notification queue and is rechecked against current preferences before sending. Overdue reminders do not trigger workspace webhooks.
