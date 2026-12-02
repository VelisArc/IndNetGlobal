import {
  capExamples,
  computeQualityScore,
  contactSimilarity,
  diceCoefficient,
  gradeFor,
  isPresent,
  isSafePattern,
  normalizeKey,
  recordSimilarity,
  round,
  SEVERITY_WEIGHTS,
} from './governance-math.util';

describe('governance math', () => {
  describe('normalizeKey', () => {
    it('folds case, whitespace and punctuation', () => {
      expect(normalizeKey('  Acme   Widgets,  Inc ')).toBe('acme widgets inc');
    });

    it('keeps email/domain punctuation so identifiers stay distinguishable', () => {
      expect(normalizeKey('Ops@Acme.Test')).toBe('ops@acme.test');
    });

    it('returns an empty string for missing values', () => {
      expect(normalizeKey(undefined)).toBe('');
      expect(normalizeKey(null)).toBe('');
    });
  });

  describe('diceCoefficient', () => {
    it('is 1 for identical keys', () => {
      expect(diceCoefficient('Acme Widgets', 'acme widgets')).toBe(1);
    });

    it('scores near matches above unrelated strings', () => {
      const near = diceCoefficient('Acme Widgets Inc', 'Acme Widget Pvt Inc');
      const far = diceCoefficient('Acme Widgets Inc', 'Globex Manufacturing');
      expect(near).toBeGreaterThan(far);
      expect(near).toBeLessThan(1);
    });

    it('never exceeds 1 or drops below 0', () => {
      expect(diceCoefficient('a', 'a')).toBe(1);
      expect(diceCoefficient('', '')).toBe(0);
      expect(diceCoefficient('abc', 'xyz')).toBeGreaterThanOrEqual(0);
      expect(diceCoefficient('abc', 'xyz')).toBeLessThanOrEqual(1);
    });
  });

  describe('contactSimilarity', () => {
    it('ignores formatting noise in phone numbers', () => {
      expect(contactSimilarity('90000 00000', '9000000000')).toBe(1);
    });

    it('tolerates a country-code prefix difference', () => {
      expect(contactSimilarity('9000000000', '+91 9000000000')).toBe(0.9);
    });

    it('does not match different numbers', () => {
      expect(contactSimilarity('9000000000', '9111111111')).toBeLessThan(0.5);
    });
  });

  describe('recordSimilarity', () => {
    const fields = [
      { key: 'name', label: 'Name', weight: 6 },
      { key: 'email', label: 'Email', weight: 10, kind: 'code' as const },
    ];

    it('is 1 for an identical record pair', () => {
      const record = { name: 'Acme Widgets', email: 'ops@acme.test' };
      expect(recordSimilarity(record, { ...record }, fields).score).toBe(1);
    });

    it('excludes empty fields from both sides', () => {
      const outcome = recordSimilarity(
        { name: 'Acme Widgets', email: '' },
        { name: 'Acme Widgets', email: null },
        fields,
      );
      // Only `name` is comparable, and it matches exactly.
      expect(outcome.score).toBe(1);
      expect(outcome.reasons).toHaveLength(1);

      const empty = recordSimilarity({ name: '', email: undefined }, { name: null, email: '' }, fields);
      expect(empty.score).toBe(0);
      expect(empty.reasons).toHaveLength(0);
    });

    it('ignores identifier fields that only share a prefix', () => {
      const outcome = recordSimilarity(
        { name: 'Acme', email: 'AB-1000@x.test' },
        { name: 'Acme', email: 'AB-2000@x.test' },
        fields,
      );
      expect(outcome.score).toBeLessThan(0.7);
    });

    it('reports which fields matched', () => {
      const outcome = recordSimilarity(
        { name: 'Acme Widgets', email: 'ops@acme.test' },
        { name: 'Acme Widget', email: 'ops@acme.test' },
        fields,
      );
      expect(outcome.reasons.map((reason) => reason.key).sort()).toEqual(['email', 'name']);
    });
  });

  describe('gradeFor', () => {
    it('maps scores to A-F', () => {
      expect(gradeFor(95)).toBe('A');
      expect(gradeFor(85)).toBe('B');
      expect(gradeFor(72)).toBe('C');
      expect(gradeFor(61)).toBe('D');
      expect(gradeFor(40)).toBe('F');
    });

    it('clamps out-of-range input', () => {
      expect(gradeFor(-10)).toBe('F');
      expect(gradeFor(150)).toBe('A');
      expect(gradeFor(Number.NaN)).toBe('F');
    });
  });

  describe('computeQualityScore', () => {
    it('is 100 when every rule passes', () => {
      const result = computeQualityScore(
        [
          {
            rule_id: 'r1',
            field_key: 'sku',
            dimension: 'completeness',
            severity: 'critical',
            weight: 10,
            evaluated: 10,
            passed: 10,
            failed: 0,
            examples: [],
          },
        ],
        { records_evaluated: 10, records_passed: 10 },
      );
      expect(result.score).toBe(100);
      expect(result.grade).toBe('A');
      expect(result.records_passed).toBe(10);
    });

    it('is 0 when every rule fails', () => {
      const result = computeQualityScore(
        [
          {
            rule_id: 'r1',
            field_key: 'sku',
            dimension: 'completeness',
            severity: 'high',
            weight: 10,
            evaluated: 10,
            passed: 0,
            failed: 10,
            examples: [],
          },
        ],
        { records_evaluated: 10, records_passed: 0 },
      );
      expect(result.score).toBe(0);
      expect(result.grade).toBe('F');
      expect(result.total_cost).toBe(SEVERITY_WEIGHTS.high * 10);
    });

    it('weights heavier rules more', () => {
      const result = computeQualityScore([
        {
          rule_id: 'heavy',
          field_key: 'sku',
          dimension: 'completeness',
          severity: 'low',
          weight: 10,
          evaluated: 10,
          passed: 10,
          failed: 0,
          examples: [],
        },
        {
          rule_id: 'light',
          field_key: 'name',
          dimension: 'completeness',
          severity: 'low',
          weight: 1,
          evaluated: 10,
          passed: 0,
          failed: 10,
          examples: [],
        },
      ]);
      expect(result.score).toBeCloseTo((10 / 11) * 100, 1);
    });

    it('scores dimensions independently', () => {
      const result = computeQualityScore([
        {
          rule_id: 'r1',
          field_key: 'email',
          dimension: 'validity',
          severity: 'medium',
          weight: 5,
          evaluated: 4,
          passed: 4,
          failed: 0,
          examples: [],
        },
        {
          rule_id: 'r2',
          field_key: 'email',
          dimension: 'uniqueness',
          severity: 'medium',
          weight: 5,
          evaluated: 4,
          passed: 2,
          failed: 2,
          examples: [],
        },
      ]);
      expect(result.dimension_scores.validity).toBe(100);
      expect(result.dimension_scores.uniqueness).toBe(50);
      expect(result.dimension_scores.completeness).toBe(0);
    });

    it('never reports more passing records than were evaluated', () => {
      const result = computeQualityScore([], { records_evaluated: 5, records_passed: 99 });
      expect(result.records_passed).toBe(5);
    });
  });

  describe('guards', () => {
    it('knows a populated value from a placeholder', () => {
      expect(isPresent('Acme')).toBe(true);
      expect(isPresent(0)).toBe(true);
      expect(isPresent(['a'])).toBe(true);
      expect(isPresent(undefined)).toBe(false);
      expect(isPresent('')).toBe(false);
      expect(isPresent('   ')).toBe(false);
      expect(isPresent('n/a')).toBe(false);
      expect(isPresent([])).toBe(false);
    });

    it('rejects catastrophic and malformed patterns', () => {
      expect(isSafePattern('^[A-Z]{2}$')).toBe(true);
      expect(isSafePattern('([unclosed')).toBe(false);
    });

    it('caps the stored example list', () => {
      expect(capExamples(['a', 'b', 'c', 'd', 'e', 'f', 'g'], 3)).toEqual(['a', 'b', 'c']);
    });
  });

  describe('round', () => {
    it('is deterministic to two decimals', () => {
      expect(round(0.1 + 0.2, 2)).toBe(0.3);
      expect(round(1.005, 2)).toBe(1);
    });
  });
});