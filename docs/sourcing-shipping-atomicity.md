# Sourcing and shipping consistency

RFQ dispatch locks the request, validates supplier profiles and stages notifications and audit records with the change. Repeating a dispatch without new suppliers does not notify them again. Quote submission locks the sourcing parent used by award decisions, validates BOM ownership and saves lines, audit records and notifications together. Quotes cannot be submitted after an award. Quote line quantities are integers and prices use two decimal places.

Marketplace shipping mutations lock the order before the shipping request. Quotes, acceptance, rejection and cancellation cannot overwrite a completed request. Order cancellation and refund close open shipping requests in the order transaction. Notifications are staged with the changes and published after commit.

Run the backend build and then `node test/sourcing-shipping-atomicity.integration.cjs` from the backend directory. The isolated check runs in SQLite and in the CI PostgreSQL schema.
