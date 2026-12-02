# Cycle: AI procurement negotiation agent ecosystem

A complete, tenant-scoped AI negotiation layer that was entirely absent from the
procurement suite. Buyers previously had no structured place to run a price /
terms negotiation: quotes lived as free text, there was no offer/counter-offer
ledger, no supplier behaviour memory, and no way to ask "what should we counter
at?" This cycle closes that gap end to end.

All eight tables are additive, every mutation writes an audit event, key
lifecycle transitions emit a domain event, and the math is in a pure util with 37
passing unit tests.

## What was built

**Backend (`src/ai-procurement-negotiation`, `api/v1/private/negotiation`)**

- **Negotiation sessions** (`negotiation_sessions`): a full session desk with a
  generated document number (`NEG-<year>-<seq>`, unique per organisation),
  buyer/supplier/system initiator, ten negotiation types, four modes
  (autonomous / assisted / manual / hybrid), JSONB `context` (category, volume,
  current + target price, incoterms, competitive quotes), `objectives`
  (primary target, weighted metrics, hard constraints, walk-away conditions) and
  a typed `current_state` (round, current offer, last counter, best offer,
  concessions exchanged, issues resolved/pending, deadlock flags). Lifecycle:
  `draft → pending_supplier | in_progress → paused → in_progress →
  completed | failed`, plus `cancelled` and `expired`. Pausing/resuming records
  who paused and why. An hourly cron expires sessions past `expires_at` and a
  daily cron nudges suppliers that have not answered in 24h.
- **Message ledger** (`negotiation_messages`): append-only offer / counter-offer /
  concession / acceptance / rejection / clarification / walk-away / escalation /
  information / terms / final-agreement records per round, per channel (portal,
  email, API, EDI, chat), with attachments, read state and a response deadline.
  Supplier responses are ingested through one endpoint that updates the session
  state and detects deadlocks (no concessions in 3+ rounds).
- **Negotiation strategies** (`negotiation_strategies`): eleven strategy types
  with a configuration envelope covering opening position, concession strategy
  (gradual / anchored / reciprocal / principled / conditional / bundled /
  split-the-difference), response strategy, walk-away rules, deadlock handling,
  relationship management and learning, guarded by hard limits (max rounds,
  max duration, max concession %, min margin, prohibited terms, required
  approvals). Strategies self-update from outcomes when learning is enabled and
  the analytics endpoint reports usage, success rate, average savings and trend.
- **Supplier negotiation profiles** (`supplier_negotiation_profiles`, one per
  supplier): inferred style (competitive / collaborative / avoidant /
  accommodating / principled) with a confidence score and the evidence that
  produced it, responsiveness level and average response time with a
  first-half/second-half trend, behavioural patterns (opening-position tendency,
  concession shape, decision speed, approval levels, anchoring, time-pressure
  tactics, information sharing, data responsiveness, relationship value,
  walk-away tendency, escalation tendency), historical performance, financial
  profile (discount spread, volume tiers, price stability), contractual
  preferences, risk factors and an AI insight block with predicted opening and
  walk-away points plus the optimal strategy.
- **Outcomes** (`negotiation_outcomes`, one per session): final terms, the
  concessions both sides traded, unresolved issues with next steps, estimated
  annual value and savings, TCO savings, agreement date/validity, buyer and
  supplier satisfaction, relationship impact, lessons learned, a compliance
  check with granted policy exceptions, and post-agreement actions with an
  owner and due date.
- **Price benchmarks** (`price_benchmarks`): category/product/supplier benchmarks
  with min/max/median/std-dev, sample size and confidence, source lineage
  (internal history, market data, industry report, competitor analysis, AI
  prediction …), volume tiers, regional and quality adjustments, market context
  with a forecast, and ready-made negotiation guidance (target, walk-away,
  anchoring price, concession room, leverage points).
- **Negotiation rules** (`negotiation_rules`): typed, prioritised guardrails
  (price limits, discount limits, required approvals, escalation triggers,
  walk-away triggers, concession caps, compliance) each with a condition
  expression, scope (organization / category / supplier / contract / session),
  trigger point, severity (info / warning / block / escalate) and an action plus
  exception list. Counter-offer generation checks every rule and blocks or
  modifies the suggestion accordingly.

**Engines and services**

