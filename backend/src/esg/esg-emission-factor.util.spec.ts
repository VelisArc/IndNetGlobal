import {
  convertToFactorUnit,
  computeEmissions,
  defaultScopeForActivity,
  listEmissionFactors,
  matchEmissionFactor,
  resolveEmissionFactor,
} from './esg-emission-factor.util';

describe('esg emission factors', () => {
  it('lists every seeded reference factor with its source label', () => {
    const factors = listEmissionFactors();
    expect(factors.length).toBeGreaterThanOrEqual(8);
    for (const row of factors) {
      expect(row.emission_factor).toBeGreaterThan(0);
      expect(row.source.length).toBeGreaterThan(5);
      expect(row.factor_unit.length).toBeGreaterThan(1);
    }
    const keys = factors.map((f) => f.key);
    expect(keys).toContain('freight:road');
    expect(keys).toContain('freight:sea');
    expect(keys).toContain('fuel:diesel');
    expect(keys).toContain('fuel:natural_gas');
    expect(keys).toContain('electricity:electricity');
    expect(keys).toContain('business_travel:air');
    expect(keys).toContain('waste:other');
  });

  it('resolves the documented road freight factor', () => {
    const resolved = resolveEmissionFactor('freight', 'road');
    expect(resolved.emission_factor).toBe(0.104);
    expect(resolved.factor_unit).toBe('tonne_km');
    expect(resolved.source).toBe('DEFRA / GLEC Framework road average');
    expect(resolved.canonical_mode).toBe('road');
  });

  it('resolves fuel kinds separately from the canonical mode', () => {
    expect(resolveEmissionFactor('fuel', 'diesel').emission_factor).toBe(2.68);
    expect(resolveEmissionFactor('fuel', 'petrol').emission_factor).toBe(2.31);
    const gas = resolveEmissionFactor('fuel', 'natural_gas');
    expect(gas.emission_factor).toBe(0.183);
    expect(gas.factor_unit).toBe('kwh');
    expect(gas.canonical_mode).toBe('other');
    // Canonical mode + explicit fuel kind also resolves.
    expect(resolveEmissionFactor('fuel', 'other', 'petrol').emission_factor).toBe(2.31);
  });

  it('rejects an activity/mode combination with no reference factor', () => {
    expect(() => resolveEmissionFactor('freight', 'pipeline')).toThrow(
      /No reference emission factor/,
    );
    expect(() => resolveEmissionFactor('nonsense', 'road')).toThrow();
  });

  it('converts between distance, mass and count units', () => {
    expect(convertToFactorUnit(1000, 'kg_km', 'tonne_km')).toBe(1);
    expect(convertToFactorUnit(2, 'tonne_km', 'kg_km')).toBe(2000);
    expect(convertToFactorUnit(5, 'tonne', 'tonne')).toBe(5);
    // 1 piece at the 1 kg default fallback is 0.001 tonne.
    expect(convertToFactorUnit(1, 'pcs', 'tonne')).toBe(0.001);
    // Configurable piece weight overrides the fallback.
    expect(convertToFactorUnit(250, 'pcs', 'kg', { piece_weight_kg: 0.4 })).toBe(100);
    expect(convertToFactorUnit(1, 'tonne', 'kg')).toBe(1000);
    expect(() => convertToFactorUnit(10, 'litre', 'tonne_km')).toThrow(
      /not dimensionally compatible/,
    );
  });

  it('computes emissions from activity data', () => {
    const freight = computeEmissions('freight', 'road', 500, 'tonne_km');
    expect(freight.emissions_kgco2e).toBe(52);
    expect(freight.factor_unit).toBe('tonne_km');

    // kg_km input is converted to tonne_km first.
    expect(computeEmissions('freight', 'sea', 500000, 'kg_km').emissions_kgco2e).toBe(5.5);

    expect(computeEmissions('electricity', 'electricity', 1000, 'kwh').emissions_kgco2e).toBe(710);
    expect(computeEmissions('fuel', 'diesel', 100, 'litre').emissions_kgco2e).toBe(268);
    expect(computeEmissions('waste', 'other', 2, 'tonne').emissions_kgco2e).toBe(934);
  });

  it('computes freight tonne-km and defaults scopes per activity', () => {
    expect(
      computeEmissions('freight', 'air', 12, 'tonne_km').emissions_kgco2e,
    ).toBe(7.224);
    expect(defaultScopeForActivity('electricity')).toBe('scope2');
    expect(defaultScopeForActivity('freight')).toBe('scope3');
    expect(defaultScopeForActivity('fuel')).toBe('scope1');
  });

  it('identifies the table row behind a stored figure', () => {
    const row = matchEmissionFactor(0.104, 'tonne_km');
    expect(row?.label).toBe('Road freight');
    expect(matchEmissionFactor(999, 'litre')).toBeNull();
    expect(matchEmissionFactor(Number.NaN, 'litre')).toBeNull();
  });
});