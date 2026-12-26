# Business event integrations

Workspace administrators can configure ERP and warehouse consumers under
Workspace API Keys. Create a key using the Business event consumer template,
remove unused domain read scopes, then subscribe the key to the required topics.
Each topic requires its corresponding read scope in addition to
`integrations:write`. Only workspace administrator sessions can manage
subscriptions. Platform keys and browser sessions cannot claim events.

The supported topics and audit actions are defined in
`backend/src/integrations/integration-events.policy.ts`. Events are captured
from matching TypeORM audit inserts after subscription activation. They contain
the audit event ID, action, resource type and ID, and timestamp. Audit metadata,
personal information and credentials are excluded. Fetch the resource through
its authorized domain API when additional details are needed. Events do not
backfill history or cover writes without a matching audit insert.

## Consumer protocol

Send the workspace key in the `x-api-key` header over HTTPS.

1. POST `/api/v1/private/integrations/events/claim` with
   `{"limit":50}`. The limit is 1–100. The response contains `events`,
   `lease_token` and `lease_until`. An empty queue returns a null token.
2. Process each event idempotently using `event_id`. Each event also has a
   delivery `id`, topic, action, resource identifiers, timestamp and attempt.
3. POST `/api/v1/private/integrations/events/settle` with the lease token,
   an array of delivery IDs and `"outcome":"acknowledge"`. Use
   `"outcome":"retry"` to release the lease immediately. Acknowledgment
   retries with the same token are idempotent. Expired leases must be claimed
   again. Leases last 60 seconds and delivery is at least once.

Pausing stops capture of new events for that subscription. Existing pending
deliveries remain available after resume. Revoking, disabling, expiring or
removing a required scope from a key prevents further claims. The settings
view reports pending counts and oldest pending timestamps. Acknowledged
deliveries are removed after 90 days by the retention sweep. Unacknowledged
deliveries are retained until acknowledged.

Apply `IntegrationDeliveries20270101090000` before starting the release.
Rollback refuses to remove populated subscription or delivery history.
