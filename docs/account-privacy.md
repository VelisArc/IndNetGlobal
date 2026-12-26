# Account privacy

## Exported records

The download includes paginated records for owned API key metadata, chat drafts,
authored chat messages, chat upload metadata, notifications and saved searches.
Chat content is limited to conversations with active membership. Saved searches
are limited to the current workspace. Key secrets, token hashes, file bytes and
internal notification action data are excluded.

The initial response from `GET /api/v1/auth/gdpr/export` contains the first
100 records per section. Continue a section with
`GET /api/v1/auth/gdpr/export/records/:section?cursor=...` until
`next_cursor` is null. The settings download follows these cursors. Sections
reflect live data while the export runs, so concurrent changes may affect them.

## Account deletion

Workspace settings provides an account and security data download and a
self-service anonymization workflow. The download covers the account and
security records returned by the export endpoint. Additional personal-data
requests can be sent to privacy@indnet.in.

Deletion requests send a signed, ten-minute confirmation code to the account's
verified email. Accounts with an authenticator also require a current code.
The confirmation is bound to the account, email and credential version and
cannot be reused after anonymization. Email delivery must be configured.
Accounts without a verified email need assistance from workspace support.

The last active workspace owner must transfer ownership before anonymizing
their account. Anonymization revokes sessions and API keys, clears account
profile and authentication secrets, and records the action in the audit log.
Business records and audit evidence remain subject to their retention rules.
The operation cannot be reversed through account settings.
