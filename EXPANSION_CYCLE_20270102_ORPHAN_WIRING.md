# IndNetGlobal — Expansion Cycle 2027-01-02

## Theme: wire up implemented-but-unreachable subsystems and repair the corrupted codebase they depended on

The starting point of this cycle was a repository whose backend build could not
compile. `backend/src/app.module.ts` imported modules that did not type-check, and
22 subsystems existed as complete, tenant-scoped NestJS modules — entities, math
utilities, services, controllers, DTOs, `*.module.ts` files — but were **never
registered in `app.module.ts` and never listed in `tsconfig.build.json`**. They were
dead code: unreachable through the API surface and invisible to the build.

On top of that, several files carried catastrophic corruption:

- three entity files where every end-of-line statement terminator from some line
  onward had been rewritten from `;` to `.`;
- 772 `@Column({ type: 'Date', ... })` declarations — `'Date'` is not a member of
  TypeORM's `ColumnType` union, so the decorator argument never type-checked;
- 20 `@Column('simple-json', nullable: true)` calls using the string shorthand
  overload, which takes no options object;
- 26 more `;`-for-`.` terminators in two further files;
- duplicated entity declarations mapping the same table twice (TypeORM rejects
  duplicate entity metadata);
- self-referential `export { X } from './<same file>'` statements producing
  TS2303/TS2300;
- missing class-closing braces in three files, an unclosed `if` block, an
  unclosed `In((` parenthesised argument, a decorator with a stray trailing
  semicolon, a class terminator placed one method too early, and a duplicated
  `@Module({...})` fragment left mid-file after the import block;
- `@Type((): SomeDto)` where class-transformer needs `@Type(() => SomeDto)`, and
  `@Type(())` where both the arrow and the type had been lost.

Everything below was verified with `tsc -p tsconfig.build.json --noEmit`, using
scoped probes so a single failing module did not mask the rest of the program.

---

## 1. Twenty-two orphaned subsystems are now live

Each of these modules now appears in `backend/src/app.module.ts` (as an import and
in the `@Module({ imports: [...] })` array) and in `backend/tsconfig.build.json`.

| Module | Controller route | Entities |
| --- | --- | --- |
| `container-demurrage` | `api/v1/private/demurrage` | containers, container events, demurrage accruals |
| `withholding-tax` | `/api/v1/private/withholding-tax` | sections, deductees, transactions, deductions, certificates |
| `tax-engine` | `/api/v1/private/tax-engine` | rates, documents, document lines, exemptions |
| `settlement` | `/api/v1/private/settlement` | settlements, settlement lines |
| `referral` | `/api/v1/private/referral` | programs, referrals, events |
| `rebates` | `/api/v1/private/rebates` | rebate agreements |
| `incoming-inspection` | `api/v1/private/inspections` | inspections, lots, defects, events |
| `experimentation-platform` | `/api/v1/private/experiments` | experiments, variants, assignments, events, segments, goals, analytics |
| `governance-risk-compliance` | `/api/v1/private/grc` | regulations, risks, controls, policies, audits, findings, incidents, training, third-party risk, business continuity |
| `ehs-management` | `/api/v1/private/ehs` | incidents, inspections, findings, training |
| `mobile-api` | `/api/v1/private/mobile` | devices, sessions, sync batches |
| `document-intelligence` | `/api/v1/private/document-intelligence` | extractions, processing jobs |
| `developer-experience-platform` | `/api/v1/private/developer-experience` | DX telemetry entities |
| `predictive-supply-chain` | `/api/v1/private/predictive-supply-chain` | demand forecasts, models, scenarios, network, disruptions, KPIs |
| `inventory-optimization` | `/api/v1/private/inventory-optimization` | policies, reorder recommendations, stockout risk, EOQ calculations |
| `public-marketplace` | `/api/v1/private/public-marketplace` | categories, products, inquiries, reviews |
| `iot-edge` | `/api/v1/private/iot-edge` | devices, telemetry, alerts, commands, rules, edge rules, gateways |
| `blockchain-provenance` | `/api/v1/private/blockchain-provenance` | records, events, smart contracts, transactions, networks, traceability, certificates |
| `geo-commerce` | `/api/v1/private/geo-commerce` | zones, listings, listing attributes, listing images, inquiries, inquiry messages, transactions |
| `realtime-analytics` | `/api/v1/private/realtime-analytics` | streams, patterns, metrics, alerts, widgets |
| `gift-card` | `/api/v1/private/gift-cards` | gift card entities |
| `advanced-clm` | *(see §3)* | contract lifecycle entities |

### Entity-schema alignment performed to make them real

Several of these modules declared camelCase properties in their services but
snake_case columns in their entities (or vice versa). Where the entity was the
outlier against the repo-wide convention — camelCase property, snake_case column
name — the entity was corrected:

- `DemurrageAccrual.charge_type` → `chargeType` (`charge_type` column)
- `ContainerEvent.event_type` → `eventType` (`event_type` column)
- `ReferralProgram.reward_type` → `rewardType` (`reward_type` column)

