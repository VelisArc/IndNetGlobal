import { CRM_DEAL_STAGES, CRM_OPEN_STAGES, CRM_DEAL_TRANSITIONS, CRM_LOSS_REASONS, STAGE_PROBABILITY, CrmDealStage } from './entities/crm-deal.entity';
import { CrmDeal } from './entities/crm-deal.entity';
import { CrmLead } from './entities/crm-lead.entity';

export interface PipelineStageSummary {
  stage: CrmDealStage;
  count: number;
  total_amount: number;
}

export interface PipelineSummary {
  open_opportunities: number;
  open_amount: number;
  weighted_forecast: number;
  won_this_period: number;
  won_amount: number;
  lost_amount: number;
  win_rate_pct: number;
  stages: PipelineStageSummary[];
  stale_opportunities: number;
  overdue_activities: number;
}

/**
 * Weighted forecast uses the effective probability (stage default unless the
 * owner overrode it). Terminal stages are excluded: won deals are closed
 * amount, lost deals are not revenue at all.
 */
export function weightedForecast(
  opportunities: readonly Pick<CrmDeal, 'amount' | 'probability'>[],
): number {
  return Number(
    opportunities
      .reduce(
        (sum, o) => sum + Number(o.amount || 0) * (Number(o.probability || 0) / 100),
        0,
      )
      .toFixed(2),
  );
}

export function summarizePipeline(
  opportunities: ReadonlyArray<
    Pick<CrmDeal, 'stage' | 'amount' | 'probability' | 'updated_at'>
  >,
  overdueActivities: number,
  staleDays = 14,
  now: Date = new Date(),
): PipelineSummary {
  // Deal status is derived from the stage: open stages vs terminal won/lost.
  const open = opportunities.filter((o) =>
    (CRM_OPEN_STAGES as readonly string[]).includes(o.stage),
  );
  const won = opportunities.filter((o) => o.stage === 'won');
  const lost = opportunities.filter((o) => o.stage === 'lost');

  const stages: PipelineStageSummary[] = CRM_OPEN_STAGES.map((stage) => {
    const rows = open.filter((o) => o.stage === stage);
    return {
      stage,
      count: rows.length,
      total_amount: Number(
        rows.reduce((s, o) => s + Number(o.amount || 0), 0).toFixed(2),
      ),
    };
  });

  const decided = won.length + lost.length;
  const staleCutoff = new Date(
    now.getTime() - staleDays * 24 * 60 * 60 * 1000,
  ).getTime();

  return {
    open_opportunities: open.length,
    open_amount: Number(
      open.reduce((s, o) => s + Number(o.amount || 0), 0).toFixed(2),
    ),
    weighted_forecast: weightedForecast(open),
    won_this_period: won.filter(
      (o) =>
        new Date(o.updated_at).getTime() >= now.getTime() - 30 * 24 * 60 * 60 * 1000,
    ).length,
    won_amount: Number(
      won.reduce((s, o) => s + Number(o.amount || 0), 0).toFixed(2),
    ),
    lost_amount: Number(
      lost.reduce((s, o) => s + Number(o.amount || 0), 0).toFixed(2),
    ),
    win_rate_pct: decided
      ? Number(((won.length / decided) * 100).toFixed(1))
      : 0,
    stages,
    stale_opportunities: open.filter(
      (o) => new Date(o.updated_at).getTime() < staleCutoff,
    ).length,
    overdue_activities: overdueActivities,
  };
}

export function isTerminalStage(stage: string): boolean {
  return stage === 'won' || stage === 'lost';
}

export function requireStage(value: unknown): CrmDealStage {
  if (typeof value !== 'string' || !CRM_DEAL_STAGES.includes(value as CrmDealStage)) {
    throw new Error(`stage must be one of: ${CRM_DEAL_STAGES.join(', ')}`);
  }
  return value as CrmDealStage;
}

export function stageFromStatus(status: 'open' | 'won' | 'lost'): CrmDealStage | null {
  if (status === 'won') return 'won';
  if (status === 'lost') return 'lost';
  return null;
}

export function resolveProbability(
  stage: CrmDealStage,
  requested: unknown,
): number {
  if (stage === 'won') return 100;
  if (stage === 'lost') return 0;
  const parsed = Number(requested);
  if (
    requested !== undefined &&
    requested !== null &&
    requested !== '' &&
    Number.isFinite(parsed)
  ) {
    return Math.min(100, Math.max(0, Math.trunc(parsed)));
  }
  return STAGE_PROBABILITY[stage];
}

export function isLossReason(value: unknown): value is typeof CRM_LOSS_REASONS[number] {
  return (
    typeof value === 'string' &&
    CRM_LOSS_REASONS.includes(value as any)
  );
}

/**
 * Date-stamped sequential document numbers.
 *
 * `existingMax` is the count of documents already issued today, so the
 * sequence restarts each calendar day while staying monotonically readable.
 * `referenceDate` is injectable purely so callers (and tests) can produce a
 * deterministic value; it defaults to the current date.
 */
function stamp(referenceDate: Date): string {
  const date = referenceDate instanceof Date ? referenceDate : new Date();
  const iso = Number.isFinite(date.getTime())
    ? date.toISOString().slice(0, 10)
    : new Date().toISOString().slice(0, 10);
  return iso.replace(/-/g, '');
}

/** Lead number generator — sequential per organization, per day. */
export function nextLeadNumber(
  existingMax: number,
  referenceDate: Date = new Date(),
): string {
  const next = Number(existingMax) + 1;
  if (!Number.isFinite(next) || next < 1) {
    throw new Error('existingMax must be a non-negative integer');
  }
  return `LEAD-${stamp(referenceDate)}-${String(next).padStart(5, '0')}`;
}

export function nextOpportunityNumber(
  existingMax: number,
  referenceDate: Date = new Date(),
): string {
  const next = Number(existingMax) + 1;
  if (!Number.isFinite(next) || next < 1) {
    throw new Error('existingMax must be a non-negative integer');
  }
  return `OPP-${stamp(referenceDate)}-${String(next).padStart(5, '0')}`;
}