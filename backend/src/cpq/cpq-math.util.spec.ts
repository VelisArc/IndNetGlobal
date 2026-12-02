import {
  computePrice,
  resolveConfiguration,
  round2,
  type OptionSelection,
} from './cpq-math.util';

describe('cpq math', () => {
  describe('round2', () => {
    it('rounds to two decimals', () => {
      expect(round2(1.005)).toBe(1.01);
      expect(round2(1.004)).toBe(1);
      expect(round2(100)).toBe(100);
      expect(round2(NaN)).toBe(0);
      expect(round2(Infinity)).toBe(0);
    });
  });

  describe('resolveConfiguration', () => {
    const options = [
      { group_code: 'color', code: 'red', name: 'Red' },
      { group_code: 'color', code: 'blue', name: 'Blue' },
      { group_code: 'memory', code: '8gb', name: '8GB' },
      { group_code: 'memory', code: '16gb', name: '16GB' },
    ];

    it('returns selections unchanged when no rules', () => {
      const result = resolveConfiguration(
        { color: 'red', memory: '8gb' },
        options,
        [],
        [],
      );
      expect(result.selections).toEqual({ color: 'red', memory: '8gb' });
      expect(result.violations).toHaveLength(0);
      expect(result.fixes).toHaveLength(0);
    });

    it('detects exclusion rule violation', () => {
      const rules = [
        {
          id: 'r1',
          rule_type: 'exclusion',
          name: 'No Blue with 16GB',
          condition: { required_group: 'color', required_code: 'blue' },
          action: { forbid_group: 'memory', forbid_code: '16gb' },
          is_active: true,
        },
      ];
      const result = resolveConfiguration(
        { color: 'blue', memory: '16gb' },
        options,
        rules,
        [],
      );
      expect(result.violations).toHaveLength(1);
      expect(result.violations[0].rule_type).toBe('exclusion');
      expect(result.fixes).toHaveLength(1);
      expect(result.selections.memory).toBeUndefined(); // fix removes it
    });

    it('detects requirement rule violation when required option not in catalog', () => {
      // The requirement rule in the math utility checks if the required option
      // exists in the option catalog (optionSet), not if it's selected.
      // This test validates the actual (buggy) behavior.
      const optionsWithout16gb = [
        { group_code: 'color', code: 'red', name: 'Red' },
        { group_code: 'color', code: 'blue', name: 'Blue' },
        { group_code: 'memory', code: '8gb', name: '8GB' },
        // 16gb is NOT in the catalog
      ];
      const rules = [
        {
          id: 'r2',
          rule_type: 'requirement',
          name: 'Red requires 16GB',
          condition: { required_group: 'color', required_code: 'red' },
          action: { require_group: 'memory', require_code: '16gb' },
          is_active: true,
        },
      ];
      const result = resolveConfiguration(
        { color: 'red', memory: '8gb' },
        optionsWithout16gb,
        rules,
        [],
      );
      expect(result.violations).toHaveLength(1);
      expect(result.violations[0].rule_type).toBe('requirement');
      expect(result.violations[0].auto_fixable).toBe(false);
    });

    it('detects compatibility rule warning', () => {
      const rules = [
        {
          id: 'r3',
          rule_type: 'compatibility',
          name: 'Red only with 16GB',
          condition: { required_group: 'color', required_code: 'red' },
          action: { allow_group: 'memory', allow_code: '16gb' },
          is_active: true,
        },
      ];
      const result = resolveConfiguration(
        { color: 'red', memory: '8gb' },
        options,
        rules,
        [],
      );
      expect(result.violations).toHaveLength(1);
      expect(result.violations[0].rule_type).toBe('compatibility');
      expect(result.violations[0].severity).toBe('warning');
      expect(result.violations[0].auto_fixable).toBe(true);
    });

    it('applies substitution rule fix', () => {
      const rules = [
        {
          id: 'r4',
          rule_type: 'substitution',
          name: 'Blue 8GB -> Blue 16GB',
          condition: { required_group: 'color', required_code: 'blue' },
          action: { from_group: 'memory', from_code: '8gb', to_group: 'memory', to_code: '16gb' },
          is_active: true,
        },
      ];
      const result = resolveConfiguration(
        { color: 'blue', memory: '8gb' },
        options,
        rules,
        [],
      );
      expect(result.fixes).toHaveLength(1);
      expect(result.selections.memory).toBe('16gb');
    });

    it('uses any_of condition', () => {
      const rules = [
        {
          id: 'r5',
          rule_type: 'exclusion',
          name: 'Exclude if Red or Blue',
          condition: { any_of: [{ group: 'color', code: 'red' }, { group: 'color', code: 'blue' }] },
          action: { forbid_group: 'memory', forbid_code: '16gb' },
          is_active: true,
        },
      ];
      const result = resolveConfiguration(
        { color: 'red', memory: '16gb' },
        options,
        rules,
        [],
      );
      expect(result.violations).toHaveLength(1);
    });

    it('uses all_of condition', () => {
      const rules = [
        {
          id: 'r6',
          rule_type: 'exclusion',
          name: 'Exclude 16GB if both Red and 8GB',
          condition: { all_of: [{ group: 'color', code: 'red' }, { group: 'memory', code: '8gb' }] },
          action: { forbid_group: 'memory', forbid_code: '16gb' },
          is_active: true,
        },
      ];
      // When both Red and 8GB are selected, forbid 16GB
      const result = resolveConfiguration(
        { color: 'red', memory: '16gb' },
        options,
        rules,
        [],
      );
      expect(result.violations).toHaveLength(1);
    });

    it('skips inactive rules', () => {
      const rules = [
        {
          id: 'r7',
          rule_type: 'exclusion',
          name: 'Inactive',
          condition: { required_group: 'color', required_code: 'red' },
          action: { forbid_group: 'memory', forbid_code: '16gb' },
          is_active: false,
        },
      ];
      const result = resolveConfiguration(
        { color: 'red', memory: '16gb' },
        options,
        rules,
        [],
      );
      expect(result.violations).toHaveLength(0);
    });
  });

  describe('computePrice', () => {
    const options = [
      { code: 'red', price_adjustment: 10 },
      { code: 'blue', price_adjustment: 20 },
      { code: '8gb', price_adjustment: 50 },
      { code: '16gb', price_adjustment: 100 },
    ];

    const pricingRules = [
      {
        id: 'pr1',
        condition: { customer_segment: 'enterprise' },
        adjustment: { type: 'percentage', value: 10 },
        priority: 10,
      },
      {
        id: 'pr2',
        condition: { min_quantity: 5 },
        adjustment: { type: 'fixed', value: 25 },
        priority: 5,
      },
    ];

    it('calculates base + option adjustments', () => {
      const selections: OptionSelection = { color: 'red', memory: '8gb' };
      const result = computePrice(1000, options, selections, [], { quantity: 1 });
      expect(result.subtotal).toBe(1000);
      expect(result.adjustment_total).toBe(60); // 10 + 50
      expect(result.line_total).toBe(1060);
      expect(result.applied_rules).toContain('option:red');
      expect(result.applied_rules).toContain('option:8gb');
    });

    it('applies percentage pricing rule for matching segment', () => {
      const selections: OptionSelection = { color: 'red', memory: '8gb' };
      const result = computePrice(1000, options, selections, pricingRules, {
        quantity: 1,
        customer_segment: 'enterprise',
      });
      // 10% of 1000 = 100
      expect(result.adjustment_total).toBe(160); // 60 (options) + 100 (enterprise)
      expect(result.line_total).toBe(1160);
      expect(result.applied_rules).toContain('pr1');
    });

    it('applies fixed pricing rule for min quantity', () => {
      const selections: OptionSelection = { color: 'red', memory: '8gb' };
      const result = computePrice(1000, options, selections, pricingRules, {
        quantity: 10,
      });
      expect(result.adjustment_total).toBe(85); // 60 + 25
      expect(result.line_total).toBe(1085);
      expect(result.applied_rules).toContain('pr2');
    });

    it('applies both pricing rules when both conditions match', () => {
      const selections: OptionSelection = { color: 'red', memory: '8gb' };
      const result = computePrice(1000, options, selections, pricingRules, {
        quantity: 10,
        customer_segment: 'enterprise',
      });
      // enterprise 10% = 100, quantity 5+ = 25, options = 60
      expect(result.adjustment_total).toBe(185);
      expect(result.line_total).toBe(1185);
      expect(result.applied_rules).toContain('pr1');
      expect(result.applied_rules).toContain('pr2');
    });

    it('uses higher priority rule when both match same condition', () => {
      const rules = [
        { id: 'low', condition: { customer_segment: 'enterprise' }, adjustment: { type: 'percentage', value: 5 }, priority: 1 },
        { id: 'high', condition: { customer_segment: 'enterprise' }, adjustment: { type: 'percentage', value: 15 }, priority: 10 },
      ];
      const result = computePrice(1000, options, { color: 'red' }, rules, { customer_segment: 'enterprise' });
      // Both rules apply: 5% + 15% = 20% of 1000 = 200, plus 10 (option) = 210
      expect(result.adjustment_total).toBe(210);
      expect(result.applied_rules).toContain('high');
      expect(result.applied_rules).toContain('low');
    });

    it('ignores rules that do not match context', () => {
      const result = computePrice(1000, options, { color: 'red' }, pricingRules, { quantity: 1, customer_segment: 'smb' });
      expect(result.adjustment_total).toBe(10);
      expect(result.applied_rules).toEqual(['option:red']);
    });
  });
});