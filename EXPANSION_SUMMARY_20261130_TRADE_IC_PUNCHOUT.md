# IndNetGlobal — Expansion Cycle 2026-11-30 (Trade, Intercompany & Punchout)

This cycle repaired a hard build break, completed a half-built enterprise
module, and added two previously absent enterprise subsystems. Every module
ships real logic, tenant-scoped persistence, an additive PostgreSQL migration,
pure-math unit tests, a data-bound workspace surface, audit events and domain
events. No placeholder actions or dead endpoints were introduced.

## 0. Critical repair: the module registry was corrupt

`backend/src/app.module.ts` in the working tree had roughly **180 import
statements and 90 module registrations replaced by blank lines** by an
automated edit, while still referencing `KittingModule` and `RetentionModule`
that it no longer imported. The API could not have compiled, and most of the
platform's modules would have silently stopped registering.

- Restored `app.module.ts` from the last good commit, then re-applied the
  intended cycle additions on top.
- Added a de-duplication pass over both the import declarations and the
  `@Module({ imports: [...] })` array, so the same module class can never be
  imported or registered twice (a concurrent worker had begun adding duplicate
  registrations, which would have produced `Duplicate identifier` errors).
- Verified every relative import target in `app.module.ts` now resolves to a
  real file. `customs-trade/customs.module` was the single missing target.

## 1. Customs & Global Trade Compliance (`/workspace/customs`, `api/v1/private/customs`)

**Backend** `backend/src/customs-trade/` — `customs.service.ts`,
`customs.controller.ts`, `customs.module.ts`.

The entities (`customs_declarations`, `customs_duty_assessments`,
`customs_hs_classifications`, `customs_screenings`,
`customs_origin_certificates`, `customs_events`) and the pure math core already
existed, but **no service, controller or module was ever written**, so
`app.module.ts` referenced a file that did not exist and none of the endpoints
existed at runtime.

Implemented:

- **Declarations**: server-generated `IMP-`/`EXP-YYYYMMDD-NNNN` numbers,
  incoterm-aware assessable valuation (freight and insurance are added only for
  Incoterms that do not already include them), and a strict forward-only
  lifecycle `draft → classified → assessed → screening → held → cleared`
  (`rejected` terminal; `cleared` and `rejected` admit no further moves).
- **Duty assessment**: `computeDuty` charges duty and anti-dumping on the
  assessable value, cess on duty, and tax on (assessable + duty + anti-dumping).
  A server-side de-minimis threshold (not a request field, so a caller cannot
  suppress duty by shrinking its invoice value) zeroes the charge below it. The
  assessment, declaration status and `submitted_at` are written in one
  transaction.
- **Restricted-party screening**: token-overlap scoring against a caller-supplied
  watchlist with legal-suffix stripping; `clear` / `review` / `blocked`
  dispositions. A `blocked` screening blocks clearance and an expired origin
  certificate does too.
- **Origin certificates**: issue/expiry window validation (expiry must be after
  issue), `valid` / `expiring` / `expired` / `not_issued` states, and an
  independent certificate-status endpoint.
- **Risk re-computation** from live classification, screening, origin and duty
  evidence, plus a CSV export and a summary with clearance rate, direction mix,
  screening queue and total duty payable.
- Every mutation writes an `AuditService` event and emits a webhook domain event
  after commit; every read and write is scoped to `req.user.organization_id`.

Migration: the pre-existing additive `20261218010000-CustomsTradeCompliance.ts`
already created these six tables with the correct constraints and
`IF NOT EXISTS` guards, so no duplicate migration was added.

## 2. Intercompany Billing & Transfer Pricing (`/workspace/intercompany-billing`, `api/v1/private/intercompany`)

A net-new subsystem. Previously there was no transfer-pricing, mirrored
intercompany transaction, settlement or consolidation capability anywhere in the
platform.

**Entities** (`backend/src/intercompany-billing/entities/`): `ic_agreements`,
`ic_price_rules`, `ic_transactions`, `ic_settlements`, `ic_eliminations`,
`ic_events`.

