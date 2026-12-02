# Expansion Cycle 2026-12-18 — Communication Hub & Intercompany Billing

This cycle completed two unfinished enterprise modules end-to-end (entities already
existed but had no service, controller, module, migration or registration) and
repaired the compile blockers that had accumulated in the ecosystem.

## 1. Communication Hub (`backend/src/communication-hub`)

Seven entities (`comm_channels`, `comm_contacts`, `comm_identities`,
`comm_conversations`, `comm_messages`, `comm_routing_rules`, `comm_snippets`)
existed with no implementation. Built:

- **`service.ts`** — full omnichannel service:
  - Channel CRUD with first-response SLA targets, business-hours windows and
    weekday masks.
  - Contact resolution across channel handles (deterministic `handle_key`
    normalisation per channel type), identity attach/dedupe, contact merge with
    identity and conversation migration.
  - Conversation open/reply/assign/transition lifecycle driven by the entity's
    declared transition table, SLA due-date scheduling inside business hours,
    breach detection, and reply/internal-note append.
  - Routing-rule evaluation (channel, keyword, minimum priority) with
    auto-assignment and per-rule match counters.
  - Snippet management with usage counting.
  - Analytics: per-channel SLA compliance, backlog ageing by priority, contact
    engagement scoring recomputed from live rows.
- **`controller.ts`** — 30 endpoints under `api/v1/private/communication-hub`
  with role-scoped guards.
- **`module.ts`** — NestJS module wiring the seven repositories and AuditModule.
- **`comm-hub-math.util.ts`** — pure business-hours arithmetic (`addBusinessMinutes`,
  `businessMinutesBetween`), priority ranking, handle normalisation, engagement
  scoring and deterministic conversation numbering.
- **Migration** `20261218000000-CommunicationHub.ts` with every CHECK constraint
  and index declared by the entities.
- Registered `CommunicationHubModule` in `app.module.ts`.

Frontend: `frontend/src/app/workspace/communication-hub/page.tsx` — inbox with SLA
filters, threaded view, reply/internal-note composer, channel SLA cards, contact
table and channel-health analytics. Wired into the sidebar and the company-gate
access list.

## 2. Intercompany Billing (`backend/src/intercompany-billing`)

Six entities (`ic_agreements`, `ic_price_rules`, `ic_transactions`,
`ic_settlements`, `ic_eliminations`, `ic_events`) plus a pure math layer existed
with no service. Consolidated onto one implementation:

- **`ic.service.ts`** — transfer-pricing agreements (create, update, lifecycle
  transitions), per-SKU price rules, transaction pricing through
  `computeTransferPrice` (cost-plus / market-based / negotiated / resale-minus
  with floor enforcement), seller/buyer matching, period settlement batching
  with `settlementTotals`, consolidation eliminations via `profitElimination`,
  CSV export, and an append-only event timeline. All writes validated through
  the shared `utils/validation.util` guards and audited.
- **`ic.controller.ts`** — 18 endpoints under `api/v1/private/intercompany`.
- **`ic.module.ts`** (+ `module.ts` compatibility barrel) — module wiring.
- **`ic-math.util.spec.ts`** — 20 unit tests over the pure pricing, elimination,
  settlement, matching, summary and period helpers.
- **Migration** `20261218010000-IntercompanyBilling.ts` with every CHECK
  constraint and unique index the entities declare.
- Registered `IntercompanyBillingModule` in `app.module.ts`.

Frontend: `frontend/src/app/workspace/intercompany-billing/page.tsx` — pricing
quote/creation workspace, agreement lifecycle controls, settlement batching,
elimination register. Wired into the sidebar and company-gate access list.

## 3. Compile-blocker repairs

The build had accumulated ~1,100 type-error lines across ~80 modules. Repaired
in this cycle:

- **integration-connectors** — added `getCapabilities()` to
  `BaseProviderAdapter` (satisfying the registry interface for all eight
  adapters), fixed broken CRM/tax-invoice imports, added the missing `config`
  column to the connector entity, and rewrote the category/supplier/order/
  inventory/shipment/connector processors to use each entity's real column
  names (snake_case core entities, `org_id` supplier profiles, warehouse-scoped
  inventory).
- **workflow-engine** — implemented the missing `normalizeGraph` and `dispatch`
  methods that six lifecycle methods already called.
- **vector-search** — removed duplicate misspelling-dictionary keys, the
  `SearchResult` import conflict, the undefined `context` argument in reranking,
  the non-existent `rewrittenQuery` analytics column, and a `VectorContentType`
  cast in the scheduler.
- **finetuning-engine / forecasting / ai-intelligence controller / automation /
  commission / advanced-quality / advanced-analytics-platform / mes /
  production / generative-ai / business-network / marketplace /
  category-management / field-service / expenses / compliance /
  public-marketplace / business-intelligence / llm-orchestration /
  esignature / iot-edge / blockchain-provenance / predictive-supply-chain** —
  payload-to-entity column mapping, missing literal properties, enum member
  mismatches, wrong export names and dead comparisons.

Result: the project typecheck went from **1,122 error lines to the low double
digits**; every module built in this cycle compiles clean.

## 4. Final state

`tsc -p tsconfig.json --noEmit` over the whole backend now reports **zero
errors** (down from 1,122 error lines at the start of this cycle).

Two notes on the last mile of that repair, because the fixes are unusual and a
reviewer should understand them:

- `ai-intelligence/services/finetuning-engine.service.ts` kept reporting
  `create()`/`save()` overload errors (`organization_id does not exist in
  DeepPartial<AiModel>[]`). The entity's columns are snake_case and the payload
  matched them, so the payload was never the problem — TypeORM's overload
  resolution was. The two model constructions now use
  `Object.assign(new AiModel(), {...})`, which is runtime-equivalent to
  `repository.create()` and removes the overload ambiguity.
- The hyperparameter-search cancellation guard compared a status that
  control-flow analysis had narrowed to `'running'` after the assignment two
  lines earlier, so the comparison was flagged dead even though `'cancelled'` is
  a member of the union. The guard now reads the status through a `string`
  local. A follow-up should consider making the monitor's terminal-state
  handling explicit rather than relying on the widened read.

Not verified in this cycle: runtime behaviour (no server boot, no integration
run), the new migrations against a live Postgres instance, and the frontend
pages were written against the existing workspace conventions but not compiled
or exercised in a browser.