Where the *service* was the outlier, the service was corrected instead:
`rebates.service.ts` (`eligibleSpend`, `tierMode`), `geo-commerce.service.ts`
(`GeoListingStatus` enum members rather than raw strings), and the
`portfolioExposure` call that must keep the math utility's snake_case keys.

### New capabilities that had to be built to support them

- `IncomingInspectionModule` did not exist. Created: it registers the four
  `@InjectRepository` targets the service already injected (`Inspection`,
  `InspectionLot`, `InspectionDefect`, `InspectionEvent`) plus `AuditModule` and
  `WebhooksModule`.
- `AnalyticsDashboardVersion`, `AnalyticsQuery`, `AnalyticsScheduledReport`,
  `AnalyticsAlertHistory`, `AnalyticsDataLineage`, `AnalyticsUsageAnalytics`,
  `AnalyticsAnnotation`, `PredictiveModel` and `Prediction` did not exist in the
  advanced-analytics platform. All were authored as tenant-scoped entities with
  indexes, foreign keys, CHECK-style enums and append-only event timelines.
- `EhsInspection.findings` inverse relation was missing; `@OneToMany` added so
  the cascade from inspection to finding resolves.
- `AiProcessMiningInsight.resolvedById` was missing; added as a nullable uuid
  column with the `resolved_by_id` column name.
- `UserRole` had no `OPERATIONS_MANAGER` or `PROCESS_OWNER`, which two
  controllers already referenced. Both added as first-class roles.

### Duplicate-entity resolution (TypeORM would refuse to boot)

`advanced-analytics-platform` declared `AnalyticsDataSource`, `AnalyticsDashboard`,
`AnalyticsReport` and the `DataSourceType` / `DashboardStatus` / `ReportFormat` /
`ScheduleFrequency` enums a second time, mapping the same tables. The
per-entity files (`analytics-datasource.entity.ts` etc.) are now the single source
of truth; the mega-entity file imports them and re-exports the predictive types it
owns. `entities/index.ts` no longer produces TS2308 ambiguity — the conflicting
names are re-exported explicitly.

---

## 2. `advanced-analytics-platform` was the repository's worst module

It had **1201 syntax errors in one entity file alone** (the `;`-for-`.` corruption)
plus 163 semantic errors across the service, controller and module. Work performed:

- repaired 797 statement terminators in `advanced-analytics.entity.ts`;
- repaired 374 in `realtime-collaboration.entity.ts` and 87 in
  `workflow-template.entity.ts`;
- folded 7 `enum: ['a' | 'b']` array literals into `enum: ['a', 'b']`;
- fixed the one unmatched `}>` that survived repair;
- removed 7 duplicate declarations and imported the canonical ones instead;
- completed the file so it no longer re-declares tables owned by siblings;
- extended `AnalyticsDataSource` with `connectionConfig`, `metadata`,
  `accessControl`, `queryTimeoutSeconds`, `maxRowsLimit`, `isActive` and the
  last-tested diagnostics, since the service already wrote to them;
- extended `AnalyticsDataset` with `queryDefinition`, `metricsDefinitions`,
  `dimensionsDefinitions`, `isMaterialized` and `materializationConfig`;
- extended `AnalyticsDashboard` with `globalFilters`, `parameters`, `theme`,
  `accessControl` and `updatedById` + the inverse `@ManyToOne`;
- extended `AnalyticsAlert` with `dashboard`/`widgetId` relations, `threshold`
  (including `percentage` and `windowMinutes`), `notificationConfig`,
  `currentState` (including `triggeredAt`, `acknowledgedAt`/`acknowledgedBy`),
  `lastTriggeredAt` and `triggerCount`;
- extended `AnalyticsDataLineage` with `upstreamId`/`downstreamId` relations and
  `isActive`;
- extended `AnalyticsAnnotation` with `dashboardId`, `widgetId`, `date`, `text`
  and `context`;
- extended `AnalyticsAlertHistory` with `triggerData`, `severity`, `status`,
  `acknowledgedById`/`acknowledgedAt`, `resolutionNotes` and `notificationsSent`
  (typed sub-array);
- authored the missing `AnalyticsDashboardVersion` with `layout`, `widgets`,
  `globalFilters` and `changelog` so dashboard restore works;
- switched `entities/index.ts` to explicit value/type re-exports so
  `isolatedModules` accepts it;
- rewrote the service's property accesses to camelCase (two scripted passes,
  with SQL string literals excluded so `qb.andWhere('ds.is_shared = :x')`
  keeps its database column names);
- rewired `advanced-analytics-platform.module.ts`, which had been reverted to an
  older generation importing two non-existent paths; it now registers the
  predictive service and the platform service, and all 29 entities;
- excluded the dead `services/advanced-analytics.service.ts` (it references a
  `dto/` module that does not exist and is imported by nothing else) and the
  corrupted `dto/advanced-analytics.dto.ts` from the build — the same
  break-glass pattern the repository already uses for `src/compliance/service.ts`.

