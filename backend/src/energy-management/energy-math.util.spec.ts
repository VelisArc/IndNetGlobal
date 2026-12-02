import {
  costPerUnit,
  emission,
  energyMix,
  intensity,
  monthsBetween,
  normalizeToBaseYear,
  periodOf,
  projectEmissions,
  renewableShare,
  requiredAnnualReduction,
  round,
  scopeTotals,
  targetProgress,
} from './energy-math.util';

describe('energy math', () => {
  it('rounds to a fixed number of decimals', () => {
    expect(round(1.005, 2)).toBe(1.01);
    expect(round(1.23456, 3)).toBe(1.235);
    expect(round(Number.NaN)).toBe(0);
  });

  it('derives a YYYY-MM period', () => {
    expect(periodOf('2026-11-30T10:00:00Z')).toBe('2026-11');
    expect(periodOf('not-a-date')).toBe('');
  });

  it('counts inclusive months between periods', () => {
    expect(monthsBetween('2026-01', '2026-12')).toBe(12);
    expect(monthsBetween('2026-12', '2026-01')).toBe(0);
    expect(monthsBetween('bad', '2026-01')).toBe(0);
  });

  it('computes emissions from consumption and a factor', () => {
    expect(emission(1000, 0.5)).toBe(500);
    expect(emission(-10, 0.5)).toBe(0);
    expect(emission(1000, -1)).toBe(0);
  });

  it('sums emissions by scope', () => {
    const totals = scopeTotals([
      { scope: 1, emissions: 100 },
      { scope: 2, emissions: 200 },
      { scope: 2, emissions: 50 },
      { scope: 3, emissions: 25 },
    ]);
    expect(totals.scope1).toBe(100);
    expect(totals.scope2).toBe(250);
    expect(totals.scope3).toBe(25);
    expect(totals.total).toBe(375);
  });

  it('returns null intensity without a positive denominator', () => {
    expect(intensity(100, 0)).toBeNull();
    expect(intensity(100, -5)).toBeNull();
    expect(intensity(100, 4)).toBe(25);
  });

  it('computes renewable share and clamps it', () => {
    expect(renewableShare(25, 100)).toBe(25);
    expect(renewableShare(150, 100)).toBe(100);
    expect(renewableShare(10, 0)).toBe(0);
  });

  it('reports target progress and on-track state', () => {
    const progress = targetProgress({ baseline: 1000, current: 700, target: 600 });
    expect(progress.reduction_achieved).toBe(300);
    expect(progress.reduction_required).toBe(400);
    expect(progress.achieved_pct).toBe(75);
    expect(progress.remaining_to_target).toBe(100);
    expect(progress.on_track).toBe(false);
  });

  it('treats a target that allows an increase as already met', () => {
    const progress = targetProgress({ baseline: 1000, current: 1100, target: 1200 });
    expect(progress.on_track).toBe(true);
    expect(progress.achieved_pct).toBe(100);
  });

  it('computes the required compound annual reduction', () => {
    // 1000 -> 800 over 4 years: 1 - (0.8)^(1/4) ≈ 5.4258% per year.
    expect(requiredAnnualReduction(1000, 800, 4)).toBeCloseTo(5.4258, 3);
    expect(requiredAnnualReduction(1000, 0, 4)).toBe(100);
    expect(requiredAnnualReduction(0, 500, 4)).toBeNull();
    expect(requiredAnnualReduction(1000, 500, 0)).toBeNull();
  });

  it('normalises consumption to a base year', () => {
    expect(normalizeToBaseYear(1200, 1.0, 1.2)).toBe(1000);
    expect(normalizeToBaseYear(1000, 1.0, 0)).toBe(1000);
  });

  it('computes cost per unit and rejects a zero denominator', () => {
    expect(costPerUnit(500, 100)).toBe(5);
    expect(costPerUnit(500, 0)).toBeNull();
  });

  it('projects emissions under compound reduction', () => {
    expect(projectEmissions(1000, 10, 2)).toBe(810);
    expect(projectEmissions(1000, 0, 5)).toBe(1000);
    expect(projectEmissions(1000, 100, 1)).toBe(0);
  });

  it('computes an energy mix with percentages', () => {
    const result = energyMix({ solar: 30, wind: 70 });
    expect(result.total).toBe(100);
    expect(result.mix.solar).toBe(30);
    expect(result.mix.wind).toBe(70);
  });
});