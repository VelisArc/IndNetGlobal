# Saved Geo searches and alerts

Signed-in users can save the currently applied public Geo Commerce filters, reuse them,
delete them and opt into in-app alerts. Alerts cover matching active listings added or
updated after opt-in. Editing filters resets the cursor. Alerts are disabled by default
for each saved search. Notification links open the saved search in Geo Commerce.

## API

- GET /api/v1/geo/saved-searches lists the current user's searches.
- POST /api/v1/geo/saved-searches accepts name and filters.
- PUT /api/v1/geo/saved-searches/:id accepts name, filters or alert_enabled.
- DELETE /api/v1/geo/saved-searches/:id deletes only the current user's search.

Supported filters are type, parentId, search (or q), listingType, purpose, minPrice,
maxPrice and zoningType. Unknown fields are discarded. Price filters use the listing's
currency without conversion.

## Operations

Apply migration GeoSearchAlerts20261226140000 before starting the new release.
The worker runs every five minutes, processes up to 50 searches per sweep and uses
PostgreSQL row locks to coordinate instances. The notification and cursor commit
together. Set GEO_SEARCH_ALERTS_ENABLED=false to pause processing. Job health is
available through platform monitoring. Large backlogs may take multiple sweeps.
Notifications are persisted in-app and appear on the next notification refresh.

Each search is processed in its own transaction. A failed search retains its
successful cursor so the next attempt covers the missed interval. Attempt times
rotate failed searches behind other work, and consecutive failures are recorded
on the saved search. Apply `GeoAlertAttempts20261228004000` before deployment.
The saved search panel shows failures and offers a prioritized retry. The
authenticated `POST /api/v1/geo/saved-searches/:id/retry` prioritizes the next
worker sweep without moving the successful cursor or sending immediately.
