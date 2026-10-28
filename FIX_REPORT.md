# IndNetGlobal — Fix & Verification Report

**Date:** 2026-10-25  
**Scope:** `backend/` (NestJS 11 + TypeORM) and `frontend/` (Next.js 15)  
**Source audit:** [BUG_REPORT.md](./BUG_REPORT.md) (69 findings)

> **Follow-up pass (2026-10-25, final):** a deeper runtime probe found seven
> additional defects (five 5xx crashes, a moderation contract mismatch and a
> public-data leak) that were not covered by the original audit. They are fixed
> and verified below in [Round 3](#round-3--runtime-validation--public-data-exposure-2026-10-25-final).

## Result

All P0 security findings, all P1 broken user flows, and the reported P2–P4 runtime,
deployment and configuration defects have been addressed. The backend and frontend
both build, and the critical flows were exercised end-to-end against a live SQLite
instance.

### Verification

| Check | Result |
| --- | --- |
| Backend `tsc --noEmit` | PASS |
| Backend `nest build` | PASS |
| Frontend `tsc --noEmit` | PASS |
| Frontend `next build` | PASS (all routes generated) |
| Backend unit tests | 6/6 PASS |
| Runtime smoke suite (auth, search, analytics, shipments, chat, routes, favorites/settings, supplier profile, public projections) | 17/17 PASS |
| Cross-tenant isolation suite (inventory, payment, chat, inquiries, org update, plans, notifications, sessions, refresh) | 19/19 PASS |
| Inquiry → supplier inbox → quote → buyer list → PO accept | PASS (201 at every step) |

## What was fixed

### Security / tenant isolation (P0)

- Public registration no longer accepts a client `role`; invited roles are allow-listed.
- IAM user/team/organization operations are tenant-scoped; mass-assignment and
  cross-org reads/writes are blocked. Platform plan/dunning/trial operations are
  SUPER_ADMIN-only.
- Session revocation and logout are owner-scoped and return 404 for foreign sessions;
  refresh tokens are bound to an active session. Session cap is enforced.
- Inquiry identity fields (`buyer_org_id`, `buyer_user_id`) are server-assigned.
- Chat: every read/write requires conversation participation; edit/delete require
  message ownership; WebSocket joins and events verify participation and live sessions.
- Inventory, payment (terms/invoices/payments/notes/refunds), documents, geo listings/
  leads, procurement shipments/deliveries/BOM/PO acknowledgement, and notifications all
  enforce organisation ownership.
- Public search, public organisation profiles, company documents, and reviews expose
  only public/approved data; anonymous review spam is rejected and reviews are moderated.
- OTP/reset tokens are attempt-limited and one-time; 2FA failures count toward lockout;
  OAuth state is verified and the client cannot choose an organisation.
- Error responses no longer leak SQL/schema internals; IP trust is proxy-aware; uploads
  are validated by extension, MIME and magic bytes.

### Broken flows & runtime 500s (P1/P2)

- Fixed `GET /public/search`, analytics dashboard/funnel/savings SQL, shipments list,
  chat message search, documents/expiring, inventory/low-stock, BOM lookup, invoice
  creation (standalone invoices, generated numbers/dates, nullable PO), and server-side
  deletes.
- Fixed static-route shadowing by `:id`, BOM route semantics, shipment item totals,
  quote line totals, blanket-PO fields/release checks, and supplier PO acknowledgement.
- Completed missing endpoints: supplier profile create/upsert, favorites sync, workspace
  settings preferences, and organization-change paths used by the UI.
- Frontend: guest product pages no longer redirect to `/login`, quote submission works,
  RFQ screen redirects to inquiries, favorites spinner resolves, password reset/change
  payloads match the API, invitation tokens are honored at registration, metadata routes
  are correct, and API base URLs are normalized (`host` or `host/api/v1`).

### Deployment / configuration (P3/P4)

- Docker image uses a build stage with dev dependencies and a slim runtime stage;
  `.dockerignore` prevents host `node_modules`, `.env`, data and uploads leaking in.
- `.env`/`.env.local` load before module-level config is evaluated; CORS falls back
  through `CORS_ORIGINS` → `CORS_ORIGIN` → `FRONTEND_URL`; env examples match code.
- A guarded production schema bootstrap builds the base schema once on a new Postgres
  database (incremental migrations alone never did).
- Seeder and admin raw queries translate Postgres placeholders for SQLite.
- OCR, virus scanning and watermarking now use configured services and report honestly
  when no renderer/scanner is configured.

## Round 2 — hardening and observability (2026-10-25)

A second pass diffed all 151 frontend API calls against the 423 mapped backend
routes (no missing routes), then exercised tenant boundaries and money paths
directly against disposable SQLite instances.

### Fixed

- **Chat tenant boundary**: new conversations and DMs now require the other
  participant to be in the same organisation or in an accepted
  `iam_organization_connections` connection. Previously any authenticated user
  could start a chat with any tenant by guessing a UUID.
- **Chat correctness**: `GET /private/chat/unread` now returns both `total` and
  the legacy `unread_count` (including the empty-state response), read receipts
  compare against the message timestamp correctly, message lists are capped at
  100 per page, and attachment reads/writes re-check participation.
- **Payments**: refunds are validated as positive finite amounts and capped by
  the cumulative refundable balance (partial refunds can no longer exceed the
  order); capture claims the order atomically before calling the gateway, so a
  double capture cannot happen; gateway order creation/capture/cancel/refund are
  restricted to admin/procurement roles.
- **Auth**: removed the second, drifted DTO copy (`login.dto.ts`) that still
  accepted `role` on registration and allowed `super_admin` invitations; it now
  re-exports the canonical allow-listed DTOs. Sensitive public endpoints have
  per-route rate limits (login, register, OTP, password reset, resend).
- **Health**: `/health`, `/healthz` and `/api/v1/health{,z}` aliases; `/ready`
  reports database latency plus email/Redis configuration state.
- **Search**: result limits are clamped to 1–100 for private and public search.
- **Frontend**: chat unread badge reads the canonical `total` field; the search
  filter panel uses the renamed `searchType` state.
- **Deploy**: `docker-compose.yml` supplies development JWT secrets (production
  mode previously crashed at startup without them), a healthcheck and persistent
  upload/private-storage volumes. The duplicate schema-bootstrap service and
  conflicting `DB_BASELINE_ON_EMPTY` flag were removed; `DB_BOOTSTRAP_SCHEMA` is
  the single documented switch.

### Added

- Dependency-free Prometheus metrics at `GET /metrics` (request counts by
  route/status, latency sums, 5xx totals, uptime, RSS/heap). Hidden in
  production unless `METRICS_ENABLED=true`, or protected with `METRICS_TOKEN`.

### Verification (final tree)

| Check | Result |
| --- | --- |
| Backend `tsc --noEmit` | PASS |
| Backend production build | PASS |
| Frontend `tsc --noEmit` | PASS |
| Frontend `next build` | PASS (all routes generated) |
| Backend unit tests | 15/15 PASS |
| Live regression suite | 58/58 PASS |
| Tenant/security runtime suite | 63/63 PASS |
| Targeted chat/payment/health probe | 25/25 PASS |

## Operational notes

- Set `DB_BOOTSTRAP_SCHEMA=false` after the first production boot (the core schema is
  then present and the bootstrap becomes a no-op).
- Configure `RESEND_API_KEY` or SMTP for email, `OCR_SERVICE_URL` for OCR,
  `WATERMARK_SERVICE_URL` for watermarks, and ClamAV for real malware scanning.
- Runtime tests created temporary SQLite data under `backend/data/` (gitignored).

---

# Round 2 — Follow-up audit & hardening (2026-10-25, later)

Second pass over auth/session, procurement, documents, search, delivery and
deployment configuration after the first fix cycle. No P0 findings regressed;
the issues below were still present or newly exposed by the expanded UI.

## Fixed

### Authentication & sessions
- `LoginDto` no longer re-applies registration password complexity. Accounts
  created before the policy (or via admin provisioning) could not sign in.
- "Remember me" now works end-to-end: `remember_me` issues a 30-day
  refresh/session (configurable via `JWT_REMEMBER_EXPIRES_IN`) and rotation
  preserves the remaining lifetime instead of dropping back to 7 days.
- Suspend/deactivate state of the *organisation* is enforced at login, not only
  the individual user state.
- Invitations are consumed only after the user row is created, so a failed
  registration no longer burns a valid invite.
- Session IP/user-agent are captured at login and shown in Active Sessions;
  the per-user session cap is enforced on creation.
- 2FA enrollment is now stored as a *pending* secret (`totp_pending_secret`),
  survives restarts/multiple instances, and is only enforced after a valid
  code. Added `GET /auth/2fa/status`. The duplicate, weaker 2FA methods in
  `AuthService` were removed.
- The settings UI now actually completes 2FA: QR → 6-digit verification →
  status, plus code-confirmed disable and cancel-setup.
- Frontend session expiry/revocation now clears UI auth state (previously the
  workspace stayed "logged in" after tokens were wiped).
- Wrong credentials on `/login` can no longer trigger the transparent refresh
  flow and log the user out of an existing session.

### Procurement / marketplace
- Suppliers can now list and open purchase orders addressed to them
  (`viewer: 'supplier'`), acknowledge/reject them in the Orders UI, while
  cancel/3-way-match controls stay buyer-only.
- BOM supplier matches are tenant-scoped (`GET /bom-items/:id/supplier-matches`
  previously leaked another tenant's matches).
- Supplier blacklisting is now per organisation
  (`procurement_supplier_blacklists`) instead of toggling a global supplier
  flag that hid the supplier from every tenant. Added
  `GET /private/procurement/suppliers/blacklist`.
- Approval decisions validate `approved|rejected` and are idempotent, so a
  repeated decision cannot reset a rejected PO.
- Shipments must reference a purchase order owned by the caller's organisation.
- Search synonyms are organisation-scoped: non-admins cannot publish global
  synonyms, and one tenant's synonyms no longer expand another tenant's query.

### Documents
- Document sharing only accepts active members of the document's own
  organisation (no dangling cross-tenant access rows).
- Added the missing public e-signature portal:
  `GET/POST /api/v1/public/signatures/:token` and `/sign/[token]` page, so the
  signing links generated by `requestSignature` actually work. Signer IP and
  user-agent are captured server-side.

### Platform / deployment
- `MAINTENANCE_MODE` is now actually enforced (middleware registered); health,
  readiness, docs and `/uploads` stay reachable, admins can still sign in with
  `ADMIN_EMAIL`.
- Request IDs are attached to every response and error payload;
  `readyz` returns 503 (not 500) when the database is unavailable.
- Removed the second, racing schema bootstrap (`DatabaseBootstrapService`);
  only the guarded production bootstrap remains.
- `docker-compose.yml` now boots (explicit JWT secrets, healthcheck, DB
  settings). Render pool size lowered to 10 for the provider connection limit.
  `.env.example`/README aligned on `DB_BOOTSTRAP_SCHEMA`, SMTP/TLS, upload and
  storage variables.
- CSV exports neutralise spreadsheet formula injection.

## Verification (Round 2)

| Check | Result |
| --- | --- |
| Backend `tsc --noEmit` | PASS |
| Backend `nest build` | PASS |
| Frontend `tsc --noEmit` | PASS |
| Frontend `next build` (incl. `/sign/[token]`) | PASS |
| Backend unit tests | 15/15 PASS |
| Original runtime suite | 58/58 PASS |
| Extended runtime suite (2FA, remember-me, supplier PO, blacklist, e-sign, IDOR) | 49/49 PASS |
| Maintenance mode runtime (`/healthz` 200, API 503, admin login bypass) | PASS |

---

# Round 3 — Runtime, validation & public data-exposure (2026-10-25, final)

Third pass driven by `deep-audit.mjs` (111 authenticated reads plus the full
product → inquiry → quote → PO → invoice → payment, inventory, document,
chat and geo flows) and `backend/scripts/auth-audit.mjs` (26 auth/IAM flows).

## Fixed

### Runtime 500s
- `GET /private/analytics/export` returned 500 for a missing/unknown `type`
  and the financial CSV collapsed two summary objects into one row. It now
  validates the report type (400 with supported values), accepts `type` or
  `report`, and emits a proper metric/value CSV.
- `GET /private/search/autocomplete` crashed when called with `q` (the
  parameter used by the UI) instead of `prefix`. Both names are accepted and
  the limit is clamped.
- Creating a product with an existing SKU returned a raw
  `UNIQUE constraint failed` 500. It now returns a clean **409 Conflict**
  (pre-check plus a race-safe constraint catch); updating a product to a
  duplicate SKU behaves the same and blank SKUs are stored as `NULL`.
- `POST /private/documents/:id/watermark` crashed with a NOT NULL error when
  `text` was omitted. Watermark text/opacity/position are validated and return
  400 with a clear message.
- `POST /geo/listings` crashed when `geo_entity_id` was missing. Title, geo
  entity, owner organisation and price are validated; the audit entry now uses
  the effective organisation instead of a possibly client-supplied id.
- Deliberate `503 ServiceUnavailableException` responses now keep their
  actionable message (e.g. “OCR provider is not configured …”) instead of the
  generic “Internal server error”. Raw 500 errors stay sanitized.

### Contract & UX
- Review moderation accepted only `approve`; clients sending `approved` or
  `is_approved` silently rejected the review while returning 200. All three
  names are accepted and a missing/non-boolean decision returns 400.
- The public supplier page exposed an enabled review form to guests and then
  failed with a generic error. Guests now see a sign-in prompt, the button is
  disabled, and the success message says the review is held for moderation.

### Public data exposure
- Public product list/detail responses included the **complete** organisation
  record (tax id, registration number, email, phone, preferences, settings,
  metadata). They now return an explicit marketing-safe projection.
- `/orgs/:id` returned an empty 200 for an organisation that had published
  products but not yet created a company profile, so supplier pages redirected
  to search. It now returns a minimal organisation-backed public profile.

## Verification (Round 3)

All checks were run against the current working tree on an isolated SQLite
database (port 3111).

| Check | Result |
| --- | --- |
| Backend `tsc --noEmit` | PASS |
| Backend clean build (`tsc -p tsconfig.build.json`) | PASS |
| Backend unit tests | 15/15 PASS |
| Frontend `tsc --noEmit` | PASS |
| Frontend `next build` | PASS |
| `smoke-test.mjs` (incl. 7 new regression checks) | 58/58 PASS |
| `backend/scripts/auth-audit.mjs` (password, 2FA, invites, reviews, teams, refresh rotation) | 26/26 PASS |
| `deep-audit.mjs` (111 reads + end-to-end business flows) | No 5xx; only the expected OCR 503 when `OCR_SERVICE_URL` is unset |
| Browser walkthrough (workspace overview, products, suppliers, connections, quotes, inquiries, orders, documents, chat, analytics, audit, subscriptions, settings, favorites, geo, public product) | No console errors, no failed API requests |

## Reproduce

```bash
# backend (isolated SQLite)
cd backend
USE_SQLITE=true SQLITE_PATH=./data/final-verify.sqlite PORT=3101 \
  JWT_SECRET=devsecret JWT_REFRESH_SECRET=devrefresh DB_SYNCHRONIZE=false \
  DB_MIGRATIONS_RUN=true node dist/main.js

# stable checks
curl -fsS http://localhost:3101/healthz
curl -fsS http://localhost:3101/readyz
cd backend && npm test
cd ../frontend && npx tsc --noEmit && npm run build
```

The runtime probe scripts used during the audit were disposable and are not
shipped; the tables above record their results. No production data or
configuration was touched.

# Round 4 — Write-path validation, plan persistence & search autocomplete (2026-10-25)

Final pass focused on malformed input, persistence across restarts and the
public discovery experience. The whole tree was rebuilt and re-verified on a
fresh isolated SQLite database (port 3220) after the concurrent edit sessions
settled.

## Fixed

### Write-path validation (500 → 400)
Inline controller body types bypass the global `ValidationPipe` (`whitelist` +
`forbidNonWhitelisted` only apply to DTO classes), so many `POST` endpoints
crashed with NOT NULL / type errors when a field was missing. Runtime guards in
`utils/validation.util.ts` (`requireFields`, `requireString`, `requireNumber`,
`requireUuid`, `requireDate`, `requireEnum`) are now applied across:

- **Procurement** — quotes and line items, blueprints, approval requests and
  policies, budgets (amounts, dates, cost-centre ownership), cost centres,
  blanket POs (quote ownership), PO-from-quote, shipments.
- **Payments** — payment terms, invoices (subtotal/total/due-date ordering),
  prepayments (PO UUID, supplier, amount), bank reconciliation feeds.
- **Geo** — listings, leads, radius search bounds, saved searches.
- **Inventory / chat / notifications** — warehouses, items, conversations,
  messages, push registration/dispatch/broadcast.
- **IAM / public profile / documents** — users, teams, connection requests,
  coordinate ranges, profile sub-resources, compliance checklists, watermark
  and signature-request fields.
- **Subscriptions** — inquiries must target an existing, active supplier
  organisation (not the caller's own); subject/message/quantity limits; custom
  plan name/price/limits validation; invalid inquiry status now returns 400.

A 70-endpoint fuzz pass with `{}` bodies now returns **0 unexpected 500s**;
the only non-2xx responses are deliberate 400/401/403/404/409 codes.

### Subscription plan persistence
- Custom plans were kept in an in-memory `Map`, so every backend restart
  silently dropped them. Added the `subscription_plans` entity and migration
  (`20261025200000-CreateSubscriptionPlans.ts`); `createPlan`, `updatePlan` and
  `deletePlan` now persist, and `onModuleInit` reloads custom plans.
- Verified end-to-end: create plan → restart process → plan still listed.

### Public search autocomplete
- `GET /api/v1/public/search/autocomplete` is public, accepts both `prefix`
  and `q`, clamps the limit, and only exposes active/public products when
  anonymous. Short prefixes return an empty list instead of an error.
- The public `/search` page now uses it: debounced suggestions, mouse and
  keyboard selection (↑/↓/Enter/Escape), stale-response guarding and
  suppression of the dropdown after a selection. Product/supplier mode switch
  and `?type=suppliers` discovery continue to work.

### Public e-signature guard fix
- `OrgScopeGuard` now honours `@Public()`. Tokenized signing pages are reached
  without a JWT and the signing metadata (IP, user-agent) is derived
  server-side.

## Verification (Round 4)

| Check | Result |
| --- | --- |
| Backend clean build (`tsc -p tsconfig.build.json --incremental false`) | PASS |
| Backend unit tests | 15/15 PASS |
| Frontend `tsc --noEmit` | PASS |
| Frontend `next build` | PASS |
| `smoke-test.mjs` | 58/58 PASS |
| `deep-audit.mjs` (111 authenticated reads + business flows) | PASS — only the documented OCR 503 when `OCR_SERVICE_URL` is unset |
| `backend/scripts/auth-audit.mjs` | 26/26 PASS |
| Custom plan survives process restart | PASS |
| Public autocomplete (anonymity, 2-char minimum, `q`/`prefix`, empty query) | PASS |

Run notes: verification used `USE_SQLITE=true SQLITE_PATH=./data/final-round4.sqlite PORT=3220` with the backend started from the isolated build output; no production data or configuration was touched.

---

# Round 5 — Chat authorization & BOM item contract (2026-10-25, final)

A last pass re-checked every chat sub-resource and the procurement BOM routes
after Round 4. Two residual defects were found and fixed.

## Fixed

### Chat conversation state (tenant boundary)
The following endpoints accepted only a conversation/message UUID and did not
verify that the caller participates in the conversation:

- `POST /conversations/:id/archive|unarchive|pin|mute`
- `GET /conversations/:id/typing`
- `GET /conversations/:id/read-status`
- `GET /messages/:id/read-receipts`
- `POST /conversations/:id/mentions`
- `POST/DELETE/GET /conversations/:id/pinned-messages`

Any authenticated user could therefore archive, pin, mute, enumerate
participants/typing state/read receipts, or read pinned messages for another
tenant's conversation. All of them now call `assertParticipant` (404 on a
foreign conversation, consistent with other chat endpoints). Mentions are also
validated against the message's conversation and only notify active
participants, so they cannot be used to spam arbitrary users.

### BOM item lookup
`GET /private/procurement/bom-items/:bomItemId` treated its parameter as a
blueprint id, so it returned `404 Blueprint not found` for every real BOM item
even though `DELETE` and the supplier-match routes on the same path use the
item id. It now performs a tenant-scoped single-item lookup and returns the
item with its supplier matches. Listing all items remains available at
`GET /blueprints/:blueprintId/bom-items`.

## Verification (Round 5)

Fresh SQLite database (`data/verify-final2.sqlite`, port 3110), clean
`nest build`:

| Check | Result |
| --- | --- |
| Backend `nest build` | PASS |
| Backend unit tests | 15/15 PASS |
| Core regression suite | 58/58 PASS |
| Inventory / payments / document e-signature / autocomplete / push flows | 24/24 PASS |
| Chat cross-tenant isolation (archive, pin, mute, typing, read status, receipts, mentions, pinned messages) | 13/13 PASS |
| BOM item lookup + supplier match create/list | PASS (200/201) |
| Frontend `tsc --noEmit` + `next build` | PASS |
| Public routes (`/`, `/search`, `/pricing`, `/supplier-network`, `/procurement`, `/geo-commerce`, `/login`, `/register`, `/product/:id`, `/sign/:token`, `/workspace`) | HTTP 200 |


## Final environment validation (Round 6)

The supplied production-style `.env` was validated without writing to the
database or sending email/payment requests:

| Check | Result |
| --- | --- |
| `DATABASE_URL` (Neon PostgreSQL) | PASS — connected, 94 tables, 10/10 migrations applied |
| `REDIS_URL` (Upstash) | PASS — `PING`/`PONG`, Redis 8.4.0 |
| Razorpay live keys | PASS — read-only `GET /v1/orders` returned HTTP 200 |
| Resend API key | PASS — `GET /domains` returned HTTP 200, `indnet.in` verified |
| JWT access/refresh secrets | PASS — 64 chars each, distinct |
| Placeholder/dummy scan | PASS — no `changeme`/`dummy`/`example` values |
| Backend boot with `.env` | PASS — `/healthz` 200, `/readyz` 200 (DB + email + Redis ready) |
| CORS | PASS — `indnet.in`, `indnetglobal.pages.dev`, localhost dev origins |

Changes made during validation:

- `DB_SYNCHRONIZE` is forced to `false` for the production database; schema is
  managed by the 10 committed migrations (`DB_MIGRATIONS_RUN=true`).
- Connection pool aligned with Render (`DB_POOL_SIZE=10`, `DB_POOL_MIN=1`) to
  stay inside Neon free-tier limits.
- CORS/WebSocket origins now cover the Pages and `indnetglobal.com` domains.
- Fixed the Socket.IO Redis adapter: the gateway is bound to the `/ws`
  namespace, so `this.server.adapter()` was not a function. The adapter is now
  installed on the underlying `io` server (`namespace.server`), and half-open
  Redis clients are cleaned up if installation fails. Runtime log now reports
  `Realtime Redis adapter enabled for multi-instance sockets.`

## Round 7 — Ecosystem directory, SSO hardening & chat counterparties (2026-10-26)

Closes the last seven defects found by the extended runtime audit (26/33 → 36/36)
and adds the missing partner-directory capability.

### B2B connections
- `GET /private/iam/connections/:orgId/contacts` returns the active member
  directory (name, email, phone, role, department, avatar) **only** when an
  accepted connection exists; self-lookups return 400 and unrelated tenants 403.
- `DELETE /private/iam/connections/:id` lets either side disconnect; foreign
  orgs receive 404. Removal is audited and the row is deleted so a later
  request starts clean.
- The Connections workspace now loads real partner contacts from the private
  directory endpoint (the old `/public/organizations/:id` still never returned
  `users`, so the "Ecosystem Sourcing Contacts" panel was always empty) and has
  a Disconnect action. The Chat workspace resolves partner contacts and
  `?org=` DMs through the same endpoint.

### Chat
- Cross-tenant conversations/DMs are now allowed with organisations that have
  exchanged an inquiry (RFQ), in both directions — previously only accepted
  ecosystem connections could chat, so buyers and suppliers could not discuss
  an inquiry they had just created.
- Attachments can only be added by the message author; other participants can
  still read them. Attachment fields are validated (name/url required, size
  non-negative).
- Mentions that reference non-participants are rejected with 400 instead of
  being silently dropped while returning 201.

### Tenant data exposure
- Nearby-organisation discovery now returns a marketing-safe projection (id,
  name, type, description, website, location, logo, verification status,
  distance) instead of spreading the full organisation row, which exposed
  email, phone, tax/registration numbers, settings and preferences.

### SSO administration
- `POST/GET/DELETE /auth/sso/providers` require `super_admin` or `org_admin`.
- Provider creation validates type, name, config, normalises/validates the
  domain whitelist and restricts `default_role` to assignable roles
  (`super_admin` rejected; default is `viewer`).
- Provider listings mask secret/password/token/private-key/API-key config
  values before returning them to the browser.

## Verification (Round 7)

Isolated SQLite (`data/audit3.sqlite`, port 3112), clean builds:

| Check | Result |
| --- | --- |
| Backend `tsc --noEmit` | PASS |
| Backend `nest build` | PASS |
| Backend unit tests | 15/15 PASS |
| Extended runtime suite (quote→PO→shipment→invoice→payment, chat, docs, geo, SSO, connections) | 36/36 PASS |
| Focused security probe (chat isolation, inquiry DM both ways, contacts ACL, disconnect ACL, SSO hardening) | 19/19 PASS |
| Frontend `tsc --noEmit` | PASS |
| Frontend `next build` | PASS |

## Round 8 — Admin control plane, plan lifecycle & supplier scorecards (2026-10-26)

Closes the defects found while auditing the new admin console, subscription
lifecycle and the supplier scorecard endpoint.

### Subscription & plan lifecycle
- Switching to an inactive or deleted plan now returns 404 instead of silently
  moving the organisation onto a retired plan. `switchPlan` resolves through
  `getActivePlan` like the rest of the billing flow.
- Admin plan edit no longer reactivates a deliberately deactivated plan:
  `is_active` is preserved unless the operator changes it.
- Public plan comparison/listing only returns active plans, so retired tiers
  stop appearing on the pricing surface.
- The subscription workspace filters inactive plans client-side as a second
  guard.

### Organisations
- Admin organisation edit preserves the existing description instead of
  clearing it when the field is left untouched.

### Supplier scorecards (cross-tenant fix)
- `GET /private/procurement/suppliers/:supplierId/scorecard` previously
  aggregated every tenant's supplier-product matches, leaking other
  organisations' reliability/quality/delivery history. It now derives matches
  only from the caller organisation's blueprints and BOM items; other tenants
  receive zeroed metrics while the supplier name still resolves.
- The Managed Network tab in the Suppliers workspace now exposes the scorecard
  (overall score, reliability/delivery/quality/response bars, linked components,
  recent match history), so the scoped endpoint is reachable without API calls.

### Public tracking
- New `/track` page resolves a tracking code through
  `GET /public/tracking/:code` and shows status, carrier, route, ETA, actual
  delivery and the full event timeline. Linked from the public footer and
  accepts `?tracking=` deep links.

## Verification (Round 8)

Fresh SQLite (`data/verify-final.sqlite`, port 3139), clean builds:

| Check | Result |
| --- | --- |
| Backend `tsc` + `nest build` | PASS |
| Backend unit tests | 15/15 PASS |
| Admin control-plane probe (roles, orgs, users, plans, synonyms, geo, audit) | ALL PASS |
| Authenticated GET sweep | 107/107 PASS |
| Supplier scorecard tenancy probe (owner vs foreign tenant) | 4/4 PASS |
| Route/contract audit | 439 backend routes, 201 frontend calls, 0 unmatched, 0 duplicates |
| Frontend `tsc --noEmit` | PASS |
| Frontend `next build` | PASS (55/55 pages) |

## Admin console (2026-10-26)

The platform previously had no interface for the super-admin APIs. A complete
control plane now exists at `/workspace/admin`, guarded in the UI and backed by
dedicated APIs under `/api/v1/private/admin` (all `super_admin` only).

### Backend
- `GET /private/admin/overview` — cross-tenant counts (users, organisations,
  products, inquiries, purchase orders, geo listings, subscriptions, 24h audit
  events), organisation mix by type, newest organisations with member counts,
  recent platform activity and runtime system info.
- `GET /private/admin/organizations` + `PATCH /:id` — paginated search by
  name/email/city/country, type, status and verification; whitelisted updates
  for identity, status, verification, activity and contact fields; every change
  is audited.
- `GET /private/admin/users` + `PATCH /:id` — paginated search by identity,
  role, status and organisation; role/status changes validate against the role
  enum, prevent self-demotion/self-suspension and refuse to remove the last
  super admin.
- `GET /private/admin/synonyms` + `DELETE /:id` — inspect global, industry and
  tenant-scoped terms with owner names; deletion is audited.
- `GET /private/admin/audit-logs` — platform-wide audit stream with search,
  action-prefix filter and pagination.
- Geo hierarchy create/update/delete now validates types, names and parents,
  rejects self-parenting, and refuses to delete locations that still have
  children or listings (previously a raw constraint error/500).

### Frontend
- Platform sidebar group appears only for `super_admin`; direct navigation by
  any other role shows an explicit access-denied panel that explains the need
  to re-login after promotion.
- Sections: overview dashboard, organisations (verify, suspend/activate, edit),
  users (inline role changes, suspend/activate, self-lock protection), plans
  (base plans read-only; create/edit/delete custom plans; dunning and trial
  expiry jobs), geo hierarchy (drill-down breadcrumb, create/edit/delete),
  search synonyms (create/delete, scope filter), and platform audit (filters,
  paginated, expandable metadata).
- `NEXT_BUILD_CPUS` caps static-generation workers so low-memory build machines
  no longer OOM during `next build`.

### Verification
| Check | Result |
| --- | --- |
| Backend `tsc --noEmit` + `nest build` | PASS |
| Backend unit tests | 15/15 PASS |
| Admin API probe (overview, orgs, users, synonyms, audit; anonymous 401, non-admin 403, self-demotion 400, invalid role/verification 400) | PASS |
| Geo validation probe (bad type/name/parent, delete with children blocked) | PASS |
| Browser walkthrough (overview, organisations incl. verify action, users, plans incl. custom-plan creation, geo, synonyms, audit) | PASS, no console errors |
| Non-admin direct navigation to `/workspace/admin` | Access-denied panel |
| Frontend `tsc --noEmit` + `next build` | PASS (55 routes) |

## Round 9 — Admin console on the workspace UI (2026-10-26)

The admin console stays a separate surface at `/admin`, but it now renders with
the exact same UI as the business workspace instead of a bespoke admin shell.

### Structure
- Every admin page stays on `/admin/*`; old `/workspace/admin/*` links
  permanently redirect to the new console. The redirect runs in middleware
  (and `public/_redirects`) as well as `next.config`, because Cloudflare
  normalises the legacy URL with a trailing slash before the Next router can
  match it.
- The shell reuses the business workspace components (`Sidebar`,
  `WorkspaceHeader`, breadcrumbs, gradient, spacing, card/table language and
  mobile drawer) in `variant="admin"` mode. That mode swaps the business
  navigation for Platform (Overview, Organizations, Users, Plans),
  Configuration (Geo Hierarchy, Search Synonyms), Governance (Audit Log) and a
  Business Workspace switch, so `/admin` never lists business workspace pages
  in its sidebar.
- The admin console is intentionally **not** listed in the workspace sidebar.
  Super admins enter through the "Admin console" pill in the workspace header
  (hidden while already on the console) or a direct bookmark.
- The console has its own auth boundary: unauthenticated visitors go to
  `/login`, authenticated non-admins go to `/workspace`, and the layout
  reconciles the session against `/private/iam/users/me` before rendering.

### Verification
| Check | Result |
| --- | --- |
| `/workspace/admin` and `/workspace/admin/users` redirect | PASS → `/admin`, `/admin/users` (next.config + middleware + `_redirects`) |
| Admin pages render inside the workspace UI with admin-only sidebar groups | PASS — `variant="admin"` swaps the navigation, verified in build output |
| Admin removed from workspace sidebar, header pill retained for `super_admin` | PASS |
| Anonymous `/admin` | PASS → `/login` |
| Non-admin `/admin` and `/admin/users` | PASS → `/workspace` |
| Frontend `tsc --noEmit` | PASS |
| Frontend `next build` (55/55 pages, `/admin/*` only) | PASS |

## Round 10 - Geo data integrity and saved-search persistence (2026-10-26)

- Geo hierarchy edits now reject descendant-parent cycles, invalid coordinates,
  and non-boolean `is_active` values before they can corrupt shared location data.
- Saved geo searches now persist per user in `geo_saved_searches` instead of
  disappearing on restart or when requests reach another API instance. A
  migration creates the table and user/date index for existing deployments;
  fresh databases receive it through entity metadata.
- Saved-search filters must be JSON objects, and delete waits for the scoped
  database delete before returning its `deleted` result.

### Verification

| Check | Result |
| --- | --- |
| Backend TypeScript production build (`NODE_OPTIONS=--max-old-space-size=384`) | PASS |
| Frontend TypeScript check + production build (`NEXT_BUILD_CPUS=1`, 1 GB Node heap) | PASS (55 routes) |
| `git diff --check` | PASS |

## Round 11 - Preserve Business Identity while selecting map coordinates (2026-10-26)

- Before opening the map picker, the Business Identity form now snapshots all
  native form fields plus the selected coordinates, logo URL and associated
  company list into tab-scoped session storage.
- Returning with a selected coordinate restores the form fields after the
  company profile loads, while the newly selected latitude/longitude take
  precedence. The map picker's Cancel action restores the draft too.
- Associated-company and user-location pickers also retain existing coordinates
  when returning from or cancelling map selection.

### Verification

| Check | Result |
| --- | --- |
| Frontend TypeScript check | PASS |
| Frontend production build | PASS (55 routes) |
| `git diff --check` | PASS |

---

# Round 12 — Ecosystem sweep, exception-contract fix & Deal Intelligence Assistant (2026-10-26)

A full independent audit of the current tree, then the one advertised-but-missing
capability was closed.

## Audit result (all layers)

| Layer | Method | Result |
| --- | --- | --- |
| Backend production build | `tsc -p tsconfig.build.json` | PASS |
| Frontend typecheck + build | `tsc --noEmit`, `next build` | PASS (55 routes before this round's page) |
| Backend unit tests | `jest` | 15/15 PASS |
| Frontend→backend route contract | corrected auditor over `apiGet/apiPost/apiPut/apiPatch/apiDelete/apiUpload` + `api.*` (the old `.audit/routes.mjs` only matched 11 calls and silently passed) | 152 unique calls, 0 genuinely unmatched |
| Runtime read sweep | live SQLite boot, authenticated `GET` on all 197 read routes | no 5xx except deliberate OAuth-503 and retired `410 Gone` |
| Runtime write fuzz | `{}` body on all 244 write routes | 0 unexpected 5xx |
| Wrong-type fuzz | poisoned types on all 244 write routes | 0 unexpected 5xx |

## Fixed

- **`POST /auth/password/validate` 500 → 200.** The controller binds an inline
  `{ password }` body type, which the global `ValidationPipe` (`whitelist` +
  `forbidNonWhitelisted`) only applies to DTO classes, so `body.password` reached
  `validatePasswordPolicy(undefined)` and `password.length` threw. The service now
  coerces any non-string to an empty string and grades it normally, so empty/null/
  wrong-type input returns a `{valid,errors,strength}` report instead of a 500.
- **Exception `error` label mismatch.** Any `HttpException` thrown with a plain
  *string* message (e.g. `new HttpException('…retired', 410)`, or a string
  `NotFoundException`) fell through to `error:"InternalServerError"` because the
  filter only read `error` from object-shaped responses. `AllExceptionsFilter` now
  derives the reason phrase from the status code (400 Bad Request, 404 Not Found,
  409 Conflict, 410 Gone, …), so the reported `error` matches `statusCode` across
  every string-message exception. 5xx sanitisation is unchanged.

## Added — Deal Intelligence Assistant (closes docs/ai_design.md + the "AI assistant
workflows" plan feature)

The roadmap and pricing sell an AI assistant, but no `/ai`/assistant surface existed
and the frontend never called one. Implemented a deterministic, **dependency-free**
assistant (no external model or API key — free-tier safe) computed from the
organisation's own relational data, with human-verifiable output:

- `backend/src/assistant/` — `AssistantService` (driver-agnostic TypeORM query
  builders), `AssistantController`, `AssistantModule` (registered in `app.module`).
- Endpoints (JWT + org-scope + role guarded): `GET /private/assistant/overview`,
  `GET /private/assistant/recommendations`, `GET /private/assistant/risk`.
- Signals: sourcing risk/health score (on-time delivery, overdue POs, BOM sourcing
  coverage, at-risk-supplier share); metrics (open/expiring quotes, active/overdue
  POs, low stock, unmatched BOM lines, pending inquiries, 30-day PO value); a
  prioritised, confidence-scored recommendations feed; top-suppliers and a
  reliability watchlist.
- `frontend/src/app/workspace/assistant/page.tsx` — "AI Assistant" in the workspace
  Insights nav (reuses the existing `Card`/`Skeleton`/`EmptyState` workspace UI; not a
  bespoke shell).

## Verification (Round 12)

| Check | Result |
| --- | --- |
| Backend build with new module + filter/service fixes | PASS |
| `password/validate` empty / null / number bodies | PASS (200/201 report, no 500) |
| 410 retired route reports `error:"Gone"`; 404 keeps domain message | PASS |
| Assistant overview/risk/recommendations | PASS (200) |
| Assistant reflects live data (seeded expiring quote → signal + recommendation) | PASS |
| Frontend `next build` incl. `/workspace/assistant` | PASS (56/56 routes) |

## Concurrent-edit caveat

Verification of this round ran against the isolated SQLite build. At the time of
writing, a **parallel session is actively editing shared files** (analytics, catalog,
chat, geo, notifications, validation, realtime, scripts). The only remaining tree-wide
`TSC` error is in `src/analytics/analytics.service.ts` (another session's in-progress
work), not in any file owned by this round.

## Round 13 - Schema-drift root cause, tenant leak, hostile input, dead features (2026-10-26)

### Root cause found by audit (not a symptom fix)

`scripts/schema-drift.mjs` reports it plainly: **11 migrations create only 2 of the
56 entity tables.** Production runs `DB_SYNCHRONIZE=false` and the old
`SchemaBootstrapService` called `synchronize()` exactly once — only while
`iam_users` was missing. So every entity, column, index or foreign key added after
the first bootstrap simply did not exist on the production database. That is the
mechanism behind `geo_saved_searches`, `subscription_plans`, and every future
feature.

**Fix** (`backend/src/shared/schema-bootstrap.service.ts`): replaced the
all-or-nothing bootstrap with an **additive-only reconciler** that runs on every
production boot — creates missing tables, then missing columns, indexes, unique
constraints and foreign keys. It never drops, renames or re-types anything, a
NOT NULL column on a populated table is created nullable instead of failing the
deploy, and each object is guarded so one incompatible constraint is reported
rather than aborting boot. New flags: `DB_SCHEMA_RECONCILE=false` (skip the
incremental pass), `DB_SCHEMA_RECONCILE_DRY_RUN=true` (report drift only),
`DB_BOOTSTRAP_STRICT=true` (fail the deploy on drift). Covered by
`backend/src/shared/schema-bootstrap.service.spec.ts` against a deliberately
drifted schema (missing table + missing column + preserved legacy column +
idempotent second boot).

### Fixed

- `catalog.catalog.controller.ts` / `catalog.service.ts` — **CRITICAL cross-tenant
  leak**: `@Public GET /public/catalog/categories[/tree]` accepted an arbitrary
  `organizationId` and returned that tenant's taxonomy (and returned *every*
  tenant's merged when omitted, which is what the live site was rendering). Public
  routes now take no organisation input and serve `getPublicCategoryTree()`,
  de-duplicated by slug; the authenticated `admin/categories` path is unchanged.
- `utils/validation.util.ts` — new `parsePagination` / `parseBoundedInt`. Applied to
  `public-profile.controller` (2 routes), `audit.controller`, `geo.controller`,
  `search.controller` (7 routes), `analytics.controller`. Previously `?page=abc`
  reached `.skip(NaN)` ("Provided value is not a number") and `?page=0`,
  `?limit=-1` produced a negative OFFSET — public 500s; `limit` was also uncapped
  (full-table scrape). `requireDate` now rejects objects instead of stringifying
  them, and `catalog.normalizeSku` no longer stores `"[object Object]"` as an SKU.
- `audit.service.ts` — `findByOrganization` returns `page/limit/totalPages` (the audit
  view paginates on it, only the admin variant had it), and an `end_date` supplied
  without `start_date` is now applied instead of silently ignored.
- `procurement.service.ts` — `generatePoNumber` was read-max-then-+1 with no lock
  while `po_number` is unique, so concurrent PO creation returned a 500. Saves now
  go through `savePurchaseOrder`, which retries the next candidate number on a
  unique violation (`utils/db-error.util.ts`).
- `notification.service.ts` — preferences were spread raw from the request body, so
  `{"push_devices": 5}` persisted and later crashed device registration with a
  TypeError. Writes are validated and coerced now; reads tolerate legacy rows.
- `analytics.service.ts` + `analytics.controller.ts` — `createReport` and
  `createDashboard` had **zero callers** and `POST /reports/generate` persisted
  nothing, so `GET /reports` was permanently empty and dashboards could not be
  created. Wired: `POST/GET/DELETE /reports[/:id]`, `POST/PATCH/DELETE
  /dashboards[/:id]`, `GET /kpis`. `GET /dashboards` previously returned KPI rows.
  `getReport` is now organisation-scoped (by id it would have resolved any tenant's
  report).
- `public-profile.service.ts` + `controller.ts` — `reviewVerification` had no caller,
  so a submitted KYC case could never be approved or rejected. Added the
  platform-admin queue (`GET /verifications`) and `POST /verifications/:id/review`,
  both `SUPER_ADMIN`; `me/profile/verify` now uses `SubmitVerificationDto` instead of
  `body: any`, which was a 500 path on an empty payload.
- `frontend/src/app/workspace/account/page.tsx` — the Team tab used `Promise.all`
  across `/private/iam/users`, `/private/iam/teams` and the admin-only
  `/auth/invitations`, so a non-admin member's 403 blanked the members and teams
  lists too. Now `Promise.allSettled` with per-section failure reporting.

### New repeatable audit tooling

`scripts/contract-audit.mjs` (every frontend call must resolve to a real backend
route), `scripts/schema-drift.mjs` (entity vs migration coverage),
`scripts/smoke-public.mjs`, `scripts/smoke-auth.mjs` (probes all authenticated GET
routes with a real login token), `scripts/verify-fixes.mjs` (behavioural assertions
for the fixes above).

### Verification (Round 13)

| Check | Result |
| --- | --- |
| Backend `tsc` build + `tsc --noEmit` | PASS (0 errors) |
| Frontend `tsc --noEmit` | PASS (0 errors) |
| Backend jest | PASS — 34 tests / 6 suites (was 15 / 4) |
| ESLint on every file touched this round | PASS (0 errors) |
| Fresh boot on an empty database | PASS — 459 routes mapped, no errors |
| `smoke-public.mjs` | 22 routes, 0 server errors |
| `smoke-auth.mjs` | 114 authenticated routes, 0 server errors, 0 404s, 6 expected 403 role gates |
| `verify-fixes.mjs` | 36/36 behavioural checks PASS (leak, hostile paging, persisted reports, dashboards CRUD, prefs validation, verification workflow) |
| Schema reconciler spec on a drifted DB | PASS — adds table/column/index/FK, preserves data, idempotent |

### Still open (deliberately not touched this round)

A parallel session owns `auth-security.service.ts`, `chat.service.ts`,
`frontend/src/app/workspace/chat/page.tsx`, `workspace-header.tsx`, `auth-store.ts`,
`realtime.ts`, `render.yaml` and `next.config.ts`, so these known items were left to
avoid clobbering in-flight work: `{"count": -5}` wiping all 2FA backup codes before
issuing new ones; `?unread=false` being read as truthy; chat polling `2+N` requests
per 5s with `messages` in the poll's dependency array; `login-history` never
returning `user_agent`; three different delete response shapes;
`middleware.ts` matching only `/workspace/admin`.

## Round 14 — Platform reporting and remaining security/performance gaps (2026-10-26)

### Fixed

- Organizations now exclude personal-only accounts and the internal platform tenant,
  while still including a saved company profile when its legacy organization row is
  marked personal. Company name, type, status, verification state, and logo use the
  saved company profile as the canonical source. User avatars and company logos load
  through the backend-aware image URL helper.
- Verification and unverification update both the organization and company-profile
  records. Admin dossier back controls navigate to a stable list/search route.
- Added workspace feedback submission with validated image attachments and an admin
  review page for status, priority, and internal resolution notes. Reports have an
  additive database migration; platform support, operations, admins, and owners can
  review them.
- All admin API mutations require two explicit confirmations before dispatch.
- 2FA backup-code replacement is transactional, validates a 1–20 count before
  touching existing codes, uses stronger random codes, and stores new codes as
  SHA-256 digests. Legacy plaintext codes remain consumable during migration.
- Chat notification filters parse `unread=false` as false. Login history now records
  and returns user-agent details with a bounded result limit.
- Chat sidebar data now batches conversations, latest messages, and safe participant
  profiles. The active-thread poll no longer reloads the entire sidebar on every tick,
  and message state no longer recreates the polling loop after each incoming message.
- Detail-page back controls no longer depend on browser history state.

### Verification

| Check | Result |
| --- | --- |
| Backend TypeScript production build | PASS |
| Frontend TypeScript check | PASS |
| Frontend optimized Next.js build | PASS (all 65 static pages generated) |
| Frontend/backend route contract audit | PASS (0 missing endpoints and 0 verb mismatches; dynamic path parameters are normalized) |
| Automated test suites | Not run in this pass |

## Round 15 — Ecosystem correctness, discovery security and console truthfulness (2026-10-27)

### Backend fixed

- **Connection PII leak**: `GET /private/iam/connections` embedded the raw
  organisation entity (tax id, registration number, email, phone, preferences,
  settings, metadata) for pending and rejected links. Connections now return an
  explicit public organisation projection.
- **Connection state machine and notifications**: duplicate requests return 409
  (`pending`/`accepted`) instead of silently succeeding; accept/reject require a
  truly pending row; create/accept/reject/remove emit in-app notification records
  plus realtime org events. Audit rows now carry the acting user.
- **Connection authorisation**: create/accept/reject/disconnect require an
  organisation admin (or owner/platform admin). Read and directory access is
  unchanged for members.
- **Search**: synonym expansion no longer interpolates `term ("a" OR "b")` into a
  `LIKE` pattern (which made every synonym-backed search return zero). Expansion
  is now a bounded term list with bracketed OR groups. Authenticated search
  includes the public marketplace in addition to the caller's own catalogue.
  Autocomplete no longer leaks other tenants' org-scoped synonyms through an
  un-parenthesised `OR`. Search history records the user id so recent searches
  actually appear.
- **Public profiles**: `gst_number`, `pan_number`, `cin_number`,
  `registration_number`, `iec_code` and `msme_number` are stripped from anonymous
  profile and supplier-discovery responses.
- **Supplier discovery**: `location` is grouped in brackets (previously
  `AND … OR …` returned suspended/personal companies); `sort_order` is restricted
  to ASC/DESC (hostile values caused 500s); non-finite ratings are ignored.
- **Reviews**: members cannot review their own company; verification review
  writes an audit row and a rejection now updates the organisation/profile status
  instead of leaving it pending.
- **Public catalogue**: products of suspended or personal organisations are no
  longer discoverable (list and detail); product/category/org filters validate
  UUIDs.
- **Nearby discovery**: uses a SQL bounding box instead of an unordered `LIMIT
  200`, treats 0° coordinates as valid, and excludes only accepted/pending
  partners (rejected links are discoverable again).
- **Admin console**: analytics funnel uses persisted quote rows and
  non-cancelled GMV; refunds validate status/amounts, prevent cumulative
  over-refunds and write a linked refund ledger entry; payment status filters are
  case-insensitive; delivery history reads real notification rows; abuse summary
  reads live 429 counters; broadcasts resolve the real audience and dispatch by
  channel with true recipient counts; seeded fake broadcast/chat-report rows are
  removed; connection dossiers tolerate deleted counterparties; malformed admin
  filters/bulk ids are 400s; refunds are restricted to finance/admin/owner.

### Frontend fixed

- Direct-message handshake now hydrates conversation participants (fixes broken
  E2EE key exchange and PBKDF2 fallback); failed sends restore the draft; key
  advertisements are posted once per conversation.
- Search deep links: `?category=` resolves to a real category id and
  `?type=suppliers` performs a supplier search; request sequencing removes stale
  responses and duplicate fetches.
- Ecosystem connections: fake 4.2/4.5 trust scores replaced with "Not rated" when
  no approved reviews exist; country-only location filter; registry search
  validates short terms and only claims success after a response; partner
  catalogue requests are sequenced so a slower prior partner cannot populate the
  wrong request form; connection mutations are gated to organisation admins.
- Supplier network: role-aware managed tab and scorecard (no guaranteed 403s);
  tab switches keep the query.
- Geo: nearby radius label reflects the radius actually queried; autocomplete no
  longer re-opens after selection; zero coordinates are valid; map links are
  drawn only from the user's own organisation to plotted partners.
- Admin: dossier actions and session revoke are role-gated; auditor cannot open
  chat moderation without access; monitoring page surfaces abuse summary and
  in-app delivery history; payments page records refunds; ecosystem CSV exports
  all pages with formula-injection protection; coverage/feature/broadcast copy
  matches actual behaviour.

### Verification

| Check | Result |
| --- | --- |
| Backend `tsc` + Jest | PASS — 38 tests / 7 suites |
| Frontend `tsc` | PASS |
| Ecosystem end-to-end (fresh SQLite) | 25/25 PASS |
| Admin end-to-end (fresh SQLite) | 29/29 PASS |
| Public smoke | 22 routes, 0 errors |
| Authenticated smoke | 131 routes, 0 5xx |
| Route contract audit | 0 missing endpoints / 0 verb mismatches |

Repeatable checks: `backend/.audit/eco-verify.mjs`, `backend/.audit/admin-verify.mjs`.

## Round 16 — Remaining operational gaps closed (2026-10-28)

### Feature flags — persisted and enforced

- New `platform_feature_flags` entity and `PlatformFlagsModule`. The admin
  switchboard now reads/writes the platform database (15-second per-instance
  cache) instead of a process-local map; reset restores the seeded defaults.
- `FeatureFlagGuard` + `@RequiresFeatureFlag` gate real routes: public
  registration, mandatory email verification at login, direct messaging, RFQ
  blueprint creation, geo radius search and the AI assistant.
- Maintenance mode is enforced by a global `MaintenanceGuard` (env switch +
  live flag). The old hand-built Express middleware in `main.ts` never received
  the flag service, so live maintenance never actually blocked traffic; it is
  removed. Health/docs/auth/admin/webhooks stay reachable so operators can
  recover.

### Chat reports — partner intake + persistence

- New `chat_reports` table. `POST /private/chat/conversations/:id/report` lets a
  participant report a conversation (reason, optional details/message id).
  Reported organisation/user are derived server-side, duplicate pending reports
  return 400, and the submission is audited.
- `/admin/chat-moderation` reads the database queue with resolved organisation
  names; resolve/dismiss/reopen writes reviewer and timestamp. The chat header
  now opens a working report dialog.

### Delivery logs — every channel

- New append-only `notification_delivery_logs` table. `sendInApp`, `sendEmail`,
  `sendSms` and `sendPush` record sent/failed/skipped with provider, recipient,
  provider message id and error text. Logging failures are swallowed so
  delivery never breaks.
- `/admin/monitoring` now lists real multi-channel history with status colouring
  instead of in-app-only rows.

### Refunds — provider-aware

- `PaymentGatewayService.refundForLedgerTransaction` matches a ledger payment to
  a captured gateway order (by reference/order id/captured payment id) and calls
  `refundViaGateway`. Razorpay refund ids are stored on the gateway order and the
  ledger row; manual providers are flagged for finance payout; unmatched
  payments keep the manual ledger path. Provider errors abort before writing a
  ledger row; pending refunds leave the original payment open.

### Schema — baseline migration

- `BaselineEntitySchema` migration reconciles every mapped entity against the
  live schema (tables → columns → indexes → uniques → foreign keys). Verified on
  an empty SQLite database: 100/100 tables, 49 foreign keys, idempotent second
  pass. `DB_MIGRATIONS_RUN=true` is now sufficient for a fresh database;
  `DB_BOOTSTRAP_SCHEMA` remains an additive safety net.
- Fixed a reconciler bug where SQLite table rebuilds dropped earlier foreign
  keys (and would have dropped earlier columns/indexes) because the in-memory
  table snapshot was not updated after each successful DDL statement.

### Build memory

- `frontend/scripts/with-heap.mjs` runs Next/OpenNext builds with a 4 GB old-space
  heap on every platform. `npm run build` now succeeds with no external
  `NODE_OPTIONS`; `NEXT_BUILD_MAX_OLD_SPACE_MB` overrides the heap.

### Verification (2026-10-28)

| Check | Result |
| --- | --- |
| Backend `tsc` + Jest | PASS — 41 tests / 7 suites |
| Frontend `tsc` | PASS |
| Frontend `npm run build` (default script) | PASS |
| Ecosystem end-to-end (fresh SQLite) | 25/25 PASS |
| Admin end-to-end (fresh SQLite) | 29/29 PASS |
| New features end-to-end (flags, reports, delivery logs, refunds) | 40/40 PASS |
| Baseline migration on empty DB | 100/100 tables; second pass 0 drift |

Repeatable checks: `backend/.audit/eco-verify.mjs`,
`backend/.audit/admin-verify.mjs`, `backend/.audit/new-features-verify.mjs`,
`backend/.audit/baseline-migration-verify.mjs`. Audit scripts are gitignored.
