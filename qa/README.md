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

# Optional: database access for the generated cleanup.sql
QA_SSH_HOST=ubuntu@<vm-ip>
QA_SSH_KEY=~/.ssh/oci_a1
QA_DB_NAME=indnetglobal

# Optional: skip the 10 MB upload probe on slow links
QA_SKIP_SLOW=true
```

Environment variables override `.qa.env`, so CI can inject them instead.

## Run

```bash
node qa/run.mjs                # all suites
node qa/run.mjs --suite=03     # one module
```

Exit code is `0` when no test fails. Each run writes:

- `qa/reports/<timestamp>/REPORT.md`
- `qa/reports/<timestamp>/results.json`
- `qa/reports/<timestamp>/cleanup.sql`
- `qa/reports/latest.json`

## Suites

| Suite | Coverage |
| --- | --- |
| `00-preflight` | health, identity, key authentication, anonymous rejection |
| `01-api-keys` | templates, create, scope isolation, rotate, disable/enable, revoke |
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
| `13-platform` | admin read surfaces and platform key scopes (needs `QA_PLATFORM_API_KEY`) |

## Cleanup

`cleanup.sql` is generated from the fixtures that could not be deleted through
the API. Apply it once testing is finished:

```bash
ssh -i ~/.ssh/oci_a1 ubuntu@<vm-ip> \
  "sudo -u postgres psql -d indnetglobal -v ON_ERROR_STOP=1 -f -" \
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

- Workspace API keys cannot call `/private/search*`, `/private/carriers` or
  `/private/incoterms`; the scope map has no entry for those paths.
- Session-security endpoints under `/auth/*` and `/api/v1/verifications`
  intentionally reject API-key callers.
- Admin coverage is gated on a platform key.
