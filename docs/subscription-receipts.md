# Subscription payment receipts

Workspace administrators can download a text payment record from the
subscription history page. The record uses the immutable applied-payment
ledger, including the gateway references, service period and exact amount.
It is a payment record and does not constitute a tax invoice.

The authenticated receipt endpoint is
`GET /api/v1/subscription/payment-history/:id/receipt`.
It scopes each lookup to the caller's workspace. Receipt availability depends
on the payment having been successfully applied and recorded.
