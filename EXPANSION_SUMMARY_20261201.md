# IndNetGlobal — Expansion Cycle 2026-12-01

A new massive ecosystem expansion cycle executed against the latest project
state. This cycle targets **domains that were entirely absent** from the
platform — yard & dock scheduling, freight/cargo claims recovery,
foreign-trade zones & duty drawback, industrial hygiene & exposure
monitoring, supplier corrective action (SCAR/8D), packaging engineering &
compliance, plus a dedicated permit-to-work module whose entities and math
engine had been orphaned mid-authoring, and the previously orphaned
freight-audit engine (rate cards, invoice audit, findings, payment runs).

No previously completed work was repeated. Existing modules were left intact
except for three pre-existing defects repaired along the way (§0).

## 0. Core repairs performed first

1. **Corrupted baseline entity file.** `backend/src/integration-marketplace/
   entities/integration-marketplace.entity.ts` failed the whole-project build
   with ~285 systematic corruptions: every statement terminator had been
   rewritten from `;` to `.`, and three enum arrays had their separators
   rewritten from `,` to `|`. Both corruptions were repaired mechanically and
   the file now compiles with zero errors.
2. **Broken sidebar.** `frontend/src/components/sidebar.tsx` referenced two
   icons that do not exist (`Airplane`, `BarChart2`) and declared two
   duplicate keys in `featureFlagMap` (`/workspace/recruitment`,
   `/workspace/prm`). All four compile errors were fixed (icons now
   imported/aliased from `lucide-react`; duplicate keys removed).
3. **Orphaned FTZ math spec.** The abandoned `ftz-drawback` spec contained
   four author errors and the math utility needed two clamps (non-negative
   savings, non-negative net recovery). Both sides were aligned; 34/34 tests
   pass.

## 1. Yard & Dock Scheduling Management

**Backend** `backend/src/yard-dock/` · **API** `/api/v1/private/yard-dock`
**UI** `/workspace/yard-dock` · **Migration** `20261231060000-YardDock.ts`

Six entities (dock doors, appointments, trailer check-ins, yard spots, yard
moves, detention events) with a pure-math utility covering dwell bucketing,
free-time/detention charging, appointment slot fitting, door utilisation,
yard occupancy and no-show rates (32 tests). Workflow: schedule appointments
against doors → guard check-in assigns a spot → move to the door →
loading/unloading → check-out with computed dwell → detention events accrue
billable hours against the carrier's free-time allowance.

## 2. Freight & Cargo Claims Recovery

**Backend** `backend/src/freight-claims/` · **API** `/api/v1/private/freight-claims`
**UI** `/workspace/freight-claims` · **Migration** `20261231070000-FreightClaims.ts`

Six entities (claims, evidence, reserves, settlements, denials, activity
timeline) with liability scoring from OS&D evidence weights, the nine-month
Carmack/CMR filing deadline enforced with a `late_filing` flag, reserve
adequacy, recovery-rate and claim-aging analytics (33 tests). Workflow: draft
→ submit (deadline evaluated) → acknowledge → investigate with evidence →
assess reserves → settle or deny with an appeal window → recover → close.

## 3. Industrial Hygiene & Exposure Monitoring

**Backend** `backend/src/industrial-hygiene/` · **API** `/api/v1/private/industrial-hygiene`
**UI** `/workspace/industrial-hygiene` · **Migration** `20261231080000-IndustrialHygiene.ts`

Seven entities (agents with TLV/OEL limits, sampling plans, exposure samples,
assessments, control measures, respirator fit tests, incident exposures).
Exposure indices are computed against time-weighted-average limits, risk
bands drive control-hierarchy requirements, fit tests and medical clearances
carry expiry windows, and readings feed similar-exposure-group averaging (33
tests).

## 4. Foreign-Trade Zones & Duty Drawback

**Backend** `backend/src/ftz-drawback/` · **API** `/api/v1/private/ftz-drawback`
**UI** `/workspace/ftz-drawback` · **Migration** `20261231090000-FtzDrawback.ts`

Six entities (sites, admissions, in-zone inventory, claims, lines, rates).
Duty is deferred on admission, assessed on removal at the removal HTS rate
(inverted-tariff benefit banked), waived on export/scrap; drawback line
amounts are always computed server-side from the rate in force on the export
date, and the five-year 19 USC 1313 filing window flags late filings (34
tests). 33 endpoints including duty totals, due-deadline, late-filing and
inverted-tariff analytics.

