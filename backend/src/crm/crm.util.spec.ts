import { CRM_LEAD_STATUSES, CRM_OPEN_LEAD_STATUSES, LEAD_TRANSITIONS, scoreCrmLead } from './entities/crm-lead.entity';
import { CRM_DEAL_STAGES, CRM_OPEN_STAGES, CRM_DEAL_TRANSITIONS, CRM_LOSS_REASONS, STAGE_PROBABILITY, CrmDealStage } from './entities/crm-deal.entity';
import {
  isLossReason,
  isTerminalStage,
  nextLeadNumber,
  nextOpportunityNumber,
  resolveProbability,
  summarizePipeline,
  weightedForecast,
} from './crm.util';

const openOpportunity = (over: Partial<any> = {}) => ({
  stage: 'proposal' as const,
  amount: 100000,
  // Mirrors STAGE_PROBABILITY.proposal so the weighted forecast is explicit
  // rather than relying on an implicit stage default.
  probability: 50,
  status: 'open' as const,
  won_at: null,
  updated_at: new Date('2026-11-01T00:00:00Z'),
  stage_changed_at: new Date('2026-11-01T00:00:00Z'),
  ...over,
});

describe('crm pipeline math', () => {
  it('computes weighted forecast from effective probabilities', () => {
    expect(
      weightedForecast([
        { amount: 100, probability: 50 },
        { amount: 200, probability: 25 },
      ]),
    ).toBe(100);
  });

  it('summarizes stages, win rate and stale deals', () => {
    const now = new Date('2026-11-30T00:00:00Z');
    const summary = summarizePipeline(
      [
        openOpportunity(),
        openOpportunity({ stage: 'negotiation', amount: 50000, probability: 75 }),
        { ...openOpportunity(), status: 'won', stage: 'won', won_at: now, amount: 30000 },
        { ...openOpportunity(), status: 'lost', stage: 'lost', amount: 10000 },
      ],
      3,
      14,
      now,
    );

    expect(summary.open_opportunities).toBe(2);
    expect(summary.open_amount).toBe(150000);
    expect(summary.weighted_forecast).toBe(87500);
    expect(summary.win_rate_pct).toBe(50);
    expect(summary.won_this_period).toBe(1);
    expect(summary.stages.find((s) => s.stage === 'proposal')?.count).toBe(1);
    expect(summary.stages.find((s) => s.stage === 'negotiation')?.total_amount).toBe(50000);
    expect(summary.stale_opportunities).toBe(2);
    expect(summary.overdue_activities).toBe(3);
  });

  it('resolves probability from stage defaults and manual overrides', () => {
    expect(resolveProbability('proposal', undefined)).toBe(STAGE_PROBABILITY.proposal);
    expect(resolveProbability('proposal', 90)).toBe(90);
    expect(resolveProbability('proposal', 500)).toBe(100);
    expect(resolveProbability('won', 10)).toBe(100);
    expect(resolveProbability('lost', 10)).toBe(0);
  });
});

describe('crm workflow guards', () => {
  it('keeps terminal stages out of the board and blocks reopening', () => {
    expect(CRM_OPEN_STAGES).not.toContain('won');
    expect(CRM_OPEN_STAGES).not.toContain('lost');
    expect(CRM_DEAL_TRANSITIONS.won).toEqual([]);
    expect(CRM_DEAL_TRANSITIONS.negotiation).toContain('won');
    expect(isTerminalStage('won')).toBe(true);
    expect(isTerminalStage('proposal')).toBe(false);
  });

  it('only allows converting a qualified lead', () => {
    const qualified = { status: 'qualified' } as any;
    expect(LEAD_TRANSITIONS[qualified.status]).toContain('converted');
    const fresh = { status: 'new' } as any;
    expect(LEAD_TRANSITIONS[fresh.status]).not.toContain('converted');
  });

  it('validates loss reasons and sequential numbers', () => {
    expect(isLossReason('pricing')).toBe(true);
    expect(isLossReason('bogus')).toBe(false);
    // The reference date is injected so the assertion is not tied to the day
    // the suite happens to run on.
    const reference = new Date('2026-11-29T00:00:00Z');
    expect(nextLeadNumber(41, reference)).toBe('LEAD-20261129-00042');
    expect(nextOpportunityNumber(0, reference)).toBe('OPP-20261129-00001');
    expect(nextOpportunityNumber(0)).toMatch(/^OPP-\d{8}-\d{5}$/);
  });

  it('scores leads deterministically', () => {
    const score = scoreCrmLead({
      estimated_value: 500000,
      engagement_activities: 2,
      has_email: true,
      has_phone: true,
      source: 'referral',
    });
    expect(score).toBeGreaterThan(25);
    expect(score).toBeLessThanOrEqual(100);
  });
});