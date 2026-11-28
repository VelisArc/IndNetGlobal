# Frontend Route Map

Routes are served by one Next.js App Router build on both `indnet.in` and
`indnetglobal.com`. Canonical URLs resolve to the host that served the page;
`www` folds into its apex.

## Public pages

| Route | Purpose | Indexed |
| --- | --- | --- |
| `/` | homepage, discovery entry | yes |
| `/search` | product and supplier search; honours `?q=`, `?type=suppliers`, `?category=` | yes |
| `/categories` | category hub | yes |
| `/categories/[slug]` | category detail (404 for unknown slug) | yes |
| `/product/[id]` | product detail (404 for unknown id) | yes |
| `/supplier/[id]` | company profile (404 for unknown id) | yes |
| `/supplier-network` | how supplier discovery works | yes |
| `/procurement` | procurement workflow overview | yes |
| `/geo-commerce` | geo-commerce overview | yes |
| `/pricing` | plans, limits, FAQ | yes |
| `/about`, `/contact` | company information | yes |
| `/security`, `/privacy`, `/terms`, `/cookie-policy`, `/refund`, `/shipping` | policies | yes |
| `/api-integrations` | integration guide | yes |
| `/api-integrations.md` | plain-text integration guide | no (text) |
| `/person/[id]` | public member profile | yes |
| `/sitemap.xml`, `/robots.txt`, `/llms.txt` | discovery files | n/a |

## Auth and transactional pages

| Route | Purpose | Access |
| --- | --- | --- |
| `/login`, `/register`, `/forgot-password`, `/reset-password` | authentication and 3-step signup | public, noindex |
| `/verify-email`, `/verify-otp` | email/OTP verification | public, noindex |
| `/auth/callback` | OAuth callback landing | public, noindex |
| `/company-profile` | create/complete company profile | authenticated, noindex |
| `/sign/[token]` | e-signature public link | tokenised, noindex |
| `/track` | guest shipment tracking | public, noindex |
| `/product-route` | listing detail redirect helper | public, noindex |

## Workspace

Access is per account kind (see `docs/permissions.md`). Personal accounts see
only the personal modules; company-only routes render the upgrade gate and are
excluded from navigation.

| Route | Personal | Company |
| --- | --- | --- |
| `/workspace` | yes | yes |
| `/workspace/operations` | no | yes (tasks, exceptions, supplier performance) |
| `/workspace/stock-control` | no | yes (physical counts, review, replenishment) |
| `/workspace/inbound` | no | yes (incoming commitments, PO mapping, receipts, lots) |
| `/workspace/geo` | yes | yes |
| `/workspace/connections` | yes | yes |
| `/workspace/inquiries` | yes | yes |
| `/workspace/purchases` | yes | yes |
| `/workspace/chat` | yes | yes |
| `/workspace/notifications` | yes | yes |
| `/workspace/account` | yes | yes |
| `/workspace/favorites` | yes | yes |
| `/workspace/settings` | yes | yes |
| `/workspace/products` (+`/[id]`) | no | yes |
| `/workspace/suppliers` | no | yes |
| `/workspace/rfqs` | no | yes |
| `/workspace/quotes` | no | yes |
| `/workspace/approvals` | no | yes |
| `/workspace/orders` | no | yes |
| `/workspace/payments` | no | yes |
| `/workspace/disputes` | yes | yes |
| `/workspace/inventory` | no | yes |
| `/workspace/shipments` | no | yes |
| `/workspace/documents` | no | yes |
| `/workspace/analytics` | no | yes |
| `/workspace/audit` | no | yes |
| `/workspace/assistant` | no | yes |
| `/workspace/team` | no | yes |
| `/workspace/verification` | no | yes |
| `/workspace/reviews` | no | yes |
| `/workspace/subscriptions` | no | yes |
| `/workspace/api-keys` | no | yes |
| `/workspace/financial` | no | yes (invoices, payments, journal, budgets, accounts, banking, tax) |
| `/workspace/advanced-analytics` | no | yes (forecasting, cohorts, segmentation, optimization, attribution, anomalies) |
| `/workspace/srm` | no | yes (suppliers, scorecards, contracts, risks, qualifications, onboarding) |
| `/workspace/idp` | no | yes (document processing, models, datasets) |
| `/workspace/esg` | no | yes (assessments, carbon, credits, reports, benchmarking) |
| `/workspace/integrations` | no | yes (ERP/CRM/WMS connectors, webhooks, sync jobs, credentials) |

Notes:
- `/workspace/connections` contains My Network, Invites, **Product Ecosystem** and
  Discover Registry. Personal accounts only see the Product Ecosystem section
  (listing connections and their own sourcing requests); the other three tabs
  need a company profile and are hidden for personal accounts.
- `/workspace/inquiries` is the product inquiry thread view, available to both
  account kinds.
- All `/workspace/*` pages send `X-Robots-Tag: noindex, nofollow` and are
  disallowed in `robots.txt`.

## Admin console

`/admin/*` is a separate platform surface using the workspace shell. Access is
filtered by role in `src/lib/admin-access.ts`; every page is noindexed and
disallowed in `robots.txt`. Legacy `/workspace/admin` URLs 308-redirect to
`/admin`.

## Adding a route

1. Public page: add metadata with a relative `alternates.canonical`, add the path
   to `frontend/src/app/sitemap.ts`, and confirm it is not in `PRIVATE_PREFIXES`.
2. Private page: add the prefix to `src/middleware.ts` and `/robots.txt`.
3. Workspace module: update both `PERSONAL_NAV_HREFS` and
   `COMPANY_ONLY_PREFIXES` in `src/lib/account-access.ts` if access differs by
   account kind.
