import {
  costPerKm,
  decliningBalanceDepreciation,
  depreciate,
  fleetSummary,
  fuelEfficiency,
  maintenanceDue,
  monthsInService,
  projectedOdometer,
  round2,
  straightLineDepreciation,
  totalCostOfOwnership,
  utilizationScore,
} from './fleet-math.util';

describe('fleet math', () => {
  it('spreads straight-line depreciation and caps at salvage', () => {
    const result = straightLineDepreciation(120000, 20000, 60, 12);
    expect(result.monthly).toBeCloseTo(1666.67, 2);
    expect(result.accumulated).toBeCloseTo(20000, 2);
    expect(result.book_value).toBeCloseTo(100000, 2);
  });

  it('never depreciates below salvage over a long horizon', () => {
    const result = straightLineDepreciation(120000, 20000, 60, 120);
    expect(result.accumulated).toBe(100000);
    expect(result.book_value).toBe(20000);
  });

  it('accelerates declining-balance depreciation but respects salvage', () => {
    const result = decliningBalanceDepreciation(100000, 10000, 60, 12, 40);
    expect(result.accumulated).toBeGreaterThan(0);
    expect(result.book_value).toBeLessThan(100000);
    expect(result.book_value).toBeGreaterThanOrEqual(10000);
  });

  it('dispatches to the chosen method', () => {
    expect(depreciate('straight_line', 12000, 0, 12, 6).book_value).toBe(6000);
    expect(depreciate('declining_balance', 12000, 0, 12, 6).book_value).toBeLessThan(6000);
  });

  it('computes fuel efficiency in km per litre', () => {
    expect(fuelEfficiency(500, 40)).toBe(12.5);
    expect(fuelEfficiency(500, 0)).toBe(0);
  });

  it('computes cost per kilometre', () => {
    expect(costPerKm(9000, 1500)).toBe(6);
    expect(costPerKm(9000, 0)).toBe(0);
  });

  it('scores utilisation as a percentage of available days', () => {
    expect(utilizationScore(30, 24)).toBe(80);
    expect(utilizationScore(30, 45)).toBe(100);
    expect(utilizationScore(0, 10)).toBe(0);
  });

  it('detects maintenance due and overdue distance', () => {
    expect(maintenanceDue(10500, 10000)).toEqual({ due: true, remainingKm: 0, overdueKm: 500 });
    expect(maintenanceDue(9000, 10000)).toEqual({ due: false, remainingKm: 1000, overdueKm: 0 });
    expect(maintenanceDue(9000, 0)).toEqual({ due: false, remainingKm: 0, overdueKm: 0 });
  });

  it('projects odometer from average monthly distance', () => {
    expect(projectedOdometer(20000, 2000, 3)).toBe(26000);
  });

  it('rolls up total cost of ownership', () => {
    const tco = totalCostOfOwnership({
      acquisition_cost: 800000,
      fuel_cost: 120000,
      maintenance_cost: 40000,
      insurance_cost: 30000,
      distance_km: 50000,
    });
    expect(tco.total_cost).toBe(990000);
    expect(tco.cost_per_km).toBe(19.8);
  });

  it('counts whole months in service', () => {
    expect(monthsInService('2026-01-15', '2026-07-15')).toBe(6);
    expect(monthsInService('2026-07-15', '2026-01-15')).toBe(0);
  });

  it('summarises a fleet register', () => {
    const summary = fleetSummary([
      straightLineDepreciation(120000, 20000, 60, 12),
      straightLineDepreciation(60000, 0, 36, 6),
    ]);
    expect(summary.vehicles).toBe(2);
    expect(summary.total_book_value).toBeGreaterThan(0);
  });

  it('rounds monetary values to two decimals', () => {
    expect(round2(1.005)).toBe(1.01);
  });
});