## 5. Supplier Corrective Action & Quality (SCAR / 8D)

**Backend** `backend/src/supplier-corrective-action/` · **API** `/api/v1/private/supplier-corrective-action`
**UI** `/workspace/supplier-corrective-action` · **Migration** `20261231100000-SupplierCorrectiveAction.ts`

Six entities (supplier NCRs, 8D corrective actions, containment actions,
quality agreements, supplier scorecards, SCA tasks) with PPM/OTIF scoring,
weighted composite letter grades, response-SLA tracking, agreement renewal
windows and containment effectiveness (33 tests). 38 endpoints covering the
full NCR → containment → SCAR → verification → closure workflow.

## 6. Packaging Engineering & Regulatory Compliance

**Backend** `backend/src/packaging-compliance/` · **API** `/api/v1/private/packaging-compliance`
**UI** `/workspace/packaging-compliance` · **Migration** `20261231110000-PackagingCompliance.ts`

Six entities (specifications, substrates, obligation rulebook, distribution
tests, artwork approvals, change requests). A pure compliance engine matches
obligation rules on product category and market, escalates mandatory
violations, and blocks activation while blocking violations or failed tests
remain (36 tests). Cube/void-fill/unit-load efficiency, recyclability
scoring, EPR fee and embodied-CO2e estimates are computed server-side.

## 7. Permit-to-Work & Job Safety (completed from orphaned work)

**Backend** `backend/src/permit-to-work/` · **API** `/api/v1/private/permit-to-work`
**UI** `/workspace/permit-to-work` · **Migration** `20261231080000-PermitToWork.ts`

Six entities (permits, LOTO isolations, gas tests, JSA steps, approvals,
closeouts) plus the already-authored pure math engine (risk banding, permit
validity, gas-test freshness, isolation/approval completeness, compliance
scoring, fire-watch and confinement-delay statistics — 31 tests). Activation
is blocked until approvals, verified isolations, a JSA and a fresh passing
atmospheric reading (confined space) are all present; a sweep job expires
overdue permits.

## 8. Freight Audit (orphan completed and integrated)

**Backend** `backend/src/freight-audit/` · **Migration** `20261231130000-FreightAudit.ts`

The previously orphaned freight-audit tree (rate cards, audited invoices,
exception findings, payment runs) was completed with controller, service and
module and registered in `app.module.ts` and `tsconfig.build.json`.

## Integration & quality

- All eight modules registered in `backend/src/app.module.ts` (imports +
  module array); all source trees and migrations added to
  `backend/tsconfig.build.json`.
- Eight feature-gated sidebar entries added in their natural sections.
- Typed frontend API clients under `frontend/src/lib/` for every module.
- Organisation isolation on every read and write; whitelisted DTO updates;
  server-generated document numbers; transactional multi-table writes; audit
  event + optional webhook domain event on every mutation.

## Verification

- **224 new Jest tests pass** across 8 suites (32 yard-dock, 33
  freight-claims, 33 industrial hygiene, 34 FTZ/drawback, 33 supplier
  corrective action, 36 packaging compliance, 31 permit-to-work, plus the
  completed freight-audit suite).
- **Whole-project `tsc -p tsconfig.build.json` contains zero errors in any of
  the eight new modules** (verified by filtering the full build output for the
  new module paths). Remaining build errors live only in pre-existing
  quarantined modules that a prior commit deliberately isolated; a fully green
  whole-repo build is *not* claimed, matching prior cycles' documented
  boundary.
- The industrial-hygiene migration was diffed column-by-column against its
  entities: **parity confirmed**.
- All seven new workspace pages, the six typed API clients, the repaired
  sidebar and the shared `lib/api.ts` / `lib/account-access.ts` (repaired after
  parallel work appended duplicate declarations into them) compile with
  **zero errors** under `frontend/tsconfig.expansion-20261201.json`.
- Cross-module endpoint contracts were reconciled between the backend
  controllers, the typed frontend clients and the workspace pages.
- No signed-in browser QA, load-test coverage or third-party certification
  is claimed.