import {
  classifySeverity,
  controlCoverage,
  detectSodConflicts,
  evaluateEffectiveness,
  remediationPriority,
  requiredSampleSize,
  rollupDeficiencies,
} from './sox-math.util';

describe('sox math', () => {
  it('computes a finite-population-corrected sample size', () => {
    expect(requiredSampleSize(0)).toBe(0);
    expect(requiredSampleSize(5)).toBe(5);
    const large = requiredSampleSize(100000, 'high');
    expect(large).toBe(60);
    expect(requiredSampleSize(100000, 'moderate')).toBe(40);
    const small = requiredSampleSize(30, 'high');
    expect(small).toBeLessThan(30);
    expect(small).toBeGreaterThan(0);
  });

  it('evaluates operating effectiveness', () => {
    const clean = evaluateEffectiveness({ sample_size: 60, deviations: 0, population: 500 });
    expect(clean.conclusion).toBe('effective');
    expect(clean.sufficient_sample).toBe(true);

    const partial = evaluateEffectiveness({ sample_size: 60, deviations: 3, population: 500 });
    expect(partial.conclusion).toBe('partially_effective');
    expect(partial.deviation_rate).toBeCloseTo(0.05, 4);

    const bad = evaluateEffectiveness({ sample_size: 60, deviations: 10, population: 500 });
    expect(bad.conclusion).toBe('ineffective');

    const insufficient = evaluateEffectiveness({ sample_size: 5, deviations: 0, population: 500 });
    expect(insufficient.conclusion).toBe('ineffective');

    const none = evaluateEffectiveness({ sample_size: 0, deviations: 0 });
    expect(none.conclusion).toBe('not_tested');
  });

  it('classifies deficiency severity', () => {
    expect(
      classifySeverity({ deviation_rate: 0.3, materiality: 100000, magnitude: 0 }),
    ).toBe('material_weakness');
    expect(
      classifySeverity({ deviation_rate: 0.05, materiality: 100000, magnitude: 200000 }),
    ).toBe('significant_deficiency');
    expect(
      classifySeverity({ deviation_rate: 0.02, materiality: 100000, magnitude: 0, is_fraud: true }),
    ).toBe('material_weakness');
    expect(
      classifySeverity({ deviation_rate: 0.02, materiality: 100000, magnitude: 0 }),
    ).toBe('deficiency');
  });

  it('rolls deficiencies up to an overall conclusion', () => {
    const effective = rollupDeficiencies([
      { severity: 'deficiency', status: 'remediated' },
    ]);
    expect(effective.overall_conclusion).toBe('effective');

    const improve = rollupDeficiencies([
      { severity: 'significant_deficiency', status: 'open' },
      { severity: 'significant_deficiency', status: 'in_remediation' },
    ]);
    expect(improve.overall_conclusion).toBe('needs_improvement');

    const material = rollupDeficiencies([
      { severity: 'significant_deficiency', status: 'open' },
      { severity: 'material_weakness', status: 'open' },
    ]);
    expect(material.overall_conclusion).toBe('material_weakness');
    expect(material.material_weaknesses).toBe(1);
  });

  it('detects segregation-of-duties conflicts by risk', () => {
    const rules = [
      { activity_a: 'create_vendor', activity_b: 'approve_payment', risk_level: 'high' as const },
      { activity_a: 'raise_po', activity_b: 'receive_goods', risk_level: 'medium' as const },
    ];
    const assignments = [
      { user_id: 'u1', role: 'manager', activities: ['create_vendor', 'approve_payment', 'raise_po'] },
      { user_id: 'u2', activities: ['receive_goods'] },
    ];
    const conflicts = detectSodConflicts(rules, assignments);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].user_id).toBe('u1');
    expect(conflicts[0].risk_level).toBe('high');
    expect(conflicts[0].risk_score).toBe(3);
  });

  it('orders multiple conflicts by descending risk score', () => {
    const rules = [
      { activity_a: 'a1', activity_b: 'a2', risk_level: 'low' as const },
      { activity_a: 'b1', activity_b: 'b2', risk_level: 'high' as const },
    ];
    const assignments = [
      { user_id: 'u1', activities: ['a1', 'a2', 'b1', 'b2'] },
    ];
    const conflicts = detectSodConflicts(rules, assignments);
    expect(conflicts[0].risk_level).toBe('high');
    expect(conflicts[1].risk_level).toBe('low');
  });

  it('computes control coverage', () => {
    const controls: any[] = [
      { id: 'c1', category: 'financial', status: 'active' },
      { id: 'c2', category: 'financial', status: 'active' },
      { id: 'c3', category: 'itgc', status: 'draft' },
    ];
    const coverage = controlCoverage(controls, ['c1']);
    expect(coverage.active).toBe(2);
    expect(coverage.tested).toBe(1);
    expect(coverage.coverage_pct).toBe(50);
    expect(coverage.by_category.financial).toBe(2);
  });

  it('prioritises remediation by severity and overdue days', () => {
    const material = remediationPriority({ severity: 'material_weakness' });
    const deficiency = remediationPriority({ severity: 'deficiency' });
    expect(material).toBeGreaterThan(deficiency);

    const overdue = remediationPriority({
      severity: 'deficiency',
      due_date: '2026-01-01',
      today: '2026-01-11',
    });
    expect(overdue).toBeGreaterThan(deficiency);
  });
});