`ic-math.util.ts` (22 passing tests) implements:

- **Four transfer-pricing methods**: `cost_plus` (cost × (1 + markup)),
  `market_based`, `negotiated` (cost + negotiated uplift) and `resale_minus`
  (market × (1 − resale margin)). Each returns unit price, line cost, line
  price, tax, line total, margin amount, margin percentage and a `below_floor`
  flag. Non-finite and negative inputs are clamped rather than propagated.
- **Floor enforcement**: a quote below the configured floor is refused by the
  service, never silently accepted.
- **Profit elimination on consolidation**: only the unrealised share of the
  intercompany margin sitting in inventory is reversed
  (`margin × unrealised_pct`), with the percentage clamped to 0–100.
- **Settlement aggregation**, buyer/seller reference matching that reports
  `unmatched_reference` / `reference_mismatch` / `amount_mismatch` explicitly
  instead of guessing, inclusive period windows (correctly handling leap
  years), effectivity checks, and a roll-up that only counts
  confirmed-but-unsettled margin as outstanding.

**Workflows**: agreements with `draft → active → suspended → terminated`
(termination is refused while confirmed transactions are unsettled); per-SKU
price rules with `floor_price <= list_price` validation; transaction creation
that captures cost, price, margin and tax atomically and refuses out-of-window
dates; a **non-persisting quote endpoint** so a requester can price before
committing; `draft → confirmed → settled` with `disputed` and `cancelled`
side paths; period settlements that freeze totals and re-link every confirmed
transaction in one transaction; settlement `draft → confirmed → paid` with
payment refused while transactions are still disputed; eliminations allowed only
on settled transactions; a CSV export.

**Migration** `20261230030000-IntercompanyBilling.ts` — six additive tables
with tenant, uniqueness, status, quantity, order and window constraints.

**Frontend** `frontend/src/app/workspace/intercompany-billing/page.tsx`
(created by a parallel worker against the contract below) is wired to the
surface; the controller therefore exposes status transitions under both `PATCH`
and `PUT`, and `POST /transactions/quote` was added so the quote flow resolves.

## 3. Purchase Card Programme (`/workspace/pcard`, `api/v1/private/pcard`)

The entities and the pure math core (`pcard-math.util.ts`: card masking, MCC
classification, eight rule types, utilisation, statement roll-forward and match
rate) existed; **no service, controller or module was ever written**.

Implemented in `backend/src/pcard/pcard.service.ts` (a concurrent worker has
since taken ownership of these files and extended them):

- Programmes, masked-only card issuance (duplicate masked numbers rejected),
  card freeze/close with a closed card never reopened.
- Policy rules whose `config` is validated against its own `rule_type` — a
  `per_txn_cap` without a positive amount, a `category_cap` without caps or an
  `mcc_allowlist` without codes is refused rather than stored.
- Transaction import that evaluates every active rule (program-scoped plus
  org-wide) against period spend and a 24-hour velocity window. **Blocking hits
  refuse the write** so a policy-violating charge is never recorded; warning
  hits are stored alongside the transaction.
- Statement roll-forward from the ledger (voids excluded, credits separated),
  close, and reconciliation that computes a genuine match rate from
  PO/invoice/receipt linkage.

**Migration** `20261230020000-PurchaseCards.ts` — seven additive tables.
Full PANs are never stored or migrated.

## 4. Punchout & e-Procurement Catalogue Sessions (`/workspace/punchout`, `api/v1/private/punchout`)

A net-new subsystem: the platform had no buyer-side catalog punchout capability
at all.

**Entities** (`backend/src/punchout/entities/`): `punchout_endpoints`,
`punchout_sessions`, `punchout_basket_items`, `punchout_returns`,
`punchout_events`.

`punchout-math.util.ts` (18 passing tests) implements:

- **Session lifetime** with the TTL clamped to the supported 5–1440 minute
  range and an `expiring` band inside the last 10% of the window.
