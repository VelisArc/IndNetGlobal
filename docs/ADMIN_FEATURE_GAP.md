# Admin Console — Complete Feature List & Gap Status

Canonical domain: `indnet.in`. Console lives at `/admin` (super_admin only),
reuses the exact workspace shell (sidebar + header), and speaks the same
design language as the workspace pages (square tiles, soft colour chips on
white, gradient avatars).

## Now available (added in this hardening pass)

| # | Feature | Route / API |
|---|---------|-------------|
| 1 | **Complete company view (dossier)** — click any organization row, opens `/admin/organizations/[id]` (new tab on click) | `GET /api/v1/private/admin/organizations/:id/dossier` |
| 2 | Company 360 tabs: Overview stats, full Business Identity (tax/registration IDs, coordinates, addresses, associated sites, contacts, certifications, company documents, specializations/capabilities, masked bank profile), Team (teams + members), Ecosystem connections, Commerce (products, inquiries, purchase orders, shipments, inventory), Billing (subscription/limits/usage/invoices/transactions with full-ledger totals), Documents, Activity (audit trail), Sessions (device monitoring) | same dossier endpoint |
| 3 | **Complete user view** — click any user row, opens `/admin/users/[id]` with profile, org/team link, active sessions, audit activity | `GET /api/v1/private/admin/users/:id/dossier` |
| 4 | One-click governance actions from the dossier header: Verify, Reject, Suspend, Block, Activate (org) and Activate/Suspend/Deactivate (user), all audit-logged | `PATCH …/organizations/:id`, `PATCH …/users/:id` |
| 5 | **Platform team management** — all teams across all companies, member counts, org drill-through, admin edit (name/description/active), invite by email, pending invite list and revoke | `GET/PATCH/POST/DELETE /api/v1/private/admin/teams/:id/...` |
| 6 | **Ecosystem network moderation** — every org↔org connection, filters by status/name, accept/reject/reopen as admin, both companies drill-through | `GET/PATCH /api/v1/private/admin/connections(/:id)` |
| 7 | **Payments monitoring** — platform-wide transaction ledger with per-status money totals, org/method/status filters, org drill-through | `GET /api/v1/private/admin/payments` |
| 8 | Design upgrade: admin-ui kit (`IconTile`, `ToneChip`, `AdminSectionCard`, `StatCard tone`, gradient avatars) matches workspace quality on every console page | — |
| 9 | Sidebar admin nav now lists Team Management, Ecosystem and Payments under Platform | — |
| 10 | Feature Coverage page lists known missing and partial admin functions, directly in the admin sidebar | `/admin/coverage` |
| 11 | Static company/user dossier entry routes keep new-tab clicks inside the admin shell on static asset hosts | `/admin/organizations/view?id=…`, `/admin/users/view?id=…` |

## Still missing / deliberately out of console scope

| # | Feature | Notes |
|---|---------|-------|
| 1 | Chat realtime moderation (admin view of reported conversations) | E2EE design means the admin cannot read message plaintext by design |
| 2 | Refund capture/dispute UI for Stripe/PayPal providers | providers exist in payment-gateway service but keys are unset; Razorpay-only today |
| 3 | Push/SMS/Webhook delivery logs | `PUSH_WEBHOOK_URL`/`SMS_WEBHOOK_URL` are passthrough; no delivery history table yet |
| 4 | Bulk CSV export of org/user/payment lists | lists are paginated APIs; export would be a thin `?format=csv` addition |
| 5 | Admin-impersonation ("view as company") | intentionally NOT built — security-sensitive; audit trail + read-only dossiers are the supported monitoring path |
| 6 | Feature-flag editor | `platform.ts` flags are deploy-time, not DB-backed |
| 7 | Rate-limit / abuse dashboard | metrics exist (`/metrics`), no aggregated console view yet |
| 8 | Plan/subscription manual override per org | plans page edits plan definitions; per-org plan changes happen from the org's own billing flow |
| 9 | Notification broadcast to all orgs | backend digest/broadcast APIs exist (`notification.controller.ts`) but no console UI |
| 10 | Analytics console (13 unused analytics endpoints) | available under `/private/analytics/*`; not surfaced in `/admin` yet |

## Verification
- `GET /admin/organizations/:id/dossier` aggregates company identity and platform records in one request; every drill-through link (`members → user dossier`, `connections → counterparty dossier`, `payments → org`) keeps the two-way company graph navigable.
- All new endpoints are `super_admin`-guarded by the controller-level guard stack.
