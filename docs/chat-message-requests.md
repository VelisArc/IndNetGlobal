# Chat message delivery

The conversation message endpoint accepts an optional `client_request_id` UUID. Generate a fresh ID for each intended message and reuse it when retrying an unconfirmed submission. The ID is scoped to the conversation and sender.

The server checks active membership before writing or returning a previous message. A retry with the same normalized content, message type and attachments returns the original message. Reusing the ID for different content returns HTTP 409. The database unique index also protects concurrent submissions. Notifications and realtime events are emitted only for a newly saved message.

Older clients may omit the ID, in which case each submission creates a message. The workspace retains retry IDs and pending attachment details in memory for the current page session. Reloading the page discards that local retry state. An attachment may already have been delivered when its response was lost, so check the conversation before dismissing an unconfirmed attachment.

Apply migration `20261227020000-ChatMessageRequests` before deploying the updated backend. Existing messages retain null request IDs.

## Read cursors

The read endpoint accepts an optional `message_id` from the displayed conversation. The server advances the active member's cursor through that message and never moves it backward. Messages arriving afterward remain unread. Timestamp ties are ordered by message ID. Older clients may omit the ID to mark through the latest stored message.

Existing timestamp-only cursors retain their previous meaning. Former participants are excluded from unread counts and read receipts. Apply migration `20261227130000-ChatReadCursor` before deploying this change.
