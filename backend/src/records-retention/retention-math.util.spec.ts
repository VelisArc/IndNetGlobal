import {
  daysUntilDue,
  disposalDecision,
  disposalStats,
  recordLifecycle,
  retentionDueDate,
} from './retention-math.util';

const asOf = new Date('2026-12-18T00:00:00.000Z');

describe('retention-math.util', () => {
  it('computes a retention due date by adding whole days', () => {
    expect(retentionDueDate('2026-01-01', 365)).toBe('2027-01-01');
    expect(retentionDueDate('not-a-date', 10)).toBe('');
  });

  it('measures days until due against a calendar day boundary', () => {
    expect(daysUntilDue('2026-12-21', asOf)).toBe(3);
    expect(daysUntilDue('2026-12-18', asOf)).toBe(0);
    expect(daysUntilDue('2026-12-01', asOf)).toBe(-17);
  });

  it('lets legal holds override an overdue retention date', () => {
    const held = {
      retention_due: '2026-01-01',
      hold_count: 1,
      status: 'active' as const,
      asOf,
    };
    expect(recordLifecycle(held)).toBe('under_hold');
    expect(disposalDecision(held)).toEqual({
      eligible: false,
      reason: 'under_hold',
    });
  });

  it('only releases unheld, non-terminal, overdue records for disposal', () => {
    expect(
      disposalDecision({
        retention_due: '2026-12-01',
        hold_count: 0,
        status: 'active',
        asOf,
      }).eligible,
    ).toBe(true);
    expect(
      disposalDecision({
        retention_due: '2027-01-01',
        hold_count: 0,
        status: 'active',
        asOf,
      }).reason,
    ).toBe('not_due');
    expect(
      disposalDecision({
        retention_due: '2020-01-01',
        hold_count: 0,
        status: 'archived',
        asOf,
      }).reason,
    ).toBe('terminal');
  });

  it('summarises a portfolio and penalises overdue unheld records', () => {
    const stats = disposalStats(
      [
        {
          retention_due: '2026-12-01',
          hold_count: 0,
          status: 'active',
        },
        {
          retention_due: '2026-01-01',
          hold_count: 1,
          status: 'active',
        },
        {
          retention_due: '2027-01-01',
          hold_count: 0,
          status: 'active',
        },
      ],
      asOf,
    );
    expect(stats.total).toBe(3);
    expect(stats.eligible).toBe(1);
    expect(stats.under_hold).toBe(1);
    expect(stats.not_due).toBe(1);
    expect(stats.compliance_pct).toBe(66.67);
  });
});
