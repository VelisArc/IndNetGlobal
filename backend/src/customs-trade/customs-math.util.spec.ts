import {
  assessableValue,
  canonicalHsCode,
  computeDuty,
  declarationRisk,
  isDeMinimis,
  isValidHsCode,
  normalizePartyName,
  originValidity,
  round2,
  screenParty,
} from './customs-math.util';

describe('customs math', () => {
  it('adds freight and insurance only when the incoterm excludes them', () => {
    const fob = assessableValue({
      invoice_value: 1000, freight: 100, insurance: 50, incoterm: 'FOB',
    });
    expect(fob.assessable_foreign).toBe(1150);
    const cif = assessableValue({
      invoice_value: 1000, freight: 100, insurance: 50, incoterm: 'CIF',
    });
    expect(cif.assessable_foreign).toBe(1000);
    const converted = assessableValue({
      invoice_value: 1000, currency_rate: 83.5, incoterm: 'EXW',
    });
    expect(converted.assessable_local).toBe(83500);
  });

  it('charges duty and cess on value, tax on duty-inclusive base', () => {
    const result = computeDuty({
      assessable_value: 10000,
      duty_rate_pct: 10,
      tax_rate_pct: 12,
      cess_rate_pct: 2,
    });
    expect(result).toMatchObject({
      duty_amount: 1000,
      cess_amount: 20,
      tax_amount: 1320,
      total_payable: 2340,
    });
  });

  it('applies de minimis thresholds', () => {
    expect(isDeMinimis(100, 200)).toBe(true);
    expect(isDeMinimis(300, 200)).toBe(false);
    expect(isDeMinimis(100, 0)).toBe(false);
  });

  it('validates and canonicalises HS codes', () => {
    expect(isValidHsCode('8517.62.00')).toBe(true);
    expect(isValidHsCode('123')).toBe(false);
    expect(canonicalHsCode('8517.62.00')).toBe('85176200');
  });

  it('normalises legal suffixes before screening', () => {
    expect(normalizePartyName('Acme Trading Private Limited')).toEqual(['ACME', 'TRADING']);
  });

  it('blocks an exact watchlist name only with strong overlap', () => {
    const watchlist = [{ name: 'Global Materials Trading LLC', country: 'IR', program: 'SDN' }];
    const blocked = screenParty('Global Materials Trading', 'IR', watchlist);
    expect(blocked.disposition).toBe('blocked');
    const clear = screenParty(' unrelated vendor ', 'DE', watchlist);
    expect(clear.disposition).toBe('clear');
  });

  it('classifies certificate validity', () => {
    const now = new Date('2026-06-01T00:00:00Z');
    expect(originValidity('2026-01-01', '2026-12-01', now)).toBe('valid');
    expect(originValidity('2026-01-01', '2026-06-15', now)).toBe('expiring');
    expect(originValidity('2025-01-01', '2026-01-01', now)).toBe('expired');
    expect(originValidity(null, null, now)).toBe('not_issued');
  });

  it('builds an additive risk score with reasons', () => {
    const result = declarationRisk({
      restricted_hs: true,
      license_required: false,
      screening_score: 90,
      origin_status: 'valid',
      duty_unpaid: false,
      missing_documents: 1,
    });
    expect(result.score).toBe(80);
    expect(result.band).toBe('critical');
    expect(result.reasons).toContain('restricted classification');
    expect(round2(result.score)).toBe(80);
  });
});
