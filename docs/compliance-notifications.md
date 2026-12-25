# Compliance reviews and notification devices

The Documents workspace includes compliance checklists. Create a checklist with
one item per line and an optional due date. Review each item as passed, failed
or pending. A failed item produces a failed review. A review passes when every
required item passes. Other reviews remain partial. Completed checklists must
be reopened with a reason before another review can be recorded. Previous
reviews remain available in the history.

Operations shows incomplete checklists due within 14 days, including overdue
ones. Triage creates an idempotent linked task. Checklist and review access
is scoped to the current workspace. The review and checklist status update
commit together with the audit entry.

## API

Paths are relative to `/api/v1/private/documents/compliance/checklists`.

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/` | Create with `name`, `items`, optional `assigned_to` and `due_date` |
| GET | `/` | List workspace checklists |
| POST | `/:id/review` | Submit `review_data` containing `item_id`, `outcome` and optional item notes |
| GET | `/:id/reviews` | Read review history |
| POST | `/:id/reopen` | Reopen a completed checklist with a `reason` |

The review endpoint also accepts overall `notes` and `next_review_date`.
The server derives the result from item outcomes. An optional submitted
result must agree with that calculation. Legacy items without IDs use
`legacy-<zero-based index>`.

Notification preferences expose device identifiers and display metadata
without returning push tokens. Register through
`POST /api/v1/private/notifications/push/register` and remove through
`DELETE /api/v1/private/notifications/push/devices/:id`. Preference updates
cannot replace registered devices. PostgreSQL serializes preference changes
on the user row to preserve concurrent updates.

Run `node test/compliance-notifications.integration.cjs` from `backend`
after building. The check uses an isolated SQLite database by default and
supports the repository's explicitly configured disposable PostgreSQL mode.