- `NegotiationStrategyEngine` — context analysis (ZOPA, power index, risk,
  market insights), strategy recommendation scored across type match, context
  applicability, power alignment, ZOPA compatibility, supplier profile,
  historical success and learning; counter-offer recommendations with
  `requireHumanApproval` and rule checks; strategy creation and outcome-driven
  learning.
- `SupplierBehaviorAnalyzer` — builds the supplier profile from sessions,
  messages, outcomes, purchase orders and quality NCRs, then predicts opening
  position, walk-away point, concession pattern, expected rounds, agreement
  probability, key risks and a recommended approach.
- `PriceOptimizationEngine` — per product/supplier optimisation (benchmarks,
  competitive quotes from real PO history, market trend, TCO, price elasticity,
  negotiation guidance), whole-category optimisation with spend roll-up and
  recommendations (consolidate / renegotiate / alternative source /
  specification change), price-anomaly detection against history and approved
  benchmarks, and a negotiation strategy generator that returns leverage points,
  risks and a concession strategy.
- `ContractTermsOptimizer` — a library of 12 standard terms across payment,
  delivery, quality, liability, commercial and contract management, each with
  standard and fallback language, priority, typical range, walk-away position,
  concession strategy, leverage points and risk profile. It optimises terms from
  history and rules, assesses risk, checks compliance, builds a negotiation
  strategy (priority terms, concession order, walk-away terms, trade-offs) and
  reports negotiation frequency, common concessions, successful patterns and
  risk hotspots across the organisation.
- `CounterOfferGenerator` — game-theory counter-offers (ZOPA + power-index +
  relationship weight), single-issue and multi-issue package offers with
  trade-off suggestions, compliance checks against rules, and explicit
  `humanApprovalRequired` / impact (savings, relationship, risk) reporting.
- `NegotiationMessageProcessor` — sentiment, intent, key points, concession,
  risk and opportunity extraction plus a recommended response strategy; thread
  analytics with response times, topic distribution, sentiment trend and
  escalation risk; batch processing of unanalysed messages.

**Math (`negotiation-math.util.ts`, 37 tests)**: weighted average price, price
statistics (mean/median/variance/std-dev/CoV), concession analysis, ZOPA,
opening-anchor calculation, concession-plan generation for four strategies,
game-theory counter offers, price elasticity (with the revenue-maximising price),
Total Cost of Ownership (material + freight + duty + insurance + carrying +
quality − cash-flow benefit + warranty + disposal), negotiation power index and
concession-sequence optimisation by trade efficiency.

**Frontend (`/workspace/ai-negotiation`)**

Five tabs wired to the real API: an overview with KPI tiles, alerts and the top
opportunities table; a negotiations register with status/type filters and per-row
lifecycle actions; a session detail with the message thread, offer/counter
submission and the AI counter-offer assistant (recommended amount, concession,
confidence, compliance violations and human-approval flag); supplier intelligence
with behaviour analysis, predicted opening/walk-away and a profile table; price
optimisation with category spend roll-up, recommendations, an anomalies table
and a per-product opportunity list; and strategy management.

**Migration**: `20261130121000-AiProcurementNegotation.ts` adds the eight
additive PostgreSQL tables with tenant foreign keys, composite `(organization_id,
status, created_at)`-style indexes, unique constraints for session numbers and
one profile / one outcome per session, plus the per-role indexes.

## Known boundaries

- Counter-offer reasoning is a deterministic model (ZOPA, power index, rule
  evaluation) rather than a hosted LLM: no external model call, no live market
  feed and no learned weights are claimed. The `aiIntelligenceService` hook was
  deliberately left out so this module compiles independently of the module that
  currently carries unrelated type errors.
- Supplier behaviour is inferred only from this platform's own negotiation
  evidence; a supplier with no history is styled `unknown` with low confidence
  and predictions fall back to neutral defaults.
- Buyer spend share, supplier dependency, switching cost and market concentration
  are estimated heuristics (the procurement tables do not carry a spend-share or
  commodity-index source yet), so the power index is indicative.
- Price anomalies compare the latest PO line price against the supplier's own
  history and approved benchmarks; they are not an independent market price feed.
- Autonomous negotiation steps are computed and emitted; execution is opt-in
  through the explicit execute endpoint, so an AI never moves a negotiation
  without a caller-approved action.

No signed-in browser QA, load-test coverage or certification is claimed.