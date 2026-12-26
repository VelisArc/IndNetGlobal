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

Signals are advisory. Creating or completing a task does not change stock,
reservations or lot disposition. Use the existing inventory workflows to review
the physical stock and record any permitted movement. The lot issues dialog is
available to inventory managers.
