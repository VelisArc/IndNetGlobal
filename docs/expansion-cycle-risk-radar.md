# Expansion Cycle 2027-01-01 (continuation) — Unified Risk Radar & Early Warning System

Second module of the 2027-01 expansion pass. Adds a single consolidated risk
surface that converts raw indicator readings from any module into a scored,
banded, trend-aware, owner-assigned risk register with automatic escalation and
cross-module insight routing.

## 1. Entities (`backend/src/risk-radar/entities`)

Shared enums live in `risk-enums.ts` so the three entities can reference
`RiskSeverityBand` / `RiskTrendDirection` without a circular import.

| Entity | Table | Key design |
| --- | --- | --- |
| `RiskRadarRisk` | `risk_radar_risks` | Category (28 values), tier, 0–100 composite, expected loss, impact estimate, severity band, trend, status, polymorphic subject (`entity_type`/`entity_id`/`entity_label`), source lineage, owner, detected/review/escalated/resolved timestamps, tolerance JSON, mitigation plan JSON, append-only history |
| `RiskRadarIndicator` | `risk_radar_indicators` | One measurable signal per risk (unique `(risk_id, code)`), direction (higher/lower-is-worse, target range), threshold band with weight, current/previous normalised score, rolling readings capped at 24 with descriptive statistics, source type and last-recorded timestamp |
| `RiskRadarAssessment` | `risk_radar_assessments` | Immutable scoring snapshot with per-indicator contributions, top driver, breaching codes, expected loss, delta (score change + band change), trigger, early-warning flag, assessor and note |

Migration `backend/src/migrations/20270101010000-RiskRadar.ts` is additive,
idempotent and reversible with foreign keys to the risk register and every
declared index (org + status/severity/category/tier/owner composite indexes,
entity pair index, next-review sweep index, plus the indicator unique index and
assessment time/trigger/early-warning indexes).

## 2. Math core (`risk-radar-math.util.ts`, 31 tests)

- **Reading normalisation** — higher-is-worse and lower-is-worse linear scales between `best` (0) and `worst` (100); target-range indicators score 0 in-band and ramp outward by distance as a fraction of the band; all results clamped to 0–100 and rounded past floating-point noise.
- **Composite scoring** — weighted mean over indicators, but weighted to the *breaching* subset and blended toward a neutral baseline proportional to evidence coverage, so a risk with one strong signal and three silent indicators lands between "no risk" and "the signal's score" instead of reading as either extreme.
- **Severity bands** — deterministic band from composite against the risk's own `acceptable` / `escalation` / `critical` tolerances (defaults 25/50/75).
- **Early warnings with hysteresis** — `critical` ≥ critical threshold, `warning` ≥ 70% of it, `advisory` for any breaching indicator, `watch` otherwise.
- **Trend** — least-squares slope over the reading history with stationarity-aware classification: residual volatility above 35% of the mean level reports `volatile` rather than a misleading `worsening`; slope magnitude below 0.05/day reports `stable`.
- **Expected loss** — probability × impact × confidence damping, never negative.
- **Portfolio aggregation** — sigma-style aggregation (not a naive sum) with an explicit pairwise covariance term parameterised by a correlation assumption.
- **Review cadence** — 7/14/30/60/90 days by band, tightened to a 7-day floor when worsening, halved for volatile histories.
- Append-only assessment history doubles as the calibration set for future threshold tuning.

## 3. Service (`risk-radar.service.ts`)

- **Registration** — risk + indicator definitions + optional first reading in one
  call; indicator thresholds default to `weight: 1`; the first assessment runs
  once after all readings land rather than per indicator.
- **Reading ingestion** — `recordReading` normalises, appends to the rolling
  window, recomputes statistics and band, then re-assesses the risk so the
  composite and severity are never stale.
- **Re-assessment** — writes an immutable assessment snapshot with contributions
  and delta, updates composite, band, trend, expected loss and next review date,
  and drives lifecycle transitions (monitoring → active at severe, escalated at
  the critical threshold with an escalation timestamp, contained when a
  `mitigate` strategy drops the composite to low).
- **Manual controls** — status transitions, owner assignment (validated against
  the organization), mitigation updates that promote to `mitigating`, and
  recorded dismissal with a mandatory reason.
- **Radar summary** — totals, severity/category/tier histograms, average and
  worst composite, expected-loss total, top-5 exposures, rising-trend IDs and
  ranked early warnings.
- **Daily sweep** — `@Cron` at 06:00 re-assesses every risk whose `next_review_at`
  has passed (capped at 200 per run); `assessAll` endpoint runs the sweep on
  demand.
- **Cross-module bridge** — early warnings at warning/critical level are pushed
  into the **AI Decision Intelligence Hub** as `risk_alert` insights with
  quantified financial/operational impact; status changes emit
  `state_change` signals on the Decision Intelligence signal fabric. The
  dependency is `forwardRef`-injected in both directions to keep the module
  graph acyclic.

## 4. Controller (`risk-radar.controller.ts`)

Full REST surface under `api/v1/private/risk-radar` with JWT + role guards
(`owner`, `admin`, `risk_manager`, `member`, `viewer`, `executive`):

`POST /risks`, `GET /risks`, `GET /risks/:id`,
`POST /risks/:id/readings`, `PUT /risks/:id/indicators/:code`,
`POST /risks/:id/reassess`, `POST /risks/assess-all`,
`PUT /risks/:id/status`, `PUT /risks/:id/owner`, `PUT /risks/:id/mitigation`,
`POST /risks/:id/dismiss`, `GET /summary`.

## 5. Frontend (`frontend/src/app/workspace/risk-radar/page.tsx`)

Three-tab console wired to the real API with React Query:

- **Radar** — four stat cards (tracked, escalated, average composite, expected
  loss), a severity distribution bar chart, and a top-exposures list that deep-links
  into risk detail.
- **Register** — filterable table (search, status, severity, tier, category) with
  composite score, severity badge, trend icon, status badge and next-review
  relative date; row actions for re-assess, mitigate, resolve and dismiss; row
  click opens detail.
- **Early warnings** — colour-graded warning cards with composite, message and
  breaching codes, plus a rising-trends panel.
- **Create dialog** — risk metadata (category, tier, subject, impact estimate,
  probability) plus up to six inline indicator definitions, each with best/worst
  thresholds and an optional first reading.
- **Detail dialog** — composite/expected-loss/review tiles, an indicator table
  with inline SVG sparklines, an append-only assessment history with deltas, and
  re-assess / mitigate / dismiss actions.

Registered in `app.module.ts` (`RiskRadarModule`) and the sidebar under
**Insights → Unified Risk Radar**.

## 6. Boundaries

No signed-in browser QA, no live-Postgres migration execution and no load or
concurrency testing were performed. Risk categories are a taxonomy with no
external risk feed behind them; portfolio aggregation uses a fixed 0.25 correlation
assumption rather than an empirically estimated matrix; composite blending weights
breaching evidence, it is not a Bayesian posterior.