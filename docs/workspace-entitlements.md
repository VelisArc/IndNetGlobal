# Workspace quota enforcement

Inquiry limits count persisted buyer inquiries in the UTC calendar month.
Product and team-seat checks use the same active subscription and plan-limit
resolution as the billing page. Unexpired pending invitations reserve team
seats. Expired invitations do not hold a slot even before the cleanup job runs.

Writes that consume a product slot, a user seat or a pending invitation serialize
on the workspace row in PostgreSQL before reading current usage and committing
the new row. Retries cannot race past the free-plan limits across API instances.
Already accepted invitations are revalidated and consumed in the same
transaction as the new user. Product allowance checks cover creation and
duplication. Entitlement checks still count live product rows, not the mutable
usage counter.

Run `node test/workspace-quota.integration.cjs` after the backend build. Its
PostgreSQL mode issues competing writes against an isolated schema.
