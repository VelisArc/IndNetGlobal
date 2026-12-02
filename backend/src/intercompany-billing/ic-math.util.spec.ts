import {
  computeTransferPrice,
  eliminationAmount,
  intercompanySummary,
  isValidPeriod,
  isWithinAgreement,
  matchIntercompany,
  periodWindow,
  profitElimination,
  round2,
  settlementTotals,
} from './ic-math.util';

describe('computeTransferPrice', () => {
  it('applies cost-plus markup to the unit cost', () => {
    const result = computeTransferPrice({
      quantity: 10,
      unit_cost: 100,
      method: 'cost_plus',
      markup_pct: 10,
    });
    expect(result.unit_price).toBe(110);
    expect(result.line_price).toBe(1100);
    expect(result.line_cost).toBe(1000);
    expect(result.margin_amount).toBe(100);
    expect(result.margin_pct).toBeCloseTo(9.09, 2);
    expect(result.below_floor).toBe(false);
  });

  it('uses the market price for market-based pricing', () => {
    const result = computeTransferPrice({
      quantity: 2,
      unit_cost: 50,
      unit_market: 75.5,
      method: 'market_based',
    });
    expect(result.unit_price).toBe(75.5);
    expect(result.line_price).toBe(151);
    expect(result.margin_amount).toBe(51);
  });

  it('takes a resale margin off the market price for resale-minus', () => {
    const result = computeTransferPrice({
      quantity: 1,
      unit_cost: 10,
      unit_market: 200,
      method: 'resale_minus',
      resale_margin_pct: 20,
    });
    expect(result.unit_price).toBe(160);
    expect(result.margin_amount).toBe(150);
  });

  it('treats negotiated as cost plus the negotiated uplift', () => {
    const result = computeTransferPrice({
      quantity: 3,
      unit_cost: 40,
      unit_market: 5,
      method: 'negotiated',
    });
    expect(result.unit_price).toBe(45);
    expect(result.line_price).toBe(135);
  });

  it('adds tax on the transfer price only', () => {
    const result = computeTransferPrice({
      quantity: 1,
      unit_cost: 100,
      method: 'cost_plus',
      markup_pct: 50,
      tax_pct: 18,
    });
    expect(result.line_price).toBe(150);
    expect(result.tax_amount).toBe(27);
    expect(result.line_total).toBe(177);
  });

  it('flags a price below the configured floor', () => {
    const result = computeTransferPrice({
      quantity: 1,
      unit_cost: 100,
      method: 'cost_plus',
      markup_pct: 5,
      floor_price: 120,
    });
    expect(result.below_floor).toBe(true);
    expect(result.unit_price).toBe(105);
  });

  it('never returns a negative or non-finite price', () => {
    const result = computeTransferPrice({
      quantity: 1,
      unit_cost: Number.NaN,
      method: 'cost_plus',
      markup_pct: Number.POSITIVE_INFINITY,
    });
    expect(result.line_price).toBe(0);
    expect(result.margin_amount).toBe(0);
  });
});

describe('profitElimination', () => {
  it('eliminates only the unrealised share of the margin', () => {
    expect(profitElimination({ margin_amount: 100, unrealised_pct: 30 })).toBe(30);
    expect(profitElimination({ margin_amount: 100, unrealised_pct: 0 })).toBe(0);
    expect(profitElimination({ margin_amount: 100, unrealised_pct: 100 })).toBe(100);
  });

  it('clamps percentages outside 0-100', () => {
    expect(profitElimination({ margin_amount: 100, unrealised_pct: 250 })).toBe(100);
    expect(profitElimination({ margin_amount: 100, unrealised_pct: -10 })).toBe(0);
  });

  it('reverses a base balance for non-inventory elimination types', () => {
    expect(eliminationAmount(5000, 100)).toBe(5000);
    expect(eliminationAmount(5000, 12.5)).toBe(625);
  });
});

describe('settlementTotals', () => {
  it('aggregates transfer, cost, margin and tax', () => {
    const totals = settlementTotals([
      { transfer_price: 1100, cost_amount: 1000, tax_amount: 198, total_amount: 1298, status: 'settled' },
      { transfer_price: 550, cost_amount: 500, tax_amount: 99, total_amount: 649, status: 'settled' },
    ]);
    expect(totals.transaction_count).toBe(2);
    expect(totals.transfer_total).toBe(1650);
    expect(totals.cost_total).toBe(1500);
    expect(totals.margin_total).toBe(150);
    expect(totals.tax_total).toBe(297);
    expect(totals.total_amount).toBe(1947);
  });

  it('returns zeroed totals for an empty batch', () => {
    const totals = settlementTotals([]);
    expect(totals.transaction_count).toBe(0);
    expect(totals.transfer_total).toBe(0);
  });
});

