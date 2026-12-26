# Admin Console — Feature Register (verified 2026-10-28)

Canonical domain: `indnet.in`. The console lives at `/admin`, reuses the workspace
shell, and every page is reachable only for the platform roles listed in
`frontend/src/lib/admin-access.ts` and `backend/src/admin/platform-team.constants.ts`.

Owner decisions that remain in force:

- Access is **role-based**, not super-admin-only. Owner, platform admin,
  operations, support, finance, auditor and read-only viewer each see a scoped
  console.
- Admin impersonation is intentionally excluded. Audited read-only dossiers are
  the supported monitoring path.
- Admin mutations require the two-step confirmation provider.

## Operational modules

| # | Feature | Route / API | Status |
|---|---------|-------------|--------|
| 1 | Company 360 dossier (identity, team, ecosystem, commerce, billing, documents, activity, sessions) | `GET /private/admin/organizations/:id/dossier` | Available |
| 2 | User dossier (profile, org/team, sessions, audit) | `GET /private/admin/users/:id/dossier` | Available |
| 3 | Governance actions (verify, reject, suspend, block, activate) with role gating | `PATCH /private/admin/organizations/:id`, `…/users/:id` | Available |
| 4 | Platform team and customer team management | `GET/PATCH/POST/DELETE /private/admin/teams…`, `…/platform-team…` | Available |
| 5 | Ecosystem network moderation — filter, bulk status, dossier, delete, full-page CSV export | `GET/PATCH/POST/DELETE /private/admin/connections…` | Available |
| 6 | Payments ledger, status totals, full-page CSV export, provider-aware refunds | `GET /private/admin/payments`, `POST /private/admin/payments/:id/refund` | Available (Razorpay refund API when a captured gateway order matches; manual ledger otherwise) |
| 7 | Analytics console — real quote counts, non-cancelled GMV, PO funnel, tenant mix | `GET /private/admin/analytics/platform` | Available |
| 8 | Monitoring — integrations, traffic, live 429/abuse counters, all-channel delivery history | `GET /private/admin/monitoring`, `…/monitoring/abuse-summary`, `…/notifications/delivery-history` | Available |
| 9 | Broadcast composer — real audience resolution, in-app + SMTP dispatch, actual recipient counts | `GET/POST /private/admin/broadcasts`, `…/audience-count` | Available (history persisted in `platform_broadcasts`) |
| 10 | Feature coverage register | `/admin/coverage` | Available |
| 11 | Search synonym management | `GET/DELETE /private/admin/synonyms` | Available |
| 12 | Feature flags switchboard — DB-persisted and enforced | `GET/PATCH/POST /private/admin/feature-flags` | Available (advisory flags are labelled) |
| 13 | Chat moderation queue — partner report intake + persistence | `POST /private/chat/conversations/:id/report`, `GET/PATCH /private/admin/chat-reports` | Available |
| 14 | Per-company subscription override | `POST /private/admin/organizations/:id/subscription-override` | Available (Billing-tab form; manual grant survives entitlement normalisation) |

## Known limitations (truthful)

1. **Refunds** validate the remaining refundable balance and write a linked ledger
   row. When the payment reference matches a captured gateway order, the provider
   refund API (Razorpay) is called first; a provider rejection aborts before any
   ledger write. Non-gateway payments remain manual ledger entries for finance to
   settle. Auditor role can read payments but cannot refund.
2. **Feature flags** are persisted in `platform_feature_flags` and cached for 15
   seconds per instance. Enforced flags gate registration, email-verification
   login, direct messaging, RFQ blueprints, geo radius search, the AI assistant and
   maintenance mode. Automatic PO generation is opt-in and uses the purchase
   order approval workflow. See [procurement consistency](procurement-consistency.md).
3. **Chat moderation** accepts partner reports from the chat header; reports are
   stored in `chat_reports` with reporter/reported organisation, conversation,
   optional message id, reason and details. Duplicate pending reports are rejected.
   Message content stays end-to-end encrypted by design.
4. **Delivery history** is an append-only `notification_delivery_logs` table: every
   in-app, email, SMS and push attempt records sent/failed/skipped with provider,
   recipient, provider message id and error reason. History survives restarts.
5. **Broadcast history** is persisted in `platform_broadcasts` before dispatch,
   so it survives restarts and failed mail chunks; the in-app fan-out is
   chunked and best-effort per chunk.
6. **CSV export** covers ecosystem connections, payments, organizations, users,
   teams and the audit log (10,000-row guard, formula-injection safe).
7. **Chat attachments** keep their original UTF-8 filenames end to end
   (latin1 multipart decoding fixed for chat, documents and product images),
   legacy rows are repaired on read, and downloads use an authenticated
   endpoint with RFC 5987 filenames instead of the UUID on disk.
8. **Schema lifecycle**: the `BaselineEntitySchema` migration creates every mapped
   entity table (verified: 100 tables on an empty database) and is idempotent.
   `DB_MIGRATIONS_RUN=true` is sufficient for a fresh database;
   `SchemaBootstrapService` remains an additive runtime safety net. Frontend CI
   builds run through `scripts/with-heap.mjs`, which raises the Node heap to 4 GB
   so `npm run build` no longer OOMs without extra environment flags.

## Verification (2026-10-28)

| Check | Result |
| --- | --- |
| Backend TypeScript build | PASS |
| Frontend TypeScript check | PASS |
| Frontend production build (`npm run build`) | PASS without external NODE_OPTIONS |
| Backend Jest | PASS — 41 tests / 7 suites |
| Route contract audit | 0 missing endpoints, 0 verb mismatches |
| Public smoke | 22 routes, 0 server errors |
| Authenticated smoke | 131 routes, 0 5xx, 0 401/404 |
| Ecosystem end-to-end | 25/25 checks |
| Admin end-to-end | 29/29 checks |
| New features end-to-end (flags, reports, delivery logs, refunds) | 40/40 checks |
| Baseline migration on empty DB | 100/100 tables, second pass 0 drift |

## Verification (2026-10-29 sweep)

| Check | Result |
| --- | --- |
| Backend Jest | PASS — 49 tests / 8 suites |
| Malformed GET fuzz (invalid ids, bad dates, hostile query keys) | 230 routes, 0 5xx |
| Chat attachment pipeline | 17/17 (UTF-8 round trip, byte-perfect download, legacy repair, disguised payload rejection) |
| Portability & entitlement sweep | 21/21 (assistant/geo SQL, carrier window, aging date, lot dates, plan-override survival, query flattening) |
| Regression harness | 20/20 |
| Round-2 feature checks | 23/23 |
| Public / authenticated smoke | 22 routes / 134 routes, 0 server errors |
