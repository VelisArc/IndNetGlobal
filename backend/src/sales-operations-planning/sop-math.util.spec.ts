import {
  aggregateKpis,
  capacityFeasibility,
  reconcilePlans,
  round2,
  severityFor,
  simulateScenario,
  varianceWaterfall,
} from './sop-math.util';

describe('sop-math.util', () => {
  it('rounds money and quantities to two decimals without float drift', () => {
    expect(round2(1.005)).toBe(1.01);
    expect(round2(10 / 3)).toBe(3.33);
    expect(round2(-1.005)).toBe(-1);
    expect(round2(Number.NaN)).toBe(0);
    expect(round2('4.567' as unknown)).toBe(4.57);
  });

  it('reconciles forecast + pipeline against opening + receipts + production', () => {
    const rows = reconcilePlans(
      [{ sku: 'A', forecast_quantity: 100, pipeline_quantity: 20 }],
      [
        {
          sku: 'A',
          opening_stock: 30,
          planned_receipts: 40,
          planned_production: 10,
        },
      ],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      sku: 'A',
      demand_quantity: 120,
      supply_quantity: 80,
      gap_quantity: -40,
      coverage_days: 20,
      fill_rate: 0.67,
      severity: 'at_risk',
    });
  });

  it('treats zero demand as fully covered for the whole period', () => {
    const [row] = reconcilePlans(
      [{ sku: 'Z', forecast_quantity: 0, pipeline_quantity: 0 }],
      [{ sku: 'Z', opening_stock: 25 }],
    );
    expect(row.fill_rate).toBe(1);
    expect(row.coverage_days).toBe(30);
    expect(row.severity).toBe('balanced');
    expect(row.gap_quantity).toBe(25);
    expect(row.recommendation).toContain('Surplus');
  });

  it('marks a fill rate below 0.70 as critical', () => {
    const [row] = reconcilePlans(
      [{ sku: 'B', forecast_quantity: 100 }],
      [{ sku: 'B', opening_stock: 60 }],
    );
    expect(row.fill_rate).toBe(0.6);
    expect(row.severity).toBe('critical');
    expect(row.recommendation).toContain('Critical shortfall');
  });

  it('marks coverage below 10 days as critical even when fill looks acceptable', () => {
    const [row] = reconcilePlans(
      [{ sku: 'C', forecast_quantity: 100 }],
      [{ sku: 'C', opening_stock: 75 }],
      10,
    );
    expect(row.fill_rate).toBe(0.75);
    expect(row.coverage_days).toBe(7.5);
    expect(row.severity).toBe('critical');
  });

  it('applies the documented at_risk and watch bands', () => {
    expect(severityFor(0.89, 27, 30)).toBe('at_risk');
    expect(severityFor(0.95, 28.5, 30)).toBe('watch');
    expect(severityFor(1, 30, 30)).toBe('balanced');
    expect(severityFor(0.7, 21, 30)).toBe('at_risk');
    expect(severityFor(0.7, 19, 30)).toBe('at_risk');
  });

  it('includes supply-only SKUs and rounds gap values', () => {
    const rows = reconcilePlans(
      [{ sku: 'A', forecast_quantity: 10 }],
      [{ sku: 'A', opening_stock: 10 }, { sku: 'D', opening_stock: 7 }],
    );
    expect(rows.map((r) => r.sku)).toEqual(['A', 'D']);
    expect(rows[0].gap_quantity).toBe(0);
    expect(rows[0].severity).toBe('balanced');
    expect(rows[1].demand_quantity).toBe(0);
    expect(rows[1].coverage_days).toBe(30);
  });

  it('detects capacity overload from planned supply', () => {
    const result = capacityFeasibility(
      {
        sku: 'A',
        opening_stock: 40,
        planned_receipts: 70,
        planned_production: 10,
        capacity_quantity: 100,
        lead_time_days: 5,
      },
      -20,
    );
    expect(result.feasible).toBe(false);
    expect(result.overload_quantity).toBe(20);
    expect(result.reasons.join(' ')).toContain('exceeds capacity');
  });

  it('flags long lead time only when a shortfall must be closed', () => {
    const plan = {
      sku: 'A',
      opening_stock: 100,
      capacity_quantity: 100,
      lead_time_days: 45,
    };
    expect(capacityFeasibility(plan, -10).feasible).toBe(false);
    expect(capacityFeasibility(plan, 10).feasible).toBe(true);
  });

  it('accepts a feasible plan with no overload and adequate lead time', () => {
    const result = capacityFeasibility(
      {
        sku: 'A',
        opening_stock: 50,
        planned_receipts: 50,
        capacity_quantity: 120,
        lead_time_days: 12,
      },
      -10,
    );
    expect(result).toEqual({ feasible: true, reasons: [], overload_quantity: 0 });
  });

  it('scales demand and supply multipliers deterministically', () => {
    const base = [
      { sku: 'A', demand_quantity: 100, supply_quantity: 80, unit_price: 10 },
      { sku: 'B', demand_quantity: 50, supply_quantity: 60, unit_price: 5 },
    ];
    const result = simulateScenario(base, {
      demand_multiplier: 1.2,
      supply_multiplier: 0.5,
    });
    expect(result.demand).toBe(180);
    expect(result.supply).toBe(70);
    expect(result.gap).toBe(-110);
    expect(result.service_level).toBe(0.39);
    expect(result.by_sku[0]).toMatchObject({
      sku: 'A',
      demand: 120,
      supply: 40,
      gap: -80,
    });
  });

  it('applies price multiplier to revenue impact and keeps zero demand safe', () => {
    const base = [
      { sku: 'A', demand_quantity: 100, supply_quantity: 120, unit_price: 20 },
    ];
    const result = simulateScenario(base, { price_multiplier: 1.5 });
    expect(result.revenue_impact).toBe(3000);
    expect(result.service_level).toBe(1);
    expect(result.coverage_days).toBe(36);
    const empty = simulateScenario([], { demand_multiplier: 2, price_multiplier: 3 });
    expect(empty).toMatchObject({
      demand: 0,
      supply: 0,
      gap: 0,
      coverage_days: 30,
      service_level: 1,
      revenue_impact: 0,
    });
  });

  it('uses signed conventions in the variance waterfall', () => {
    const result = varianceWaterfall(100, 130, 120, 50);
    expect(result).toEqual({
      forecast_vs_pipeline: 30,
      pipeline_vs_actual: -10,
      net_variance: 20,
      supply_absorbs: 20,
    });
  });

  it('never reports negative supply absorption when actual demand falls', () => {
    expect(varianceWaterfall(100, 90, 70, 40)).toEqual({
      forecast_vs_pipeline: -10,
      pipeline_vs_actual: -20,
      net_variance: -30,
      supply_absorbs: 0,
    });
    expect(varianceWaterfall(100, 120, 140, 10).supply_absorbs).toBe(10);
  });

  it('aggregates KPI totals, at-risk SKUs and scenario count', () => {
    const result = aggregateKpis(
      [
        { demand_quantity: 100, supply_quantity: 100, gap_quantity: 0, fill_rate: 1, coverage_days: 30, severity: 'balanced' },
        { demand_quantity: 100, supply_quantity: 50, gap_quantity: -50, fill_rate: 0.5, coverage_days: 15, severity: 'critical' },
        { demand_quantity: 80, supply_quantity: 70, gap_quantity: -10, fill_rate: 0.88, coverage_days: 26, severity: 'at_risk' },
      ],
      [{}, {}],
    );
    expect(result).toEqual({
      total_skus: 3,
      total_demand: 280,
      total_supply: 220,
      total_gap: -60,
      at_risk_skus: 2,
      average_fill_rate: 0.79,
      average_coverage_days: 23.67,
      scenario_count: 2,
    });
  });

  it('returns neutral KPI values for empty inputs', () => {
    expect(aggregateKpis([], [])).toMatchObject({
      total_skus: 0,
      at_risk_skus: 0,
      average_fill_rate: 1,
      average_coverage_days: 0,
      scenario_count: 0,
    });
  });
});