describe('matchIntercompany', () => {
  it('matches an equal reference within tolerance', () => {
    const result = matchIntercompany({
      seller_transaction_number: 'IC-1',
      buyer_reference: 'IC-1',
      transfer_total: 1298,
      buyer_total: 1298.01,
      tolerance: 0.05,
    });
    expect(result.matched).toBe(true);
    expect(result.variance).toBe(-0.01);
  });

  it('rejects a different reference outright', () => {
    const result = matchIntercompany({
      seller_transaction_number: 'IC-1',
      buyer_reference: 'IC-2',
      transfer_total: 100,
      buyer_total: 100,
      tolerance: 1,
    });
    expect(result).toEqual({
      matched: false,
      reason: 'reference_mismatch',
      variance: 0,
    });
  });

  it('reports a missing buyer reference as unmatched', () => {
    const result = matchIntercompany({
      seller_transaction_number: 'IC-1',
      buyer_reference: '   ',
      transfer_total: 100,
      buyer_total: 100,
      tolerance: 1,
    });
    expect(result.reason).toBe('unmatched_reference');
    expect(result.matched).toBe(false);
  });

  it('reports an amount mismatch when outside tolerance', () => {
    const result = matchIntercompany({
      seller_transaction_number: 'IC-1',
      buyer_reference: 'IC-1',
      transfer_total: 1000,
      buyer_total: 900,
      tolerance: 10,
    });
    expect(result.matched).toBe(false);
    expect(result.reason).toBe('amount_mismatch');
    expect(result.variance).toBe(100);
  });
});

describe('intercompanySummary', () => {
  it('counts active agreements and confirmed transactions', () => {
    const summary = intercompanySummary({
      agreements: [{ status: 'active' }, { status: 'draft' }, { status: 'active' }],
      transactions: [
        { status: 'confirmed', transfer_price: 100, cost_amount: 80, settlement_id: null },
        { status: 'settled', transfer_price: 200, cost_amount: 150, settlement_id: 's1' },
        { status: 'draft', transfer_price: 500, cost_amount: 400, settlement_id: null },
      ],
    });
    expect(summary.agreements).toBe(3);
    expect(summary.active_agreements).toBe(2);
    expect(summary.confirmed_transactions).toBe(2);
    expect(summary.transfer_total).toBe(800);
    expect(summary.margin_total).toBe(170);
    expect(summary.margin_pct).toBeCloseTo(21.25, 2);
    // The draft transaction has not been confirmed yet, so it is not unsettled.
    expect(summary.unsettled_margin).toBe(20);
  });

  it('handles an empty organisation', () => {
    const summary = intercompanySummary({ agreements: [], transactions: [] });
    expect(summary.margin_pct).toBe(0);
    expect(summary.transactions).toBe(0);
  });
});

describe('period and effectivity helpers', () => {
  it('validates YYYY-MM periods', () => {
    expect(isValidPeriod('2026-11')).toBe(true);
    expect(isValidPeriod('2026-13')).toBe(false);
    expect(isValidPeriod('2026')).toBe(false);
    expect(isValidPeriod('')).toBe(false);
  });

  it('builds an inclusive period window', () => {
    expect(periodWindow('2026-02')).toEqual({
      start: '2026-02-01',
      end: '2026-02-28',
    });
    expect(periodWindow('2024-02')).toEqual({
      start: '2024-02-01',
      end: '2024-02-29',
    });
  });

  it('checks agreement effectivity inclusively', () => {
    expect(isWithinAgreement('2026-01-01', '2026-12-31', '2026-06-15')).toBe(true);
    expect(isWithinAgreement('2026-01-01', '2026-12-31', '2025-12-31')).toBe(false);
    expect(isWithinAgreement('2026-01-01', '2026-12-31', '2027-01-01')).toBe(false);
    expect(isWithinAgreement(null, null, '2027-01-01')).toBe(true);
  });
});

describe('round2', () => {
  it('rounds to two decimals and rejects non-finite values', () => {
    expect(round2(1.005)).toBe(1.01);
    expect(round2(1.0049)).toBe(1);
    expect(round2(Number.NaN)).toBe(0);
  });
});