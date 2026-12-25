# Gateway refund ledger

Gateway refunds reserve the order’s remaining balance before contacting the provider. A request UUID identifies a single refund attempt for an order. Reusing it with different details returns a conflict. Clients should retain the UUID across retries. The admin payment dialog retains an outstanding request in the current browser tab’s session storage when available.

The finance ledger reserves the original payment balance independently. Gateway calls and database transactions are deliberately separated. A network error can leave a provider outcome unknown. Such refunds remain reserved as `review_required` until finance checks the provider’s records. A process crash can leave a refund in `processing`; finance can reconcile it after 30 minutes. Pending offline refunds require confirmation of the actual bank transfer.

Platform finance users can open Gateway history from Admin → Payments and record a processed or failed outcome with evidence. Reconciliation updates the linked payment ledger. Use the admin reconciliation route for linked transactions. A direct gateway reconciliation can be synchronized through the admin route using the same outcome. An unknown outcome must be checked with the provider before marking it failed, since failure releases the reserved balance.

The migration retains existing refund metadata and counts it against the available balance. It adds a durable gateway refund table and nullable finance-ledger links. Rollback retains the records. Provider settlement webhooks are not used to finalize this ledger, so pending outcomes require reconciliation.

During a rolling deployment, drain older refund writers before accepting refunds on the new release. Older versions do not reserve against the new ledger. Legacy pending metadata remains reserved and requires a separate finance review.
