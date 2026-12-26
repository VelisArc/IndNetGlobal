# Search discovery

The global search API searches public active products and verified suppliers.
Authenticated searches also include the caller's own catalogue and supplier
profile. Public autocomplete excludes private products and organization-scoped
synonyms. Search history is recorded for authenticated workspaces only.

## Matching and ordering

Product and supplier text matching is case-insensitive. Percent, underscore and
exclamation mark characters are treated literally in search input. Exact product
names and SKUs rank ahead of prefixes, followed by names containing the query.
The database ranks candidates before applying the per-type limit. Names and IDs
break ties consistently. The final response combines the selected types using the
existing relevance score.

Organization synonyms are visible only to that organization. New terms and
synonyms are trimmed and normalized to lowercase. Shared synonyms remain available
to public searches. Search queries are limited to 500 characters and expansion
is bounded to 12 terms.

## Saved workspace searches

The workspace discovery page searches products and suppliers and lets each
member save, rerun and remove queries. Saved searches belong to both the
authenticated user and workspace. Repeated saves of the same query and types
return the existing entry. Lists are ordered by creation time and ID.
Use `page` and `limit` on the list endpoint to access older entries.
The default and maximum limit is 100. The response includes the total,
page and limit.

The API uses `GET` and `POST /private/search/saved` and
`DELETE /private/search/saved/:id`. The additive
`WorkspaceSavedSearches20261226210000` migration creates the storage and indexes.

### Discovery alerts

Each saved search can opt into in-app alerts. The first successful check stores
the current top 100 result IDs as a baseline. Subsequent checks notify the owner
when IDs enter that result set. Results that leave and later re-enter the top
100 can trigger another alert. Changes to an existing result alone do not trigger
an alert. Search visibility follows the owner’s workspace and public catalogue
rules. Notifications open the saved search in Workspace Discovery.

The worker checks up to 50 searches every five minutes. A failed search keeps
its previous baseline for the next attempt. Disable processing with
`SAVED_SEARCH_ALERTS_ENABLED=false`; job health is available in platform
monitoring. Apply `SavedSearchAlerts20261227200000` before deployment. Alerts
are opt-in. Discovery alert email requires an additional explicit per-type
opt-in in notification settings and a verified address. Delivery uses the
workspace queue and rechecks current preferences before sending. Private search
alerts are never forwarded to workspace webhooks.

Failed checks retain the last successful baseline and rotate behind other work.
The discovery page displays consecutive failures and can prioritize a retry for
the next sweep. Apply `SavedSearchAlertRecovery20261229220000` before deployment.
Changing alert consent or requesting a retry invalidates in-flight checks.

## Verification

After building the backend, run `node test/search.integration.cjs` from
`backend`. The check uses an isolated in-memory database by default. CI also runs
it against an isolated PostgreSQL schema in a disposable database.
