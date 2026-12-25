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
return the existing entry. Lists show the most recent 100 entries.

The API uses `GET` and `POST /private/search/saved` and
`DELETE /private/search/saved/:id`. The additive
`WorkspaceSavedSearches20261226210000` migration creates the storage and indexes.

## Verification

After building the backend, run `node test/search.integration.cjs` from
`backend`. The check uses an isolated in-memory database by default. CI also runs
it against an isolated PostgreSQL schema in a disposable database.
