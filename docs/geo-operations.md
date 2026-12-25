# Geo enquiry operations

The Operations Center signals feed includes new Geo enquiries awaiting review
and scheduled follow-ups that have reached their due time. Signals are scoped
to the listing workspace. A signal opens the Geo enquiry inbox, where managers
can review the enquiry, record activity and update its workflow status.

Managers can create a linked Operations task from a signal. Repeated triage
returns the existing task for that enquiry. Completing a task does not change
the enquiry status. Update the enquiry in its inbox to remove or reschedule the
signal. A previously created task remains in the task history.

The feed displays up to 50 signals per category. Use the Geo inbox for the full
paginated enquiry list and its due follow-up filter. Signal descriptions omit
contact information. Access to the underlying enquiry requires workspace
authorization.

The focused `backend/test/operations.integration.cjs` check covers tenant
isolation, task deduplication, linked navigation and removal after qualification.
