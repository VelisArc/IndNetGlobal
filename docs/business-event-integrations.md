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
Invoice events include balance changes from recorded payments, refunds and
credit or debit notes, as well as tax lines and status changes. Marketplace
order events include payment confirmations and recorded refunds.

## Consumer protocol

Send the workspace key in the `x-api-key` header over HTTPS.

1. POST `/api/v1/private/integrations/events/claim` with
   `{"limit":50}`. The limit is 1–100. The response contains `events`,
   `lease_token` and `lease_until`. An empty queue returns a null token.
2. Process each event idempotently using `event_id`. Each event also has a
   delivery `id`, topic, action, resource identifiers, timestamp and attempt.
3. POST `/api/v1/private/integrations/events/settle` with the lease token,
   an array of delivery IDs and `"outcome":"acknowledge"`. Use
   `"outcome":"retry"` to release the lease with exponential backoff, starting
   at five seconds and capped at one hour. Acknowledgment
   retries with the same token are idempotent. Expired leases must be claimed
   again. Leases last 60 seconds and delivery is at least once. After ten
   attempts, a retry or expired lease moves the delivery to the failed queue.

Pausing stops capture of new events for that subscription. Existing pending
deliveries remain available after resume. Revoking, disabling, expiring or
removing a required scope from a key prevents further claims. The settings
view reports pending and failed counts and oldest pending timestamps. An
administrator can requeue up to 1,000 failed deliveries per action after
correcting the consumer. Requeue resets attempts and can deliver an event
again. Acknowledged
deliveries are removed after 90 days by the retention sweep. Unacknowledged
deliveries are retained until acknowledged.

The subscription configuration endpoint accepts `page`, `key_page` and
`limit` parameters. Subscription and eligible key pages advance independently.
The settings view provides controls for both lists.

Workspace administrators can inspect delivery history in the settings view or
with GET `/api/v1/private/integrations/subscriptions/:id/deliveries`.
The optional `state` filter accepts pending, leased, retrying, failed, or
acknowledged. Use `page` and `limit` for pagination, with a maximum limit of
100. History excludes lease tokens and audit metadata.
Select failed deliveries in history to requeue only those entries. The
requeue endpoint also accepts an optional `{"delivery_ids":["<uuid>"]}`
body containing up to 1,000 unique failed delivery IDs. The operation rejects
the entire selection if any ID is no longer failed in that subscription.

Apply `IntegrationDeliveries20270101090000` before starting the release.
Apply `IntegrationDeliveryRecovery20270102100000` for retry and recovery state.
Apply `IntegrationDeliveryHistory20270103100000` for the history lookup index.
Apply `IntegrationConfigurationListing20270105100000` for configuration listing indexes.
Rollback refuses to remove populated subscription or delivery history.
