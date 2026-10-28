# API QA report — workspace surface

**Date:** 2026-10-28
**Target:** `https://api.indnet.in/api/v1` (production)
**Credentials:** two scoped workspace API keys (buyer and supplier sides)
**Harness:** [`qa/`](../qa/README.md) — 14 suites, repeatable with `node qa/run.mjs`

## Result

| Pass | Fail | Skip | Warn |
| ---: | ---: | ---: | ---: |
| 141 | 0 | 2 | 13 |

Skips: platform/admin suite (waiting for the admin API key) and the 10 MB
upload probe (the test link is too slow for a reliable probe).

## Route coverage

- 169 authenticated GET routes and 41 public GET routes probed.
- 0 server errors (5xx) and 0 authentication failures (401).
- 16 routes returned 403 because the scope map intentionally blocks them or
  because they need a platform key.
- 46 authenticated GETs returned an expected 4xx with placeholder ids
  (`404` for missing records, `400` for required parameters).
- 260 mutating routes exist; the workflow suites cover the core journeys
  listed below. Admin mutations remain gated on the platform key.

## Journeys verified end-to-end

- API key templates, creation, scope isolation, rotation, disable/enable,
  revocation, and rejection of cross-scope keys.
- Product category, product CRUD, duplicate, image upload, public listing,
  favourites sync.
- Buyer inquiry → supplier reply → quote submission → buyer acceptance →
  purchase order → approval → supplier acknowledgement → close.
- Blueprint and BOM items, budgets, cost centres, approval policy.
- Warehouse, stock item, movement, adjustment, lot, reservation, cycle count,
  transfer and receive, valuation and stock reports.
- Shipment creation, tracking events, sea container, customs, rates, delivery.
- Document upload, versioning, download, scan, watermark, compliance checklist.
- Chat DM, send/edit/search, reactions, read receipts, typing, file upload,
  attachment rendering metadata, pins, archive, report.
- Analytics reads, saved report/dashboard create-delete (after the scope fix),
  audit reads and anomaly checks, assistant reads, notifications, subscription.
- Account users, teams, preferences, coordinates, connection reads.
- Search, geo reads, feedback, public discovery, payment reads.
- Negative checks: malformed UUIDs, empty messages, invalid/oversized uploads,
  cross-tenant ids, invalid status transitions.

## Fixes landed during this pass

- `GET /geo/leads/by-status/:status` crashed on Postgres (`uuid = varchar`);
  the join is now text-cast.
- Inventory transfer `receive` rejected the `TR-<timestamp>` id its own create
  endpoint returned (`ParseUUIDPipe`); the route no longer forces a UUID.
- Added the `analytics:write` workspace scope to owner/admin and procurement
  role grants, so full-access keys can create saved reports and dashboards.
- Chat file uploads, attachment metadata, duplicate-message protection and the
  full-bleed messenger were delivered in the preceding chat pass.

Existing API keys keep their issued scopes; rotate a key to pick up
`analytics:write`.

## Open findings

1. **Workspace API keys cannot call search or carrier routes.** The scope map
   returns no scope for `/private/search*`, `/private/carriers` and
   `/private/incoterms`, so even a full-access key gets `403`. Add mappings
   (for example search → `products:read`, carriers → `shipments:read`) in the
   API-key scope resolver.
2. **Archived products block category deletion.** `DELETE` a product archives
   it, and the category guard counts archived rows, so the category can never
   be removed after its last product is deleted. Detach archived products
   (`category_id = NULL`) before removing the category, or exclude inactive
   rows from the guard.
3. **Session-security endpoints are JWT-only.** `/auth/sessions`, `/auth/devices`,
   `/auth/login-history`, `/auth/security/*` and `/auth/gdpr/export` return 403
   for API keys. This looks intentional but should be documented for API
   consumers.
4. **Platform/admin coverage is pending.** 44 admin routes and all platform
   mutations will run as soon as `QA_PLATFORM_API_KEY` is available.
5. **Large uploads were not exercised** on this link; multer and nginx limits
   are configured (10 MB app / 12 MB proxy) and small file uploads pass.

## Hygiene

All QA fixtures were deleted through the API and the generated
`cleanup.sql` transaction. A final marker check across products, inquiries,
quotes, purchase orders, budgets, shipments, inventory, documents, chat,
teams and feedback returned zero rows.

The two temporary workspace keys remain active for continued testing. They
will be revoked when the test cycle is closed.
