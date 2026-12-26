# Lot expiry operations

Operations Center includes active inventory lots with a positive balance and an
expiry date within 14 UTC calendar days, including already expired lots. The
oldest expiry dates appear first, up to 50 per workspace. Totals cover all
matching lots. Expired lots receive critical priority and upcoming lots high
priority. Dates without a recorded expiry are excluded.

An operations manager can triage a signal into a linked task. The link opens
the item's lot issues view for investigation. The task source includes the lot,
expiry date and stage, so an upcoming task and a later expired escalation can
be tracked independently. Repeated triage of the same stage reuses the task.
Workspace ownership is checked when viewing or triaging a lot.

Signals are advisory. Creating or completing a task does not change stock or
reservations. The linked lot issues dialog opens the relevant item and selects
the lot for trace review. Inventory managers can record physical disposal of
unreserved stock, including expired lots, with a category, reference, reason,
request UUID and explicit confirmation. Expiry disposal requires an expired lot.
Stock, movement, audit and disposition evidence commit together. Disposal is
irreversible through the issue reversal endpoint. Partial disposal leaves the
remaining lot visible to expiry monitoring.

Apply `LotDisposals20261227235000` before deploying. `POST
/private/inventory/items/:itemId/lot-disposals` accepts `lot_id`, `quantity`,
`reference`, `reason`, `client_request_id`, `disposal_category` and
`physical_disposal_confirmed: true`. Categories are `expired`, `damaged`,
`contaminated`, `recalled` and `other`. Reservations cannot be fulfilled by a
disposal. Reuse the same UUID for an identical retry. Lot trace and issue history
include the disposition. Movement records retain the existing lot-issue
reference type and link to the categorized evidence.
