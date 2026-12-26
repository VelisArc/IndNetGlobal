# Procurement analytics

The workspace dashboard accepts `range=month|quarter|year|all` and an uppercase
three-letter `currency`. The rolling windows cover 30, 90 and 365 days. Order
values, order counts, quote values and savings are restricted to the selected
currency. Inquiry and approval counts cover the whole workspace in the period.
No exchange-rate conversion is implied. The currency list is derived from the
workspace's purchase orders and includes INR as a default.

The dashboard export uses the same range and currency. Save a procurement
definition with those parameters, then generate a snapshot from its report ID.
The snapshot has a separate ID and its CSV export uses stored values, even if
orders subsequently change. Report access and generation are workspace scoped.
Older snapshots without a recorded currency are exported as unspecified.

Run `node test/procurement-analytics.integration.cjs` after the backend build.
The test covers currency and date scope, tenant isolation, and snapshot exports.
