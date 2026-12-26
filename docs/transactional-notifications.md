# Transactional workspace notifications

Marketplace order creation, cancellation, seller status changes, payment
confirmation, refunds and shipping-quote acceptance, procurement order creation
and approval requests, and operations task
assignment persist notifications and verified-email delivery jobs in the same
database transaction as the business change. Bulk task assignments follow the
same rule. A rollback removes both the business change and its staged delivery
work. Replayed order creation and existing exception tasks do not stage again.

The shared notification service resolves active recipients inside the specified
workspace, applies per-channel preferences and filters seller recipients by role.
The email worker handles retries and checks recipient identity and preferences
again before sending. Workspace administrators can inspect and retry eligible
failed jobs through the notification delivery queue.

Socket updates and delivery-history entries are published after commit on a
best-effort basis. Persisted in-app notifications remain available through the
notification API if a socket update is missed. Other existing notification call
sites retain their current behavior until migrated to the transactional API.

The focused integration checks are `test/notification-queue.integration.cjs`,
`test/operations.integration.cjs` and `test/catalog-variants.integration.cjs` in
the backend. The queue check covers rollback, recipient isolation, preferences,
retry and workspace-scoped approval assignment.
