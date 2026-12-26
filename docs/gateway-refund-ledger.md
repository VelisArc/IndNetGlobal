# Gateway refund ledger

Gateway refunds reserve the order’s remaining balance before contacting the provider. A request UUID identifies a single refund attempt for an order. Reusing it with different details returns a conflict. Clients should retain the UUID across retries. The admin payment dialog retains an outstanding request in the current browser tab’s session storage when available.

The finance ledger reserves the original payment balance independently. Gateway calls and database transactions are deliberately separated. A network error can leave a provider outcome unknown. Such refunds remain reserved as `review_required` until finance checks the provider’s records. A process crash can leave a refund in `processing`; finance can reconcile it after 30 minutes. Pending offline refunds require confirmation of the actual bank transfer.

Platform finance users can open Gateway history from Admin → Payments and record a processed or failed outcome with evidence. Reconciliation updates the linked payment ledger. Use the admin reconciliation route for linked transactions. A direct gateway reconciliation can be synchronized through the admin route using the same outcome. An unknown outcome must be checked with the provider before marking it failed, since failure releases the reserved balance.

The migration retains existing refund metadata and counts it against the available balance. It adds a durable gateway refund table and nullable finance-ledger links. Rollback retains the records.

Razorpay `refund.processed` and `refund.failed` notifications on the existing
`/api/v1/webhooks/razorpay` endpoint finalize matching refunds after raw-body
signature verification. Configure the endpoint with `RAZORPAY_WEBHOOK_SECRET`
and subscribe to those events. The ledger checks the order, payment, currency,
amount and refund identity, records provider evidence and updates linked finance
entries in one transaction. Duplicate notifications have no additional effect.
Signed events that cannot be matched or conflict with the ledger are retained in
the platform refund review queue. Finance can list open or reviewed events at
`GET /api/v1/private/payment/gateway/refund-reviews` with optional `status`,
`page` and `limit` parameters. Record the investigation with
`POST /api/v1/private/payment/gateway/refund-reviews/:id/review` and an
`evidence` string. Reviews retain the actor and evidence and are audited.
Identical deliveries are deduplicated, including after review. Differing signed
payloads remain separate records. Queue acknowledgement makes no financial
changes. Reconcile a linked refund using the existing finance workflow after
checking provider records. Failed persistence returns an error so delivery can
be retried. Platform-scoped access is required for API keys.

Other providers still require finance reconciliation. A refund that was never linked to its finance entry can be
recovered by retrying the original request or reviewing it in the admin console.

During a rolling deployment, drain older refund writers before accepting refunds on the new release. Older versions do not reserve against the new ledger. Legacy pending metadata remains reserved and requires a separate finance review.
