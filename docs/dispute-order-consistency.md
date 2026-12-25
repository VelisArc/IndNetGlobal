# Dispute order consistency

An order can have one unfinished dispute. A case remains unfinished while it is
open, awaiting a seller response, under review, or has pending, submitted or
challenged settlement. A confirmed settlement or a final decision that requires
no settlement releases the order for a subsequent case.

Creation locks the marketplace order on PostgreSQL and writes the case and its
creation audit in one transaction. The partial unique index protects against
other writers and concurrent requests. SQLite transactions are serialized
within the application process.

## Deployment

Before applying the migration, run this read-only check on PostgreSQL

```sql
SELECT order_id, COUNT(*) AS unfinished_cases
FROM disputes
WHERE status IN ('open', 'seller_responded', 'under_review')
   OR settlement_status IN ('pending', 'submitted', 'challenged')
GROUP BY order_id
HAVING COUNT(*) > 1;
```

The migration stops if it finds duplicates. Review each case and reconcile
its actual resolution and fulfillment through the authorized dispute workflow
before retrying deployment. Preserve the proposal and settlement histories.
The migration does not choose a winner or discard evidence. Application
rollback can retain the index to keep the protection in place.
