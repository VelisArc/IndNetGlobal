# Procurement and return consistency

Buyer quote decisions and supplier quote edits lock the sourcing context before
changing the quote. An award closes competing quotes. Creating a PO from an
accepted quote locks that context again and commits the PO, its approval request
when required, and the audit entry together. Approval-policy lookup failures
stop PO creation. Notifications are sent after commit and may need operational
follow-up if delivery fails.

Return credit-note creation and linkage share a transaction with the original
invoice balance update and audit entries. An existing credit note must reference
the matching original invoice and cannot be linked to multiple returns.
Cancelling a return requires its original lot to exist when lot tracking was used.

## Migration preparation

The additive uniqueness migrations reject historical duplicates. Before deploying,
run these read-only queries against the intended database and reconcile any
results through the business workflow. Index creation can block writes while
it runs, so schedule the migration accordingly.

```sql
SELECT organization_id, credit_note_invoice_id, count(*)
FROM inbound_rma_returns WHERE credit_note_invoice_id IS NOT NULL
GROUP BY organization_id, credit_note_invoice_id HAVING count(*) > 1;

SELECT organization_id, quote_id, count(*)
FROM procurement_purchase_orders WHERE quote_id IS NOT NULL
GROUP BY organization_id, quote_id HAVING count(*) > 1;

SELECT quote_request_id, count(*) FROM procurement_quotes
WHERE status = 'accepted' AND quote_request_id IS NOT NULL
GROUP BY quote_request_id HAVING count(*) > 1;

SELECT inquiry_id, count(*) FROM procurement_quotes
WHERE status = 'accepted' AND inquiry_id IS NOT NULL
GROUP BY inquiry_id HAVING count(*) > 1;
```

Run migrations before serving the updated application. Existing POs created
before this change may require a separate review for missing approval requests.

## Purchase order automation

The platform flag `instant_po_generation` is disabled by default. A platform
operator can enable it in the feature flag console after reviewing workspace
approval policies. Existing advisory settings are migrated to disabled.
Enabling the flag affects newly accepted quotes across the platform.
Manual PO creation remains available.

Quote acceptance and creation of the automation job share a transaction.
The worker uses the existing PO creation workflow, including approval policy
routing and supplier notifications. It checks the buyer's current workspace
permission before creating a new PO. A unique quote key prevents duplicate
orders when a worker restarts or a buyer creates the PO manually.

The Orders workspace shows job status and permits authorized buyers to retry
failed jobs. Transient failures are retried up to five times with increasing
delays. Turning the flag off pauses queued work. Re-enabling it resumes
outstanding jobs. Failed jobs require an explicit retry. The platform
monitoring view includes the worker's scheduled-job health.
