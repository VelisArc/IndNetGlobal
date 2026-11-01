# API QA report — workspace and platform surfaces

**Date:** 2026-11-01
**Target:** `https://api.indnet.in/api/v1` (production)
**Credentials:** two full-access company workspace keys and a platform key
**Harness:** [`qa/`](../qa/README.md) — 16 suites, repeatable with
`node qa/run.mjs`

## Result

| Pass | Fail | Skip | Warn |
| ---: | ---: | ---: | ---: |
| 194 | 0 | 2 | 0 |

The harness ran twice — once with each company workspace as the primary
account and the other as the supplier side — and both runs produced the same
194 pass / 0 fail / 0 warn result. The two skips are scenarios this account
kind cannot reproduce: the company-registration guard (the profile is already
complete) and the personal-module denial (the workspace is a company; that
boundary was verified in the earlier personal-workspace run below). Cleanup
was applied over SSH after each run, and a full database scan for `QA-%` rows
came back empty.

## API key automation

- All six workspace templates create a key from `template_id` alone; the
  issued scopes match the template exactly and the secret is returned once.
- An unknown template returns `400 Unknown API key template`; a template
  outside the caller's role returns `403`.
- A read-only key can read chat and products, cannot write chat, cannot read
  analytics and cannot list or create other keys.
- Rotation invalidates the old secret and preserves the scope set; disable and
  enable gate access; revocation marks the key inactive while keeping the
  audit row; the key list never returns secret material.
- A platform read-only template key is created without explicit scopes, reads
  admin organisations, is refused on a write, and is revoked at the end.

## Account-kind boundary (personal vs company)

A personal workspace may use its profile, favourites, notifications, chat,
inquiries it sent, quotes it received, product ecosystem, geo, search,
subscription reads, feedback and settings. Every other module — catalog
products, procurement blueprints/approvals/purchase orders, inventory,
shipments, documents, analytics, audit, payments, IAM users/teams, API keys
and workspace onboarding — answers `403` with
`This module requires a completed company profile. Register your company to unlock it.`

- 12 personal reads return `200`, including `/private/settings/preferences`,
  `/private/procurement/quotes` and `/private/procurement/suppliers` (read-only
  visibility of inbound quotes). The same shared endpoints also return `200`
  for companies, which the company runs assert.
- 12 company reads and 3 representative writes (`POST /private/iam/connections`,
  `POST /private/procurement/blueprints`, `PUT /private/procurement/blueprints/:id`)
  return `403` for a personal workspace.
- A company key reaches the same modules with `200`, so the boundary does not
  over-block companies.
- Enforcement runs in `JwtAuthGuard` for both JWT and API-key callers, so a
  personal key cannot bypass the UI. The organization kind is cached for 30
  seconds and invalidated when the company profile is saved.

## Route coverage

- 172 authenticated GET routes and 44 public GET routes probed per run.
- 0 server errors (5xx) and 0 authentication failures (401).
- 2 authenticated GETs returned the expected `403`: platform-only
  `/verifications` and the contact lookup for an organisation the workspace is
  not connected to.
- 51 authenticated GETs returned an expected 4xx with placeholder ids
  (`404` for missing records, `400` for required parameters).
- 44 platform/admin routes were swept with the platform key; every one
  answered without a 401, 403 or 5xx.
- Platform-adjacent admin routes — geo entity CRUD, search synonyms and
  `/admin/plans` — are reachable with the platform key as well.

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
- Workspace page surfaces: dashboard widgets, company-profile addresses,
  contacts, certifications, specializations and capabilities; payment terms,
  invoice → partial payment → paid → receipt; search autocomplete / popular /
  zero-results / recent; geo listings and saved searches; supplier directory,
  scorecard and blacklist; quote and purchase-order detail with three-way
  match; subscription write validation.
- Ecosystem connections end-to-end: request, receiver acceptance, partner
  contacts, map, platform reject/re-accept, bulk status and deletion (the QA
  tenant type is promoted and restored around the test).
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
  - platform key create → scoped read → write denied → revoke;
  - custom plan create → update → public catalog visibility → delete;
  - geo country create → rename → hierarchy visibility → delete;
  - global synonym publish → admin list → delete;
  - connection moderation: list, detail, reject, re-accept, bulk status,
    delete.
- Write validation and not-found paths: invalid user status, invalid
  subscription plan, unknown feature flag, unknown session, unknown payment
  refund, broadcast without a title, invalid platform invitation, empty bulk
  connection update, unknown subscription plan switch.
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
- Platform keys can now use geo entity CRUD and search-synonym configuration;
  previously those admin-console routes returned 403 for API keys.
- Platform scope catalog gained `payments:write`, so full platform keys can
  process refunds instead of failing the scope check.
- `geo_saved_searches` stored a `varchar(36)` id with no default while the
  entity expects a generated uuid; saving a search returned 500. The column is
  now `uuid` with `uuid_generate_v4()`, and the alignment migration is in the
  repo.
- API key creation accepted only explicit `scopes`; naming a template without
  scopes returned `403` even for an owner, which blocked scripted provisioning.
  `POST /private/api-keys` and `PATCH /private/api-keys/:id` now resolve the
  template's permissions, reject unknown templates with `400`, and still filter
  by the caller's role. Verified live with workspace and platform templates.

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
