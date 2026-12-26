# Account privacy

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
