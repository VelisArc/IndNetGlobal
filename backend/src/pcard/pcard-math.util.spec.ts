import {
  maskCardNumber,
  classifyMcc,
  evaluateRules,
  utilization,
  computeStatementTotals,
  matchRate,
} from './pcard-math.util';

describe('pcard-math.util', () => {
  it('masks card numbers keeping only last 4 digits', () => {
    expect(maskCardNumber('4111 1111 1111 1234')).toBe('****1234');
    expect(maskCardNumber('123')).toBe('****');
  });

  it('classifies MCC ranges', () => {
    expect(classifyMcc('5411')).toBe('Wholesale & Retail Goods');
    expect(classifyMcc('5812')).toBe('Home & Office Supplies');
    expect(classifyMcc(null)).toBe('Uncategorized');
    expect(classifyMcc('9999')).toBe('Miscellaneous');
  });

  const baseTxn = {
    merchant_name: 'Acme Supplies',
    merchant_mcc: '5411',
    amount_base: 1000,
    txn_at: new Date('2026-11-30T10:00:00Z'),
  };

  it('flags blocklisted MCC and per-txn cap breaches together', () => {
    const hits = evaluateRules(
      [
        { id: 'r1', rule_type: 'mcc_blocklist', severity: 'block', config: { mccs: ['5411'] } },
        { id: 'r2', rule_type: 'per_txn_cap', severity: 'block', config: { amount: 500 } },
        { id: 'r3', rule_type: 'per_txn_cap', severity: 'block', config: { amount: 5000 } },
      ],
      baseTxn,
      { period_spend_so_far: 0, recent_txns: [] },
    );
    expect(hits.map((h) => h.rule_id).sort()).toEqual(['r1', 'r2']);
  });

  it('detects velocity and split-transaction patterns', () => {
    const recent = [0, 5, 10].map((m) => ({
      merchant_name: 'Acme Supplies',
      amount_base: 400,
      txn_at: new Date(Date.parse('2026-11-30T10:00:00Z') - m * 60_000),
    }));
    const hits = evaluateRules(
      [
        { id: 'v', rule_type: 'velocity', severity: 'warning', config: { count: 3, window_minutes: 60 } },
        { id: 's', rule_type: 'split_txn', severity: 'block', config: { window_minutes: 30, combined_amount: 1000 } },
      ],
      baseTxn,
      { period_spend_so_far: 0, recent_txns: recent },
    );
    expect(hits.map((h) => h.rule_type).sort()).toEqual(['split_txn', 'velocity']);
  });

  it('computes utilisation and statement totals', () => {
    expect(utilization(10000, 2500)).toBe(25);
    expect(utilization(null, 2500)).toBe(0);
    const totals = computeStatementTotals(5000, [
      { amount_base: 1200, status: 'posted' },
      { amount_base: -200, status: 'posted' },
      { amount_base: 999, status: 'void' },
    ], 1000);
    expect(totals).toEqual({ spend: 1200, credits: 200, txn_count: 2, closing_balance: 5000 });
    expect(matchRate(1000, 750)).toBe(75);
    expect(matchRate(0, 0)).toBe(0);
  });
});
