# Roles and Permissions

Authorisation is enforced server-side. The frontend mirrors the same rules only
to hide modules; it is never the authority.

Inbound Receiving uses explicit `inbound:read` / `inbound:write` scopes. Owners,
workspace admins and procurement managers record incoming commitments and receipts;
other workspace roles are read-only. PO-source selectors are restricted to writers.
Open incoming plans block item deactivation and incompatible terminal PO changes.
See [Inbound Receiving](inbound-receiving.md).

Stock Control is company-only. Keys have separate read/write/approve scopes.
Procurement managers record counts; owners/admins and approvers independently
review. A reviewer cannot approve counts they entered or submitted. See
[Stock Control](stock-control.md) for boundaries with existing adjustment APIs.

Operations Center is company-only. Workspace members share task visibility;
owners/admins/procurement managers manage all tasks and can read cross-module
exceptions and supplier scorecards. Other writable members edit tasks they created
or own as assignee. Viewers and finance viewers are read-only. Workspace API keys
need explicit `operations:read` / `operations:write` grants; existing keys are not
silently expanded. See [Operations Center](operations-center.md).

## Guard chain

Private routes use a combination of:

1. **JwtAuthGuard** — validates the bearer token or resolves the `x-api-key`.
2. **OrgScopeGuard** — pins the request to `user.organization_id`; a supplied
   `x-org-id` must match it.
3. **RolesGuard + @Roles(...)** — endpoint-level role requirement.
4. **API-key scope check** — the resolved key must own the scope mapped to the
   route (for example `quotes:write` for quote mutations).

Platform roles (`owner`, `super_admin`, and the `platform_*` roles) bypass the
organisation match where the endpoint is designed for cross-tenant operations.

## User roles

| Role | Scope |
| --- | --- |
| `owner` | platform owner; all platform and workspace capabilities |
| `super_admin` | legacy platform role kept for existing tokens; treated like owner |
| `platform_admin` | platform administration, organisations, catalog, plans |
| `platform_operations` | operations: verification, catalog, broadcasts, ecosystem |
| `platform_support` | user support, feedback, read-mostly admin access |
| `platform_finance` | payments, invoices, subscription reporting |
| `platform_auditor` | read-only audit, activity and compliance views |
| `platform_viewer` | read-only platform overview |
| `workspace_owner` | full control of one workspace |
| `org_admin` | full control of one workspace except platform actions |
| `procurement_manager` | catalogue, suppliers, inquiries, quotes, orders, inventory, shipments, documents, analytics |
| `approver` | read procurement plus approval decisions |
| `finance_viewer` | read-only quotes, purchase orders, payments and subscription |
| `product_designer` | catalogue/BOM authoring where enabled |
| `viewer` | read-only workspace access |

Admin console access is filtered by `frontend/src/lib/admin-access.ts`; the same
role-to-module map must stay in sync with backend `@Roles` decorators.

## Account kinds

An organisation is either a company or a personal account. The public identity
endpoint (`/public/orgs/:id/identity`) is the single source of truth.

**Personal accounts can:**
- discover products, categories and suppliers
- buy listed items directly from sellers
- send product inquiries and B2B sourcing requests as a buyer
- use the Product Ecosystem tab (listing connections + their sourcing requests);
  My Network, Invites Inbox and Discover Registry stay hidden because they need
  a company identity
- message partners, manage favourites, account profile and settings

**Personal accounts cannot:**
- create company-level connections or invites
- access procurement, quotes, approvals, purchase orders, payments, inventory,
  shipments, documents, analytics, audit, teams, API keys, subscription, or
  company verification

The module lists live in `frontend/src/lib/account-access.ts`
(`PERSONAL_NAV_HREFS` and `COMPANY_ONLY_PREFIXES`). The sidebar and the
`CompanyOnlyGate` read those lists, so adding a page to one without the other
causes the "page exists but access is denied" mismatch this project had with
`/workspace/connections`. When you add a module, update both lists and, if the
API is open to personal accounts, confirm the service layer allows it.

### Server-side enforcement

The API does not rely on the UI. `backend/src/auth/guards/personal-access.ts`
runs from `JwtAuthGuard` for every authenticated request (session and API key):

1. Resolve the organisation kind with the same rule as the public identity
   endpoint: personal org type, or a half-saved company profile, means personal;
   a complete profile means company.
2. A company workspace passes every route.
3. A personal workspace may only call the allowlisted personal modules. Every
   other route fails with `403` and the message "This module requires a
   completed company profile."
4. Platform roles and the platform owner are exempt.

Personal allowlist: auth, `/me/profile`, own `/orgs` profile save, public
catalogue and plans, subscription reads, inquiries and sourcing, product
connections, own connection reads (list/map/contacts), own user record, own
coordinates and nearby lookup, favourites, notifications, chat, feedback,
procurement quote/supplier reads used by the inquiry page, marketplace orders,
buyer shipping requests, disputes, geo, and public search. Everything else — seller
catalogue management, blueprints, approvals, purchase orders, inventory,
shipments, documents, analytics, audit, assistant, payments, teams, users, API
keys, company verification, company subscriptions and company connection
writes — is denied.

The kind is cached for 30 seconds and invalidated immediately when a company
profile is saved, so registering a company unlocks the modules without a
restart. `qa/suites/15-account-kind.mjs` asserts both sides of the boundary.

## Company status

| Status | Effect |
| --- | --- |
| `draft` | not discoverable |
| `pending_verification` | discoverable with pending badge; verification queue |
| `verified` | verified badge and trust signals |
| `suspended` / `blocked` / `deactivated` | excluded from public discovery and open-pool claiming |

Verification is a separate workflow: a company submits details and evidence,
platform staff approve or reject with a reason, and the decision is recorded in
the activity ledger with the acting person.

## API keys

- Workspace keys are created by workspace owners/admins and limited to workspace
  scopes.
- Platform keys are created in the admin console and limited to platform scopes.
- Keys are hashed at rest, shown once, support rotation, disable/enable and
  revoke.
- A key inherits a role template's scope set at creation; changing the template
  later does not widen an existing key.
- Key management endpoints always require a human bearer session, so a leaked
  key cannot mint or widen other keys.
- Verification review (`GET /verifications`, `GET /verifications/:id`,
  `POST /verifications/:id/review`) is **platform-only**. A workspace key is
  rejected with 403 even when it carries every workspace scope; use a
  platform-scoped key with `verifications:read` / `verifications:write`.
  Workspace integrations that only need their own organisation's status use
  `GET /me/profile/verification`.

## Data access rules

- Tenant data is always filtered by `organization_id`.
- Public endpoints exclude personal organisations and non-public products.
- Personal identities expose only display name, headline/role, department,
  city/country, organisation name, member-since date and verification state
  through the public identity endpoint. Email, phone and exact coordinates are
  never part of that projection.
- Anonymous company profiles never return the organisation's email, phone or
  exact coordinates. Registration may seed those fields from the owner's
  account, so they stay private; buyers contact the company through inquiries
  and chat.
- Every mutation is attributed to the acting user in the activity ledger.