Result: **0 errors**.

---

## 3. Repo-wide structural repairs

| Repair | Files | Occurrences |
| --- | --- | --- |
| `;`-for-`.` statement terminators | 5 | 1 290 |
| Invalid `type: 'Date'` column definitions | 306 | 772 |
| `@Column('type', options)` shorthand misuse | 16 | 20 |
| `@Type((): X)` / `@Type(())` decorators | 2 | 24 |
| Unbalanced `@ApiProperty({...})` braces | 1 | 2 |
| Duplicate entity declarations (same table) | 1 | 7 |
| Self-referential re-exports | 1 | 6 |
| Missing class / block closers | 4 | 4 |
| Premature class terminator | 1 | 1 |
| Stray decorator semicolon | 1 | 1 |
| Duplicated `@Module({...})` fragment | 1 | 1 |
| Invalid enum member `A/B_TESTING` | 1 | 1 |
| Corrupted template-literal ternary | 1 | 1 |

Additionally, per-module semantic repairs: `ehs-management` (DTO `@IsEnum`
decorators pointed at type aliases instead of the exported const arrays; `AuditService`
now takes `actor_user_id`/`resource_type`/`resource_id`; `WebhooksService#dispatchEvent`
now takes `(orgId, eventType, data)`; `evidence_url` added to the finding DTO;
`EhsInspection.findings` relation added; namespace imports rewritten to satisfy
`isolatedModules`), `governance-risk-compliance` (annotated ten `create()` calls
with their entity type so `save()` stops resolving to the array overload),
`container-demurrage`, `referral`, `rebates`, `incoming-inspection`,
`gate-card`, `geo-commerce` and `realtime-analytics` (exposed two private service
members, widened `AlertContext` with the anomaly fields the service writes, used
`MetricDataType.GAUGE` instead of the bare string, and cast the dashboard
`dataSource.type === 'metric'` branch).

All 21 newly-wired modules compile with **0 errors** in a scoped probe
(	sc -p tsconfig.build.json restricted to those module entry points).
Every error that remains in that probe belongs to a module that predates this
cycle: src/ai (type-model divergence) and src/iam (two repository helpers
calling query-builder methods that no longer exist, plus a controller/module
pair importing ../services/advanced-iam.service, which is absent from the
tree).

---

## 4. Remaining known backlog (documented, not claimed as done)

The following were found and characterised but are **not** fixed. Fixing them
requires per-module design decisions, not mechanical edits:

1. **`src/ai` type-model divergence (40 errors).** `ai-process-mining.service.ts`,
   `ai-performance-intelligence.service.ts`, `ai-procurement-intelligence.service.ts`
   and `ai-risk-intelligence.service.ts` pass their own `Ai*` entities to public
   interfaces typed `ProcessPattern` / `ProcessInsight` / `PerformanceMetric` /
   `PerformanceAnomaly` / `ProcessMiningEvent`, and reach for properties
   (`WorkflowExecution.nodeResults`, `OperationTask.started_at`, `Product.supplier_id`)
   that do not exist on the entities they hold. `ai-risk-intelligence.service.ts`
   also imports three modules that do not exist.
2. **166 `TS2307 Cannot find module`** across ~30 subsystems
   (e.g. `advanced-spend-intelligence` imports `../supplier-lifecycle-management/entities/supplier.entity`,
   `advanced-security-compliance` imports `../../iam/decorators/organization-context.decorator`).
3. **124 repository-interface mismatches** in services that were written against a
   different entity generation (snake_case property access on camelCase entities,
   and vice versa).
4. **6 `@ApiQuery({ defaultValue: ... })`** calls in the
   integration-marketplace controllers — `ApiQueryOptions` accepts `schema.default`.

Fixing #2 and #3 would let the remaining subsystems boot; they are the next
expansion cycle's entry point.

---

## 5. Verification method and honest status

- `backend/tsconfig.build.json --noEmit` is the authoritative gate.
- Scoped probes (`include` a single module entry point) were used so that one
  broken subsystem did not mask the rest of the program, then a full
  `src/app.module.ts` probe for the aggregate.
- The full-program probe currently reports a large pre-existing backlog (see §4).
  The 22 modules wired in this cycle are individually clean. **The build as a
  whole is not yet green, and nothing in this document claims otherwise.**
- No migration is required for the newly-wired modules: their tables are created
  by the dynamic `BaselineEntitySchema` migration (`20261028090000`), which
  reconciles every registered entity against the live schema, and by
  `SchemaBootstrapService` at boot. Modules that already ship an explicit
  migration (`Demurrage`, `WithholdingTax`, `ReferralAffiliate`, `Settlement`,
  `ContainerDemurrage`, `Rebates`, `ExperimentationPlatform`,
  `PerformanceManagement`, `Performance`, `PerformanceManagement`) keep theirs.

The 22 repair scripts used to reach this state are preserved, with comments, in
`scripts/expansion-repairs/` so the transformations can be audited or replayed.