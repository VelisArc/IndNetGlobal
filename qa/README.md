# IndNetGlobal API QA suite

Black-box API testing for the live workspace and platform surfaces. The suite
uses scoped API keys, creates clearly marked fixtures, and cleans them up via
the API plus a generated SQL file for resources that have no DELETE endpoint.

## Safety

- Credentials live in `.qa.env` at the repo root. That file is **untracked**
  (see `.gitignore`) and must never be committed.
- Reports are written to `qa/reports/` and are also ignored.
- Every fixture name starts with the run marker (`QA-…`), and every cleanup
  statement is scoped to ids created by the run. Nothing is deleted by name
  alone.
- When `QA_SSH_HOST` and `QA_SSH_KEY` are set, the runner applies
  `cleanup.sql` immediately after the run, so a pass leaves no QA rows in
  production. Use `--no-cleanup` to keep rows for debugging.
- The route sweep only issues GET requests. Mutations are limited to the
  workflow suites.

## Configuration

Create `.qa.env`:

```dotenv
QA_API_BASE=https://api.indnet.in/api/v1
QA_API_KEY=indnet_workspace_...          # workspace owner/admin key
QA_ORG_ID=<workspace organization uuid>
QA_USER_EMAIL=<workspace owner email>

# Optional: second workspace used as the supplier side of inquiry/quote flows
QA_SUPPLIER_API_KEY=indnet_workspace_...
QA_SUPPLIER_ORG_ID=<supplier organization uuid>
QA_SUPPLIER_EMAIL=<supplier owner email>

# Optional: unlocks the platform/admin suite
QA_PLATFORM_API_KEY=indnet_platform_...

# Optional short-lived bearer sessions for human-only API key management
QA_WORKSPACE_TOKEN=
QA_SUPPLIER_TOKEN=
QA_PLATFORM_TOKEN=

# Optional: database access so the runner applies cleanup.sql automatically
QA_SSH_HOST=ubuntu@<vm-ip>
QA_SSH_KEY=/absolute/path/to/oci_a1   # absolute path; `~` is not expanded
QA_DB_NAME=indnetglobal

# Optional: skip the 10 MB upload probe on slow links
QA_SKIP_SLOW=true
```

Environment variables override `.qa.env`, so CI can inject them instead.
Key management requires a bearer session. Without the corresponding token,
the QA runner skips key lifecycle operations and still checks that integration
keys cannot manage credentials. Supply tokens only through the ignored local
configuration or a secret environment variable.

## Run

```bash
node qa/run.mjs                   # all suites, then apply cleanup over SSH
node qa/run.mjs --suite=03        # one module
node qa/run.mjs --no-cleanup      # leave fixtures behind for debugging
```

Exit code is `0` when no test fails and cleanup succeeded. Each run writes:

- `qa/reports/<timestamp>/REPORT.md`
- `qa/reports/<timestamp>/results.json`
- `qa/reports/<timestamp>/cleanup.sql`
- `qa/reports/latest.json`

The runner resolves the QA workspace's account kind (personal or company) from
`/public/orgs/:id/identity` before testing. Company-only suites are skipped for
a personal workspace, because the API now denies those modules with `403`; the
account-kind suite verifies the allowlist and the denial. Run the company
suites with `QA_API_KEY` pointing at a company workspace (for example
`QA_SUPPLIER_API_KEY` promoted to `QA_API_KEY`).

For full coverage, run the suite twice with the two company keys swapped so
each workspace is exercised as the primary account and as the supplier side:
swap `QA_API_KEY`/`QA_ORG_ID`/`QA_USER_EMAIL` with the matching
`QA_SUPPLIER_*` values in `.qa.env`, run, then swap them back. Both runs should
produce the same pass count.

## Suites

| Suite | Coverage |
| --- | --- |
| `00-preflight` | health, identity, key authentication, anonymous rejection |
| `01-api-keys` | every template creates a key, scope isolation, secret-free list, rotate, disable/enable, revoke |
| `02-route-sweep` | every authenticated/public GET in `scripts/backend-routes.json` |
| `03-catalog` | categories, products, images, duplicates, public visibility, favourites |
| `04-procurement` | inquiry → supplier reply → quote → accept → PO → approval → close, budgets |
| `05-inventory` | warehouses, items, movements, adjustments, lots, reservations, transfers, reports |
| `06-shipments` | carriers, shipment, tracking, container, customs, rates |
| `07-documents` | upload, download, versions, scan, watermark, compliance checklist |
| `08-chat` | DM, send/edit/search, reactions, receipts, typing, uploads, pins, reports |
| `09-insights` | analytics, saved reports/dashboards, audit, assistant, notifications, subscription |
| `10-account` | users, teams, preferences, coordinates, connections |
| `11-misc` | search, geo, feedback, discovery, payment reads |
| `12-negative` | validation, tenant isolation, upload type rejection |
| `13-platform` | all 44 admin GETs, organization/user dossiers, org patch + audit trail, team rename, catalog/feedback/chat moderation, plans CRUD, geo entity CRUD, synonym publish/delete, connection moderation, write validation, platform key lifecycle (needs `QA_PLATFORM_API_KEY`) |
| `14-surfaces` | every workspace page's API surface: dashboards, profile records, payment terms/invoices/payments, search, geo saved searches, supplier network, subscriptions and the full connection lifecycle |
| `15-account-kind` | personal allowlist reads return 200, company modules and writes return 403, and a company workspace stays fully reachable |

## Cleanup

`cleanup.sql` is generated from the fixtures that could not be deleted through
the API. When the SSH variables above are configured the runner applies it
automatically at the end of the run; otherwise apply it manually:

```bash
ssh -i /absolute/path/to/oci_a1 ubuntu@<vm-ip> \
  "sudo -u postgres psql -d indnetglobal -v ON_ERROR_STOP=1 -q" \
  < qa/reports/<timestamp>/cleanup.sql
```

The script runs in one transaction and only touches ids from that run.

## Adding coverage

1. Add a `suites/NN-name.mjs` module exporting `{ id, title, run(ctx) }`.
2. Use `ctx.ws`, `ctx.supplier` or `ctx.platform` clients.
3. Call `ctx.test(name, fn)`, `ctx.expectStatus(res, expected)`,
   `ctx.dbRow(table, id)` for non-deletable rows, and `ctx.cleanup(name, fn)`
   for API deletions.
4. Register the suite in `qa/run.mjs`.

## Known gaps at the time of writing

- Large uploads (10 MB) are skipped on slow links via `QA_SKIP_SLOW`.
- Destructive platform operations (broadcast send, refunds against real
  captured payments, feature-flag reset/toggle, subscription overrides,
  platform-team invitation sends) are not executed against production; only
  reachability and input validation are covered.
- `/verifications` and connection contact lookup stay outside the workspace
  key's scopes by design; they are reported as warnings, not failures.
- A personal QA workspace skips the company workflow suites (`01`, `03`–`12`,
  `14`) and the admin team test; the 403s reported by the route sweep for those
  modules are the enforced boundary, not defects.
- The connection suite temporarily changes the QA tenant type to `Buyer`
  (personal accounts cannot connect) and restores it in cleanup.
