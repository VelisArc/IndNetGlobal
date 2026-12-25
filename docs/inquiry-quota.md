# Inquiry quotas and retries

The buyer workspace's monthly inquiry allowance is enforced using live inquiry
rows since the start of the UTC calendar month. PostgreSQL serializes checks
and inserts on the buyer organization row. The platform workspace is unlimited.
Usage and limit endpoints use the same live counts.

Clients may send a UUID `client_request_id` to `POST /api/v1/inquiries`.
Repeating the same request for the same buyer and user returns the original
inquiry, including when the allowance is exhausted. Reusing the ID with a
different payload returns a conflict. The browser retains a request ID for
retries while the form remains open. Notifications are attempted after commit.

Apply `InquiryRequestId20261226220000` before deploying the API. Existing
inquiries retain null request IDs. Run `node test/inquiry-quota.integration.cjs`
after the backend build. The PostgreSQL mode additionally exercises concurrent
requests against a disposable schema.
