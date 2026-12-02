import {
  aggregateSeverity,
  bandForAmount,
  delegationCoversScope,
  escalationDueAt,
  isDelegationValid,
  normalizeCurrency,
  policyApplies,
  resolveApprovalChain,
  roundMoney,
  severityRank,
  thresholdBreached,
  toNumber,
} from './procurement-policy-math.util';

describe('procurement-policy math', () => {
  it('rounds money', () => {
    expect(roundMoney(3.14159)).toBe(3.14);
    expect(roundMoney(NaN)).toBe(0);
  });
  it('normalizes currency', () => {
    expect(normalizeCurrency('usd')).toBe('USD');
    expect(normalizeCurrency('xx')).toBe('USD');
  });
  it('toNumber', () => {
    expect(toNumber('1,234.5')).toBe(1234.5);
    expect(toNumber(null)).toBe(0);
  });
  it('severityRank', () => {
    expect(severityRank('critical')).toBe(3);
    expect(severityRank('info')).toBe(1);
  });
  it('thresholdBreached', () => {
    expect(thresholdBreached(100, 50, 'gt')).toBe(true);
    expect(thresholdBreached(50, 50, 'gt')).toBe(false);
    expect(thresholdBreached(50, 50, 'gte')).toBe(true);
  });
  it('bandForAmount', () => {
    const bands = [
      { min_amount: 0, max_amount: 1000, sequence_order: 1, approval_type: 'sequential' as const, escalation_hours: 24 },
      { min_amount: 1001, max_amount: 10000, sequence_order: 2, approval_type: 'sequential' as const, escalation_hours: 24 },
    ];
    expect(bandForAmount(bands, 500)?.sequence_order).toBe(1);
    expect(bandForAmount(bands, 5000)?.sequence_order).toBe(2);
  });
  it('resolveApprovalChain', () => {
    const bands = [
      { min_amount: 0, max_amount: 1000, sequence_order: 1, approval_type: 'sequential' as const, escalation_hours: 24, approver_role: 'manager' },
      { min_amount: 1001, max_amount: null, sequence_order: 2, approval_type: 'sequential' as const, escalation_hours: 24, approver_role: 'director' },
    ];
    const chain = resolveApprovalChain(bands, 5000);
    expect(chain.length).toBe(1);
    expect(chain[0].approver_role).toBe('director');
  });
  it('isDelegationValid', () => {
    const d = { max_amount: 5000, currency: 'USD', start_date: '2026-01-01', end_date: '2026-12-31', status: 'active' };
    expect(isDelegationValid(d, 1000, 'USD', new Date('2026-06-01'))).toBe(true);
    expect(isDelegationValid(d, 10000, 'USD', new Date('2026-06-01'))).toBe(false);
    expect(isDelegationValid({ ...d, status: 'revoked' }, 1000, 'USD', new Date('2026-06-01'))).toBe(false);
  });
  it('delegationCoversScope', () => {
    expect(delegationCoversScope({ scope: 'global', scope_ref: null }, 'category', 'cat1')).toBe(true);
    expect(delegationCoversScope({ scope: 'category', scope_ref: 'cat1' }, 'category', 'cat1')).toBe(true);
    expect(delegationCoversScope({ scope: 'category', scope_ref: 'cat1' }, 'category', 'cat2')).toBe(false);
  });
  it('policyApplies', () => {
    expect(policyApplies({ scope: 'global', scope_ref: null, status: 'active' }, 'category', 'c1')).toBe(true);
    expect(policyApplies({ scope: 'category', scope_ref: 'c1', status: 'active' }, 'category', 'c1')).toBe(true);
    expect(policyApplies({ scope: 'category', scope_ref: 'c1', status: 'draft' }, 'category', 'c1')).toBe(false);
  });
  it('escalationDueAt', () => {
    const d = new Date('2026-01-01T00:00:00Z');
    const due = escalationDueAt(d, 24);
    expect(due.getTime() - d.getTime()).toBe(24 * 60 * 60 * 1000);
  });
  it('aggregateSeverity', () => {
    expect(aggregateSeverity([{ severity: 'info' }, { severity: 'critical' }])).toBe('critical');
    expect(aggregateSeverity([])).toBe('info');
  });
});
