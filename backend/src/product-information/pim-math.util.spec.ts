import {
  buildVariantMatrix,
  completenessScore,
  diffRecords,
  mapChannelPayload,
  qualityGrade,
  validateAttributes,
} from './pim-math.util';

const rules = [
  { code: 'material', data_type: 'enum' as const, required: true, allowed_values: ['steel', 'copper'] },
  { code: 'weight', data_type: 'number' as const, required: true, min_value: 1, max_value: 100 },
  { code: 'rohs', data_type: 'boolean' as const, required: false },
  { code: 'spec', data_type: 'text' as const, required: false, validation_regex: '^[A-Z]{2}-\\d+$' },
];

describe('PIM arithmetic and rules', () => {
  it('validates types, ranges, enums and formats', () => {
    const issues = validateAttributes(rules, {
      material: 'gold',
      weight: 500,
      rohs: 'yes',
      spec: 'bad',
      mystery: 'x',
    });
    expect(issues.map((issue) => issue.code)).toEqual(
      expect.arrayContaining(['material', 'weight', 'rohs', 'spec', 'mystery']),
    );
    expect(issues.filter((issue) => issue.severity === 'error').length).toBe(4);
    expect(validateAttributes(rules, { material: 'steel', weight: 10, spec: 'AB-12' })).toEqual([]);
  });

  it('scores completeness across core, attributes, media and translations', () => {
    const result = completenessScore({
      rules,
      attributes: { material: 'steel', weight: 5 },
      title: 'Bearing',
      description: 'Precision bearing',
      brand: 'Acme',
      category_code: 'BEARINGS',
      media_count: 1,
      translation_locales: ['en'],
    });
    expect(result.score).toBe(80);
    expect(result.grade).toBe('B');
    expect(result.missing).toEqual(expect.arrayContaining(['rohs', 'spec']));
  });

  it('grades scores into bands', () => {
    expect(['A', 'B', 'C', 'D', 'E', 'F']).toContain(qualityGrade(75));
    expect(qualityGrade(95)).toBe('A');
    expect(qualityGrade(10)).toBe('F');
  });

  it('builds a capped deterministic variant matrix', () => {
    const result = buildVariantMatrix(
      [
        { name: 'size', values: ['S', 'M', 'L'] },
        { name: 'color', values: ['red', 'blue'] },
      ],
      'bearing',
    );
    expect(result.total).toBe(6);
    expect(result.variants).toHaveLength(6);
    expect(result.variants[0]).toEqual({ sku: 'BEARING-001', options: { size: 'S', color: 'red' } });

    const capped = buildVariantMatrix(
      [{ name: 'x', values: Array.from({ length: 10 }, (_, i) => String(i)) }],
      'X',
      3,
    );
    expect(capped.total).toBe(10);
    expect(capped.variants).toHaveLength(3);
    expect(capped.truncated).toBe(true);
  });

  it('diffs only whitelisted fields', () => {
    const changes = diffRecords(
      { title: 'Old' },
      { title: 'New', status: 'published' },
      ['title'],
    );
    expect(changes).toEqual([{ field: 'title', before: 'Old', after: 'New' }]);
  });

  it('maps a channel payload and blocks on missing required attributes', () => {
    const ready = mapChannelPayload({
      record: { title: 'Bearing', status: 'approved' },
      attributes: { material: 'steel' },
      translation: { title: 'Rodamiento' },
      fieldMapping: { title: 'name', material: 'material', status: 'state' },
      requiredAttributes: ['material'],
      locale: 'es',
    });
    expect(ready.ready).toBe(true);
    expect(ready.payload).toEqual({ name: 'Rodamiento', material: 'steel', state: 'approved' });

    const blocked = mapChannelPayload({
      record: { title: 'Bearing' },
      attributes: {},
      fieldMapping: { title: 'name' },
      requiredAttributes: ['material'],
      locale: 'en',
    });
    expect(blocked.ready).toBe(false);
    expect(blocked.missing).toEqual(['material']);
  });
});
