# Admin Console — Feature Register (verified 2026-10-27)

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
| 6 | Payments ledger, status totals, full-page CSV export, ledger-recorded refunds | `GET /private/admin/payments`, `POST /private/admin/payments/:id/refund` | Available (provider capture is manual) |
| 7 | Analytics console — real quote counts, non-cancelled GMV, PO funnel, tenant mix | `GET /private/admin/analytics/platform` | Available |
| 8 | Monitoring — integrations, traffic, live 429/abuse counters, in-app delivery history | `GET /private/admin/monitoring`, `…/monitoring/abuse-summary`, `…/notifications/delivery-history` | Available |
| 9 | Broadcast composer — real audience resolution, in-app + SMTP dispatch, actual recipient counts | `GET/POST /private/admin/broadcasts`, `…/audience-count` | Partial (history is per-process) |
| 10 | Feature coverage register | `/admin/coverage` | Available |
| 11 | Search synonym management | `GET/DELETE /private/admin/synonyms` | Available |
| 12 | Feature flags switchboard | `GET/PATCH/POST /private/admin/feature-flags` | Partial (staged only; not enforced) |
| 13 | Chat moderation queue | `GET/PATCH /private/admin/chat-reports` | Partial (no reporter intake; in-memory) |
| 14 | Per-company subscription override | `POST /private/admin/organizations/:id/subscription-override` | API only (no console form) |

## Known limitations (truthful)

1. **Refunds** create a linked refund transaction and audit row and validate the
   remaining refundable amount. They do **not** call Razorpay/Stripe; finance
   records them as manual refunds. Auditor role can read payments but cannot
   refund.
2. **Feature flags** are stored in process memory, reset on deploy and are not yet
   read by feature code. The console labels them as staged configuration.
3. **Chat moderation** has no end-user reporter endpoint yet, so the queue is
   empty unless reports are created through the admin API. Message content stays
   end-to-end encrypted by design.
4. **Delivery history** covers persisted in-app notifications only. Push, SMS and
   webhook calls are passthrough with no delivery log.
5. **Broadcast history** is in memory and resets on restart; dispatch itself uses
   the resolved audience and supports in-app/email channels.
6. **CSV export** covers ecosystem connections and payments. Organizations, users,
   teams and audit logs do not export yet.
7. **Schema migrations** do not create every entity table; production relies on
   `SchemaBootstrapService` (`DB_BOOTSTRAP_SCHEMA`) to reconcile missing tables and
   columns at boot. Keep that flag enabled until migrations are regenerated.

## Verification (2026-10-27)

| Check | Result |
| --- | --- |
| Backend TypeScript build | PASS |
| Frontend TypeScript check | PASS |
| Frontend production build | PASS |
| Backend Jest | PASS — 38 tests / 7 suites |
| Route contract audit | 0 missing endpoints, 0 verb mismatches |
| Public smoke | 22 routes, 0 server errors |
| Authenticated smoke | 131 routes, 0 5xx, 0 401/404 |
| Ecosystem end-to-end | 25/25 checks |
| Admin end-to-end | 29/29 checks |
