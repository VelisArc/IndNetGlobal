# API QA report — workspace and platform surfaces

**Date:** 2026-10-29
**Target:** `https://api.indnet.in/api/v1` (production)
**Credentials:** scoped workspace keys (buyer and supplier) and a scoped
platform key
**Harness:** [`qa/`](../qa/README.md) — 14 suites, repeatable with
`node qa/run.mjs`

## Result

| Pass | Fail | Skip | Warn |
| ---: | ---: | ---: | ---: |
| 158 | 0 | 1 | 3 |

The skip is the 10 MB upload probe (the test link is too slow for a reliable
probe). The warnings are two routes the workspace key is intentionally not
granted (`/verifications`, connection contact lookup) and the connection
invite journey, which needs a company profile that this QA workspace does not
have.

## Route coverage

- 169 authenticated GET routes and 41 public GET routes probed.
- 0 server errors (5xx) and 0 authentication failures (401).
- Workspace keys now reach `/private/search*`, `/private/carriers`,
  `/private/incoterms` and the session/device/login-history endpoints; the
  earlier 403s are gone.
- 46 authenticated GETs returned an expected 4xx with placeholder ids
  (`404` for missing records, `400` for required parameters).
- 44 platform/admin routes were swept with the platform key; every one
  answered without a 401, 403 or 5xx.

## Journeys verified end-to-end

- API key templates, creation, scope isolation, rotation, disable/enable,
  revocation, rejection of cross-scope keys.
- Product category, product CRUD, duplicate, image upload, public listing,
  favourites sync, and deleting a category after its last product was removed.
- Buyer inquiry → supplier reply → quote submission → buyer acceptance →
  purchase order (policy-matched, `pending_approval`) → approval decision →
  supplier acknowledgement → close.
- Blueprint and BOM items, budgets, cost centres, approval policy.
- Warehouse, stock item, movement, adjustment, lot, reservation, cycle count,
  transfer and receive, valuation and stock reports.
- Shipment creation, tracking events, sea container, customs, rates, delivery.
- Document upload, versioning, download, scan, watermark, compliance checklist.
- Chat DM, send/edit/search, reactions, read receipts, typing, file upload,
  attachment rendering metadata, pins, archive, report.
- Analytics reads, saved report/dashboard create-delete, funnel and cohort
  analysis, audit reads and anomaly checks, assistant overview /
  recommendations / risk, notifications, subscription.
- Account users, teams, preferences, coordinates, connection reads.
- Search, geo reads, feedback, public discovery, payment reads.
- Negative checks: malformed UUIDs, empty messages, invalid/oversized uploads,
  cross-tenant ids, invalid status transitions.

## Platform (admin) coverage

- Read sweep over all 44 `/private/admin` GET routes: monitoring, overview,
  organizations, dossiers, teams, platform team, connections, payments,
  catalog, users, synonyms, audit logs, feature flags, broadcasts, platform
  analytics, chat reports, abuse summary, delivery history, feedback.
- Organization dossier and user dossier render for real records.
- Writes exercised on disposable fixtures:
  - organization description patch, verified in the response and in
    `organization.admin_update` audit logs, then restored;
  - team rename, then team deletion;
  - catalog product moderation (visibility/featured), then deletion;
  - feedback moderation to `resolved`;
  - chat report moderation to `resolved`;
  - platform key create → scoped read → write denied → revoke.
- Write validation: invalid user status and invalid subscription plan both
  return `400` without mutating state.
- Intentionally not executed against production: broadcasts (would email every
  organization), payment refunds, feature-flag reset, and destructive
  subscription overrides. These are covered by route reachability and input
  validation only.

## Fixes landed during this pass

- API-key scope map gained `/search` → `products`, carriers/incoterms →
  `shipments`, and `auth/sessions|devices|login-history|security|gdpr|sso` →
  `account`; workspace keys no longer get a blanket 403.
- Platform keys gained `chat:read/write` and `notifications:read/write`, so
  chat moderation, delivery history and broadcasts are reachable instead of
  returning "does not include permission".
- Category deletion now detaches archived products (which keep the foreign key
  after a soft delete), so an emptied category can be removed.
- Assistant overview/recommendations/risk no longer 500: the quote↔inquiry join
  and buyer-org filter cast the uuid columns to text.
- Analytics funnel and cohort no longer fail silently on `uuid = varchar`; they
  cast organization ids to text.
- Approving a purchase order that already reached `pending_acknowledgement`
  records the decision instead of throwing; terminal states are still refused.
- The auth guard also rejects keys and tokens whose owner organization is
  suspended, deactivated or disabled, and reads the organization through its
  relation.
- The QA runner applies its generated, id-only `cleanup.sql` over SSH right
  after a run, so a pass leaves no QA rows behind.

## Hygiene

All QA fixtures were deleted through the API and the generated `cleanup.sql`
transaction; the runner now applies that transaction automatically. A final
marker check across products, feedback, chat reports, API keys, teams and
warehouses returned zero rows.

The temporary workspace and platform keys remain active for continued testing.
They will be revoked when the test cycle is closed.

## Remaining gaps

- Large uploads (10 MB) are not exercised on this link.
- Destructive platform operations (broadcast send, refunds, feature-flag reset,
  subscription overrides) are deliberately excluded from production runs.
- Session-security endpoints are API-key accessible now, but key consumers
  should still prefer short-lived keys over storing long-lived sessions.
