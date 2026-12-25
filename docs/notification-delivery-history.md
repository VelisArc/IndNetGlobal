# Notification delivery history

`GET /api/v1/private/notifications/deliveries?page=1&limit=20` returns a
newest-first, paginated history of channel attempts attributed to the signed-in
user. The query is always scoped to the authenticated user. The response omits
recipient addresses, push tokens, provider message IDs, raw provider errors and
metadata. It shows only the channel, result, notification type, subject and a
safe summary.

Multi-channel dispatch records user attribution for email, SMS, push and in-app
attempts. Provider acceptance indicates the provider accepted the request. It
does not confirm that a person opened or read the message. Failures and skips
are visible without exposing provider diagnostics. Current delivery logs are
not a retry queue. Users can check their preferences and contact their
workspace administrator when a channel remains unavailable.

The API bounds page size to 100. Run
`node test/notification-delivery-history.integration.cjs` after building the
backend to verify tenant filtering and the privacy-limited response shape.
