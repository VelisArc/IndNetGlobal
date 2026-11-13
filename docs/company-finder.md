# Company finder

`/find` is the public company discovery hub, linked from the public header,
workspace Find navigation, product search and supplier-network pages.
It extends the existing paginated organization directory API; no duplicate
company database or invented listings are introduced.

Filters: company/product/location query, organization type, exact country/state/
city, published product category, verification, minimum rating, founded-by year,
employee range, INR revenue range, active unexpired certification, public product
presence, and logistics opt-in. Sort by name, registration date or profile rating,
with deterministic ID tie-breaking. Category matching is exact; parent category
descendants are not implicitly included. Certification presence is not a platform
verification endorsement. Missing metrics stay missing.

Public projection excludes KYC, tax IDs, account emails, phones and preferences.
Inactive/personal/blocked organizations and inactive company profiles are excluded.
Existing business-identity completeness rules are preserved.

Visitors can save up to 50 company snapshots and 20 named searches on their own
browser, compare up to four companies, export the displayed page/shortlist via
safe CSV, share filter URLs and follow the existing public profile inquiry flow.
These saves do not sync across devices and snapshot data may become stale.
Profiles remain the source for current information and authenticated inquiries.

Focused check: build backend, then `node test/company-directory.integration.cjs`.
It supports the same isolated PostgreSQL mode as the inbound integration helper.
No automatic external-company scraping, paid-data enrichment or messaging is added.
