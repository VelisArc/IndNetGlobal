import {
  annualTonnage,
  clampPct,
  complianceCheck,
  costDelta,
  costSavings,
  cubeUtilization,
  delta,
  epdGwpPerUnit,
  eprFeeAnnual,
  hasBlockingViolation,
  highestSeverity,
  istaVolumeScore,
  palletPatternFit,
  recyclabilityScore,
  round2,
  savings,
  specRecyclabilityScore,
  testPassRate,
  unitLoadEfficiency,
  voidFillPct,
  volumeMm3,
  weightSavings,
} from './packaging-compliance-math.util';

const asOf = new Date('2026-12-01T00:00:00.000Z');

describe('packaging-compliance-math.util', () => {
  describe('round2 / clampPct', () => {
    it('rounds to two decimals and neutralises non-finite input', () => {
      expect(round2(1.005)).toBe(1.01);
      expect(round2(2.675)).toBe(2.68);
      expect(round2(Number.NaN)).toBe(0);
      expect(round2(Number.POSITIVE_INFINITY)).toBe(0);
    });

    it('clamps percentages into 0..100', () => {
      expect(clampPct(-40)).toBe(0);
      expect(clampPct(140)).toBe(100);
      expect(clampPct(62.345)).toBe(62.35);
    });
  });

  describe('cubeUtilization / voidFillPct / volumeMm3', () => {
    it('reports the share of box volume occupied by the contents', () => {
      expect(cubeUtilization(800000, 1000000)).toBe(80);
      expect(cubeUtilization(0, 1000000)).toBe(0);
      // Over-stuffed boxes stay visible instead of being capped at 100 %.
      expect(cubeUtilization(1250000, 1000000)).toBe(125);
    });

    it('returns zero instead of dividing by a zero box volume', () => {
      expect(cubeUtilization(500000, 0)).toBe(0);
      expect(voidFillPct(500000, 0)).toBe(0);
    });

    it('returns the empty share that void fill has to cover', () => {
      expect(voidFillPct(750000, 1000000)).toBe(25);
      expect(voidFillPct(0, 1000000)).toBe(100);
    });

    it('multiplies dimensions into cubic millimetres', () => {
      expect(volumeMm3(400, 300, 200)).toBe(24000000);
      expect(volumeMm3(-400, 300, 200)).toBe(0);
    });
  });

  describe('palletPatternFit', () => {
    it('picks the orientation that fits the most cases per layer', () => {
      const pattern = palletPatternFit(1200, 800, 400, 300);
      expect(pattern.columns).toBe(4);
      expect(pattern.rows).toBe(2);
      expect(pattern.cases_per_layer).toBe(8);
      expect(pattern.footprint_utilization_pct).toBe(100);
    });

    it('reports an imperfect footprint and rejects oversized cases', () => {
      const pattern = palletPatternFit(1000, 800, 300, 300);
      expect(pattern.cases_per_layer).toBe(6);
      expect(pattern.footprint_utilization_pct).toBe(67.5);
      expect(palletPatternFit(100, 100, 400, 400).fits).toBe(false);
      expect(palletPatternFit(100, 100, 400, 400).cases_per_layer).toBe(0);
    });
  });

  describe('unitLoadEfficiency', () => {
    it('derives layers from the stack ceiling and scores the load', () => {
      const result = unitLoadEfficiency({
        pallet_length_mm: 1200,
        pallet_width_mm: 800,
        pallet_height_mm: 144,
        case_length_mm: 400,
        case_width_mm: 300,
        case_height_mm: 200,
        max_stack_height_mm: 1800,
        case_weight_g: 100,
        max_pallet_weight_g: 100000,
      });
      expect(result.cases_per_layer).toBe(8);
      expect(result.layers).toBe(8);
      expect(result.cases_loaded).toBe(64);
      expect(result.volume_utilization_pct).toBe(96.62);
      expect(result.height_utilization_pct).toBe(96.62);
      expect(result.weight_utilization_pct).toBe(6.4);
      expect(result.efficiency_pct).toBe(75.42);
    });

    it('never reports a negative or NaN efficiency for degenerate input', () => {
      const result = unitLoadEfficiency({
        pallet_length_mm: 0,
        pallet_width_mm: 0,
        pallet_height_mm: 0,
        case_length_mm: 0,
        case_width_mm: 0,
        case_height_mm: 0,
        max_stack_height_mm: 0,
      });
      expect(result.cases_loaded).toBe(0);
      expect(result.layers).toBe(0);
      expect(result.efficiency_pct).toBe(0);
    });

    it('clamps the composite score at 100 even when weight is wildly exceeded', () => {
      const result = unitLoadEfficiency({
        pallet_length_mm: 1200,
        pallet_width_mm: 1000,
        pallet_height_mm: 100,
        case_length_mm: 600,
        case_width_mm: 400,
        case_height_mm: 300,
        max_stack_height_mm: 2000,
        case_weight_g: 5000,
        max_pallet_weight_g: 5000,
      });
      expect(result.cases_loaded).toBeGreaterThan(0);
      expect(result.efficiency_pct).toBe(100);
      expect(result.weight_utilization_pct).toBeGreaterThan(100);
    });
  });

  describe('delta / savings', () => {
    it('signs deltas and percentages against the baseline', () => {
      expect(delta(100, 120)).toEqual({ previous: 100, next: 120, delta: 20, delta_pct: 20 });
      expect(delta(100, 80).delta).toBe(-20);
      expect(delta(100, 80).delta_pct).toBe(-20);
      expect(delta(0, 50).delta_pct).toBe(0);
    });

    it('reports weight savings as a positive reduction', () => {
      const result = weightSavings(1200, 950);
      expect(result.saving).toBe(250);
      expect(result.saving_pct).toBe(20.83);
    });

    it('reports a cost increase as a negative saving', () => {
      const result = costSavings(4.5, 5.1);
      expect(result.saving).toBe(-0.6);
      expect(result.saving_pct).toBe(-13.33);
    });

    it('signs cost deltas the same way the ledger does', () => {
      expect(costDelta(4.5, 5.1).delta).toBe(0.6);
      expect(costDelta(4.5, 4.2).delta).toBe(-0.3);
    });

    it('treats a missing baseline as zero rather than Infinity', () => {
      expect(savings(0, 0)).toEqual({ previous: 0, next: 0, saving: 0, saving_pct: 0 });
    });
  });

  describe('recyclabilityScore', () => {
    it('scores a mono-material recyclable substrate highly', () => {
      const result = recyclabilityScore({
        category: 'corrugated',
        recycled_content_pct: 80,
        recyclable: true,
      });
      expect(result.family_points).toBe(28);
      expect(result.recycled_points).toBe(32);
      expect(result.recyclable_points).toBe(20);
      expect(result.mono_material_penalty).toBe(0);
      expect(result.score).toBe(80);
    });

    it('penalises composite material and a missing recyclable flag', () => {
      const result = recyclabilityScore({
        category: 'composite',
        recycled_content_pct: 50,
        recyclable: false,
      });
      expect(result.score).toBe(5);
      expect(result.mono_material_penalty).toBe(15);
    });

    it('peaks at 90 for a fully recycled mono-material substrate', () => {
      expect(
        recyclabilityScore({ category: 'paper', recycled_content_pct: 100, recyclable: true })
          .score,
      ).toBe(90);
    });

    it('averages material scores into a specification score', () => {
      const score = specRecyclabilityScore([
        { category: 'paper', recycled_content_pct: 100, recyclable: true },
        { category: 'plastic', recycled_content_pct: 0, recyclable: false },
      ]);
      // paper 40 + 30 + 20 = 90, plastic 0 + 14 + 0 = 14 → 52.
      expect(score).toBe(52);
      expect(specRecyclabilityScore([])).toBe(0);
    });
  });

  describe('epdGwpPerUnit / eprFeeAnnual / annualTonnage', () => {
    it('multiplies the emission factor by the unit weight in kg', () => {
      expect(epdGwpPerUnit(250, 2.5)).toBe(0.63);
      expect(epdGwpPerUnit(0, 2.5)).toBe(0);
      expect(epdGwpPerUnit(-250, 2.5)).toBe(0);
      expect(epdGwpPerUnit(250, Number.NaN)).toBe(0);
    });

    it('charges the EPR disposal fee per tonne', () => {
      expect(eprFeeAnnual(1200, 45)).toBe(54000);
      expect(eprFeeAnnual(-10, 45)).toBe(0);
    });

    it('converts annual units and grams into tonnage', () => {
      expect(annualTonnage(1000000, 250)).toBe(250);
      expect(annualTonnage(0, 250)).toBe(0);
    });
  });

  describe('complianceCheck', () => {
    const rules = [
      {
        code: 'FDA-1',
        regulation: 'FDA_food_contact',
        product_category: '*',
        market: 'US',
        mandatory: true,
        evidence_required: true,
        requirement: 'All food-contact substrates must be graded',
      },
      {
        code: 'EPR-1',
        regulation: 'EPR',
        product_category: 'beverage',
        market: '*',
        mandatory: true,
        evidence_required: false,
        requirement: 'Packaging must be recyclable',
      },
      {
        code: 'FSC-1',
        regulation: 'FSC',
        product_category: '*',
        market: 'EU',
        mandatory: false,
        evidence_required: true,
        requirement: 'Wood and paper must be FSC certified',
      },
      {
        code: 'CR-1',
        regulation: 'child_resistant',
        product_category: 'pharma',
        market: '*',
        mandatory: true,
        evidence_required: false,
        requirement: 'Child-resistant closure required',
      },
      {
        code: 'FUT-1',
        regulation: 'PPWR',
        product_category: '*',
        market: '*',
        mandatory: false,
        evidence_required: false,
        effective_from: '2030-01-01',
        requirement: 'Design for recycling',
      },
    ];

    const spec = {
      product_category: 'beverage',
      markets: ['US'],
      food_contact: true,
      child_resitant: false,
      recycled_content_target_pct: 30,
      evidence_codes: [] as string[],
      materials: [
        {
          material_code: 'PET-1',
          category: 'plastic',
          recycled_content_pct: 20,
          recyclable: true,
          food_contact_grade: false,
        },
      ],
    };

    it('selects only the rules that apply to the product and market', () => {
      const result = complianceCheck({ ...spec, child_resistant: false }, rules, asOf);
      expect(result.applicable_rule_codes).toEqual(['FDA-1', 'EPR-1']);
      expect(result.checked_rule_count).toBe(2);
    });

    it('reports blocking violations for mandatory regulations', () => {
      const result = complianceCheck(spec, rules, asOf);
      expect(result.violation_count).toBeGreaterThan(0);
      expect(result.blocking_count).toBeGreaterThan(0);
      expect(result.compliant).toBe(false);
      expect(hasBlockingViolation(result)).toBe(true);
      const foodContact = result.violations.find((v) => v.rule_code === 'FDA-1');
      expect(foodContact?.severity).toBe('critical');
      expect(foodContact?.material_code).toBe('PET-1');
    });

    it('escalates non-mandatory findings to major rather than critical', () => {
      const euSpec = {
        product_category: 'beverage',
        markets: ['EU'],
        food_contact: false,
        materials: [
          { material_code: 'WD-1', category: 'wood', recyclable: true, food_contact_grade: true },
        ],
      };
      const result = complianceCheck(euSpec, rules, asOf);
      // EPR-1 applies everywhere, FSC-1 only to the EU market.
      expect(result.applicable_rule_codes).toEqual(['EPR-1', 'FSC-1']);
      expect(result.violations).toHaveLength(2);
      // Non-mandatory findings keep their declared severity (major for the
      // substrate gap, minor for the missing evidence pack).
      expect(result.violations.map((v) => v.severity)).toEqual(['major', 'minor']);
      expect(result.blocking_count).toBe(0);
    });

    it('flags materials below the recycled-content target', () => {
      const result = complianceCheck(spec, rules, asOf);
      const epr = result.violations.find((v) => v.rule_code === 'EPR-1');
      expect(epr?.message).toContain('below the 30% target');
      expect(result.violations.every((v) => v.evidence_required || v.rule_code === 'EPR-1')).toBe(
        true,
      );
    });

    it('raises the strongest severity available in the list', () => {
      const result = complianceCheck(spec, rules, asOf);
      expect(highestSeverity(result.violations)).toBe('critical');
      expect(highestSeverity([])).toBeNull();
    });

    it('is satisfied once every violation is cleared', () => {
      const good = complianceCheck(
        {
          product_category: 'beverage',
          markets: ['US'],
          food_contact: true,
          recycled_content_target_pct: 30,
          evidence_codes: ['FDA-1'],
          materials: [
            {
              material_code: 'PET-1',
              category: 'plastic',
              recycled_content_pct: 40,
              recyclable: true,
              food_contact_grade: true,
            },
          ],
        },
        rules,
        asOf,
      );
      expect(good.compliant).toBe(true);
      expect(good.violation_count).toBe(0);
      expect(good.blocking_count).toBe(0);
    });

    it('ignores rules that are not yet in force', () => {
      const result = complianceCheck(
        { product_category: 'beverage', markets: ['US'], materials: [] },
        [rules[4]],
        new Date('2026-06-01T00:00:00.000Z'),
      );
      expect(result.applicable_rule_codes).toEqual([]);
      expect(result.compliant).toBe(true);
    });

    it('requires a child-resistant declaration for pharma specifications', () => {
      const result = complianceCheck(
        {
          product_category: 'pharma',
          markets: ['US'],
          child_resistant: false,
          materials: [
            { material_code: 'HD-1', category: 'plastic', recyclable: true, food_contact_grade: true },
          ],
        },
        rules,
        asOf,
      );
      const child = result.violations.find((v) => v.regulation === 'child_resistant');
      expect(child?.severity).toBe('critical');
    });
  });

  describe('testPassRate', () => {
    it('counts outcomes and derives the pass rate', () => {
      const rate = testPassRate([
        { result: 'pass' },
        { result: 'pass' },
        { result: 'fail' },
        { result: 'conditional' },
        { result: 'pass' },
      ]);
      expect(rate).toEqual({
        total: 5,
        passed: 3,
        failed: 1,
        conditional: 1,
        pass_rate: 60,
      });
    });

    it('treats a spec with no tests as fully passing', () => {
      expect(testPassRate([])).toEqual({
        total: 0,
        passed: 0,
        failed: 0,
        conditional: 0,
        pass_rate: 100,
      });
    });
  });

  describe('istaVolumeScore', () => {
    it('weights verified behaviour above packaging geometry', () => {
      expect(
        istaVolumeScore({ pass_rate_pct: 100, cube_utilization_pct: 80, unit_load_efficiency_pct: 60 }),
      ).toBe(85);
    });

    it('caps the score when a distribution test failed', () => {
      const capped = istaVolumeScore({
        pass_rate_pct: 100,
        cube_utilization_pct: 90,
        unit_load_efficiency_pct: 90,
        has_failed_test: true,
      });
      expect(capped).toBe(49);
    });

    it('degrades with a lower pass rate at constant geometry', () => {
      const high = istaVolumeScore({
        pass_rate_pct: 100,
        cube_utilization_pct: 70,
        unit_load_efficiency_pct: 70,
      });
      const low = istaVolumeScore({
        pass_rate_pct: 50,
        cube_utilization_pct: 70,
        unit_load_efficiency_pct: 70,
      });
      expect(high).toBeGreaterThan(low);
    });
  });
});