- **Basket totals** that clamp negatives and non-finite values, and a
  returnability gate (at least one priced, quantified line).
- **OCI (SAP) payload construction**: the fixed `NEW_ITEM-*` field set with
  `[n]` index suffixes only for multi-line baskets, URL-encoded body
  serialisation, and structural validation.
- **cXML `PunchOutOrderMessage` construction** with every interpolated value
  XML-escaped (the escape table is written with unicode escapes so the
  replacement strings cannot be confused with their search patterns), plus
  structural validation of the generated message.
- 256-bit FNV-1a helper for correlation entropy.

**Workflows**: endpoints with `draft → active → suspended` (suspension refused
while sessions are open) and an `https://` return-URL constraint; session
opening that **issues its own server-side correlation token and refuses a
caller-supplied one**; `open → browsing → returned` with `cancelled`/`expired`
side paths and no editing after a return; basket add/remove with a 200-line cap
and a same-price merge rule; return generation that builds the protocol payload
and marks the session returned atomically, refusing an invalid payload;
`draft → sent → acknowledged` with a `rejected` branch; and an expiry sweep.
Delivery to a buyer system is recorded as an explicit decision — **no HTTP call
is made from this module**, and no external delivery is claimed.

**Migration** `20261230040000-PunchoutSessions.ts` — five additive tables with
tenant, uniqueness, quantity, window and event constraints.

**Frontend** `frontend/src/app/workspace/punchout/page.tsx` — endpoints,
sessions (with live basket editing, browse, generate and cancel), returns (with
payload inspection, send and reject), the event timeline and the summary strip.
Sidebar entry and feature flag registered in `components/sidebar.tsx`.

## 5. Records retention migration backfill

The `records-retention` module (service, controller, module and pure math) was
complete but its migration file was missing, so PostgreSQL deployments had no
schema for the six `retention_*` tables. Added the additive, reversible
`20261230010000-RecordsRetention.ts` matching the entities exactly (category,
action, status and event-type checks; tenant and business-key uniqueness;
hold-count and run-count guards).

## Integration and verification

- `CustomsModule`, `RetentionModule`, `KittingModule`, `PcardModule`,
  `IntercompanyBillingModule` and `PunchoutModule` are all registered exactly
  once in `backend/src/app.module.ts`, and every relative import resolves.
- Fixed a second hard break in `webhooks/webhooks.service.ts`
  (`import { httpRequest } from 'node:http'` → `request as httpRequest`).
- **Scoped type-checks, all 0 errors**: `tsconfig.expansion-20261130{,-b,-c,-d,-e,-f}.json`
  cover customs, records-retention, p-card, intercompany, punchout and the four
  new migrations.
- **Jest**: 61 tests pass across `intercompany-billing` (22), `punchout` (18),
  `ar-collections` and `customs-trade` math suites.
- **Frontend**: `frontend/src/app/workspace/punchout/page.tsx` and
  `frontend/src/components/sidebar.tsx` report 0 errors under a full-project
  `tsc --noEmit`. The remaining 200+ KB of frontend errors all belong to
  pre-existing pages owned by a concurrent worker; they are outside this change
  set, and no whole-project green build is claimed.

## Known boundaries

- Customs de-minimis is a single server-side constant, not a per-commodity
  tariff; screening uses the caller-supplied watchlist rather than a live
  restricted-party service; clearance records the decision and does not file
  with a customs authority.
- Intercompany elimination reverses profit embedded in mirrored transactions; it
  does not reconcile against a consolidated trial balance or a general ledger.
  Legitimate-price benchmarking against external comparables is not performed.
- Punchout generates and stores protocol payloads locally. It does not
  authenticate with, call or publish to a buyer system, and no marketplace or
  Ariba network certification is claimed.
- P-card spend limits and velocity windows are evaluated from the local ledger
  only; card-network authorisation decisions are not hooked.
- No signed-in browser QA, load-test coverage or certification is claimed.