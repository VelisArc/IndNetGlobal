import {
  complianceScore,
  franchiseSummary,
  marketingContribution,
  renewalScore,
  royaltyAmount,
  royaltyProjection,
  round2,
  territoryPerformance,
  totalFranchiseDue,
} from './franchise-math.util';

describe('franchise math', () => {
  it('computes royalty on gross sales', () => {
    expect(royaltyAmount(1000000, 6)).toBe(60000);
    expect(royaltyAmount(1000000, 0)).toBe(0);
  });

  it('computes the marketing fund contribution', () => {
    expect(marketingContribution(500000, 2)).toBe(10000);
  });

  it('totals everything a franchisee owes for a period', () => {
    const due = totalFranchiseDue({
      gross_sales: 1000000,
      royalty_rate_pct: 6,
      marketing_pct: 2,
      other_fees: 5000,
    });
    expect(due.royalty).toBe(60000);
    expect(due.marketing).toBe(20000);
    expect(due.total_due).toBe(85000);
  });

  it('measures territory attainment, gap and surplus', () => {
    expect(territoryPerformance(800000, 1000000)).toEqual({
      attainment_pct: 80,
      gap: 200000,
      surplus: 0,
    });
    expect(territoryPerformance(1200000, 1000000)).toEqual({
      attainment_pct: 120,
      gap: 0,
      surplus: 200000,
    });
    expect(territoryPerformance(500000, 0).attainment_pct).toBe(0);
  });

  it('grades a weighted compliance score into bands', () => {
    const result = complianceScore([
      { area: 'Brand', score: 90, weight: 2 },
      { area: 'Operations', score: 70, weight: 1 },
      { area: 'Safety', score: 100, weight: 1 },
    ]);
    expect(result.score).toBeCloseTo(85, 2);
    expect(result.status).toBe('compliant');
    expect(result.graded).toHaveLength(3);
  });

  it('flags at-risk and non-compliant franchisees', () => {
    expect(complianceScore([{ area: 'Brand', score: 70 }]).status).toBe('at_risk');
    expect(complianceScore([{ area: 'Brand', score: 40 }]).status).toBe('non_compliant');
  });

  it('returns zero score when there are no checks', () => {
    const result = complianceScore([]);
    expect(result.score).toBe(0);
    expect(result.status).toBe('non_compliant');
  });

  it('projects royalty income over a horizon', () => {
    expect(royaltyProjection(200000, 5, 12)).toBe(120000);
    expect(royaltyProjection(200000, 5, 0)).toBe(0);
  });

  it('blends performance and compliance into a renewal score', () => {
    expect(renewalScore(100, 80)).toBeCloseTo(92, 2);
    expect(renewalScore(0, 0)).toBe(0);
  });

  it('summarises royalty periods', () => {
    const summary = franchiseSummary([
      totalFranchiseDue({ gross_sales: 1000000, royalty_rate_pct: 6, marketing_pct: 2 }),
      totalFranchiseDue({ gross_sales: 500000, royalty_rate_pct: 6, marketing_pct: 2 }),
    ]);
    expect(summary.periods).toBe(2);
    expect(summary.total_royalty).toBe(90000);
    expect(summary.total_due).toBe(120000);
  });

  it('rounds monetary values to two decimals', () => {
    expect(round2(1.005)).toBe(1.01);
  });
});