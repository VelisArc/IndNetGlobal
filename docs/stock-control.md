# Stock Control

## Balance diagnostics

The stock control workspace can run a read-only, paginated check of inventory
availability and open receiving commitments. It flags available quantities that
do not equal on-hand less reserved, reservations exceeding on-hand, and tracked
incoming quantities exceeding the recorded on-order balance.

`GET /api/v1/private/inventory-control/balance-diagnostics?page=1` uses the
existing stock-control read permissions and workspace isolation. Results contain
up to 25 items per page. The timestamp records when the check completed.
An on-order surplus is not treated as an error because legacy or manually
recorded incoming stock may exist outside the receiving plans. The check does
not modify balances or establish that all historical stock is reconciled.

Company workspaces use `/workspace/stock-control` for reviewed physical stocktaking
and recorded-demand replenishment planning. Inventory and Operations Center link
to this workflow; the previous Operations features remain available.

## Physical stocktaking

1. Select an active warehouse and all active items, or a specific item scope
   (maximum 500). The system records quantities and inventory versions.
2. Enter physical on-hand quantities and count notes. The worksheet hides expected
   quantities while counting; this is a worksheet behavior, not a restriction on
   other authorized inventory screens. Quantities support four decimal places.
3. Submit every scoped count. Stock remains unchanged. A changed item version
   blocks submission; refresh affected snapshots and physically recount them.
4. An authorized reviewer who neither entered nor submitted the counts approves
   or rejects them with a reason. Submitted/reviewed worksheets show variances.
5. Approval verifies item versions again and reconciles stock, movement records,
   one adjustment record and session history in a single transaction. Counts below
   reserved quantities are rejected, rather than silently reducing reservations.
   Repeating an approved request does not apply changes again.
6. Reject, reopen and correct disputed or stale counts. Snapshot refresh clears
   the affected physical counts. Cancelled sessions leave stock untouched.

This workflow is an additional reviewed path. Existing authorized direct stock
adjustment and immediate cycle-count APIs retain their existing behavior; this
release does not claim an organization-wide ban on direct adjustments.

Repository entity saves now compare inventory versions under a transaction lock.
This closes TypeORM's `VersionColumn` gap: incrementing a version alone did not
prevent an older movement/reservation writer overwriting a newer stock balance.
Conditional QueryBuilder reconciliation uses its own expected-version predicate.

## Replenishment planning

The planner uses only completed `out` movements in the selected history window.
Daily issue rate = recorded issues / window days. Transfers, adjustments, damage
and reservations are excluded. No external or synthetic demand data is used.

- Inventory position = available quantity + recorded quantity on order.
- Reorder threshold = greater of configured reorder point and daily issue rate
  multiplied by supplier lead days plus safety days.
- Target = greater of threshold and daily issue rate multiplied by target days.
- When position is at/below threshold, suggested quantity = greater of configured
  reorder quantity, target minus position, and zero; rounded up to four decimals.
- Coverage uses available quantity only. Without recorded issues, coverage is
  unknown; configured reorder points/quantities still apply.

Suggestions are planning aids. Incoming arrival dates and future demand are not
predicted. Quantities across different SKUs/units and monetary currencies are not
summed. Planner exports explicitly cover the displayed page.

Variance and replenishment follow-ups create linked Operations tasks with unique
source keys. Repeated clicks open the existing task. Reopen completed follow-ups
when further work is needed. Worksheet exports share the safe CSV utility used by
Operations Center, including spreadsheet formula-injection protection.

## API and permissions

Base: `/api/v1/private/inventory-control`. Personal accounts are denied.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/warehouses`, `/summary` | Available warehouses and session counts |
| GET | `/plan` | Paginated demand/coverage/replenishment calculations |
| POST | `/plan/:id/follow-up` | Recalculate an item and create a linked task |
| GET / POST | `/counts` | Paginated sessions / create a scoped worksheet |
| GET | `/counts/:id` | Worksheet, variances and current action permissions |
| PATCH | `/counts/:id/lines` | Save up to 100 physical counts with session version |
| POST | `/counts/:id/rebase` | Refresh selected snapshots and clear counts |
| POST | `/counts/:id/submit` | Submit a complete, stable worksheet |
| POST | `/counts/:id/apply`, `/counts/:id/reject` | Independent review |
| POST | `/counts/:id/reopen`, `/counts/:id/cancel` | Correct or cancel |
| POST | `/counts/:id/follow-up` | Create an Operations variance investigation |
| GET | `/counts/:id/events` | Paginated immutable history |

Keys need explicit `stock-control:read`, `stock-control:write` and/or
`stock-control:approve` grants. Existing keys are not expanded. Managers can count
but cannot review unless they independently hold a reviewer role. Owners/admins
and approvers may review; no role bypasses the independent-counter rule.
Viewers, finance viewers and designers are read-only.

`StockControl20261113170000` adds three tables and supporting indexes. No existing
stock data is backfilled or adjusted during migration. The default integration
check (`cd backend && npm run test:stock-control`) uses in-memory SQLite. Optional
PostgreSQL mode (`STOCK_CONTROL_TEST_POSTGRES=true`, with an explicit
`STOCK_CONTROL_TEST_ENV_FILE`) verifies the migration and workflow in a randomly
named isolated schema that is dropped afterward. It does not access application
tenant records.
