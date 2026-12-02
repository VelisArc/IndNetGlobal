import {
  COUNTRY_RISK_WEIGHT,
  DEFAULT_THRESHOLDS,
  addressSimilarity,
  countryMatches,
  countryRiskScore,
  csvEscape,
  dispositionForScore,
  eccnControlWeight,
  idNumberSimilarity,
  jaroWinkler,
  levenshtein,
  licenseExpiryState,
  nameSimilarity,
  normalizeText,
  normalizedSimilarity,
  scorePair,
  screenParty,
  toCsv,
  tokenSetRatio,
  tokenize,
} from './trade-compliance-math.util';

describe('TradeComplianceMathUtil', () => {
  describe('normalizeText', () => {
    it('lowercases and strips punctuation', () => {
      expect(normalizeText('ACME Trading, LLC.')).toBe('acme trading llc');
    });

    it('collapses whitespace', () => {
      expect(normalizeText('  Acme   Trading  ')).toBe('acme trading');
    });

    it('handles null and empty input', () => {
      expect(normalizeText(null)).toBe('');
      expect(normalizeText(undefined)).toBe('');
      expect(normalizeText('')).toBe('');
    });

    it('strips diacritics', () => {
      expect(normalizeText('Société Générale')).toBe('societe generale');
    });
  });

  describe('tokenize', () => {
    it('drops single characters as noise', () => {
      expect(tokenize('a acme b trading')).toEqual(['acme', 'trading']);
    });

    it('returns an empty array for empty input', () => {
      expect(tokenize('')).toEqual([]);
    });
  });

  describe('levenshtein', () => {
    it('returns 0 for identical strings', () => {
      expect(levenshtein('abc', 'abc')).toBe(0);
    });

    it('counts single-character edits', () => {
      expect(levenshtein('kitten', 'sitting')).toBe(3);
    });

    it('handles empty strings', () => {
      expect(levenshtein('', 'abc')).toBe(3);
      expect(levenshtein('abc', '')).toBe(3);
    });
  });

  describe('normalizedSimilarity', () => {
    it('is 1 for identical strings', () => {
      expect(normalizedSimilarity('Acme Ltd', 'acme ltd')).toBeCloseTo(1, 6);
    });

    it('is 0 for completely different strings', () => {
      expect(normalizedSimilarity('aaaa', 'bbbb')).toBe(0);
    });

    it('is between 0 and 1 for partial matches', () => {
      const score = normalizedSimilarity('acme trading', 'acme holding');
      expect(score).toBeGreaterThan(0);
      expect(score).toBeLessThan(1);
    });
  });

  describe('jaroWinkler', () => {
    it('is 1 for identical strings', () => {
      expect(jaroWinkler('acme', 'acme')).toBe(1);
    });

    it('rewards a shared prefix', () => {
      expect(jaroWinkler('acme corporation', 'acme corp')).toBeGreaterThan(
        normalizedSimilarity('acme corporation', 'acme corp'),
      );
    });

    it('is 0 for fully different strings', () => {
      expect(jaroWinkler('aaaa', 'zzzz')).toBe(0);
    });
  });

  describe('tokenSetRatio', () => {
    it('is insensitive to token order', () => {
      expect(tokenSetRatio('ACME TRADING LLC', 'TRADING ACME LLC')).toBeCloseTo(1, 6);
    });

    it('returns 0 when there is no overlap', () => {
      expect(tokenSetRatio('alpha', 'omega')).toBe(0);
    });
  });

  describe('nameSimilarity', () => {
    it('scores an exact normalized match at 1', () => {
      expect(nameSimilarity('Acme Trading LLC', 'ACME TRADING LLC')).toBeCloseTo(1, 6);
    });

    it('scores a transposition highly', () => {
      expect(nameSimilarity('Acem Tradng', 'Acme Trading')).toBeGreaterThan(0.85);
    });

    it('returns 0 when either side is blank', () => {
      expect(nameSimilarity('', 'Acme')).toBe(0);
      expect(nameSimilarity('Acme', '')).toBe(0);
    });
  });

  describe('addressSimilarity', () => {
    it('is 1 for an identical address', () => {
      expect(addressSimilarity('10 Downing Street, London', '10 Downing Street, London')).toBe(1);
    });

    it('penalises a different street number', () => {
      const score = addressSimilarity('10 Downing Street, London', '11 Downing Street, London');
      expect(score).toBeLessThan(0.95);
    });

    it('returns 0 when an address is missing', () => {
      expect(addressSimilarity('', '10 Downing Street')).toBe(0);
    });
  });

  describe('idNumberSimilarity', () => {
    it('ignores formatting differences', () => {
      expect(idNumberSimilarity('GB-123-456', 'gb123456')).toBe(1);
    });

    it('scores different identifiers low', () => {
      expect(idNumberSimilarity('123456', '654321')).toBeLessThan(0.5);
    });
  });

  describe('countryMatches', () => {
    it('matches equal codes', () => {
      expect(countryMatches('GB', 'gb')).toBe(true);
    });

    it('reports a mismatch', () => {
      expect(countryMatches('GB', 'IR')).toBe(false);
    });

    it('returns null when a code is unknown', () => {
      expect(countryMatches('GB', undefined)).toBeNull();
    });
  });

  describe('scorePair', () => {
    const party = {
      id: 'p1',
      name: 'Acme Trading LLC',
      aliases: ['Acme Trading Ltd'],
      address: '10 Downing Street, London',
      country: 'GB',
      id_numbers: 'GB123456',
    };

    it('produces an exact match for identical data', () => {
      const result = scorePair(
        {
          name: 'Acme Trading LLC',
          address: '10 Downing Street, London',
          country: 'GB',
          id_numbers: 'GB123456',
        },
        party,
      );
      expect(result.score).toBeGreaterThan(0.95);
      expect(result.matchType).toBe('exact');
    });

    it('matches through an alias', () => {
      const result = scorePair({ name: 'Acme Trading Ltd' }, party);
      expect(result.matchType).toBe('alias');
      expect(result.score).toBeGreaterThan(0.6);
    });

    it('reports a low score for unrelated data', () => {
      const result = scorePair(
        { name: 'Sunrise Bakery', country: 'FR' },
        party,
      );
      expect(result.score).toBeLessThan(DEFAULT_THRESHOLDS.report / 100);
    });

    it('lists the fields that produced the score', () => {
      const result = scorePair({ name: 'Acme Trading LLC', country: 'GB' }, party);
      const fields = result.fields.map((f) => f.field);
      expect(fields).toContain('name');
      expect(fields).toContain('country');
    });
  });

  describe('screenParty', () => {
    const parties = [
      { id: 'p1', name: 'Acme Trading LLC', country: 'GB', list_type: 'sdn' },
      { id: 'p2', name: 'Globex Corporation', country: 'US', list_type: 'el' },
      { id: 'p3', name: 'Initech Ltd', country: 'DE', list_type: 'sdn' },
    ];

    it('returns only matches at or above the reporting threshold', () => {
      const results = screenParty({ name: 'Acme Trading LLC' }, parties);
      expect(results.length).toBeGreaterThan(0);
      expect(results.every((r) => r.score >= DEFAULT_THRESHOLDS.report)).toBe(true);
    });

    it('ranks the strongest match first', () => {
      const results = screenParty({ name: 'Acme Trading LLC' }, parties);
      expect(results[0].party_id).toBe('p1');
    });

    it('returns nothing for an unrelated name', () => {
      const results = screenParty({ name: 'Totally Unrelated Bakery' }, parties);
      expect(results.length).toBe(0);
    });

    it('honours the maximum comparison budget', () => {
      const many = Array.from({ length: 100 }, (_, i) => ({
        id: `x${i}`,
        name: `Company ${i}`,
      }));
      const results = screenParty({ name: 'Company 5' }, many, { maxComparisons: 10 });
      expect(results.length).toBeLessThanOrEqual(10);
    });
  });

  describe('dispositionForScore', () => {
    it('maps a high score to a confirmed match', () => {
      expect(dispositionForScore(97)).toBe('confirmed_match');
    });

    it('maps a medium score to a potential match', () => {
      expect(dispositionForScore(85)).toBe('potential_match');
    });

    it('maps a low score to clear', () => {
      expect(dispositionForScore(40)).toBe('clear');
    });
  });

  describe('countryRiskScore', () => {
    it('uses the band weight as a floor', () => {
      expect(countryRiskScore('high', false, [])).toBe(COUNTRY_RISK_WEIGHT.high);
    });

    it('adds pressure for sanctions programmes', () => {
      expect(countryRiskScore('medium', false, ['a', 'b'])).toBeGreaterThan(
        COUNTRY_RISK_WEIGHT.medium,
      );
    });

    it('never lets programmes cancel an embargo', () => {
      expect(countryRiskScore('embargoed', true, ['x'])).toBe(100);
    });

    it('caps the score at 100', () => {
      expect(countryRiskScore('embargoed', true, ['a', 'b', 'c', 'd', 'e'])).toBeLessThanOrEqual(100);
    });
  });

  describe('licenseExpiryState', () => {
    const now = new Date('2026-06-01T00:00:00Z');

    it('reports a valid license', () => {
      const state = licenseExpiryState('2026-01-01', '2027-01-01', now);
      expect(state.status).toBe('valid');
      expect(state.days_remaining).toBeGreaterThan(0);
    });

    it('reports a license expiring soon', () => {
      const state = licenseExpiryState('2026-01-01', '2026-06-10', now, 30);
      expect(state.status).toBe('expiring');
    });

    it('reports an expired license', () => {
      const state = licenseExpiryState('2025-01-01', '2026-05-01', now);
      expect(state.status).toBe('expired');
      expect(state.days_remaining).toBeLessThan(0);
    });

    it('reports a not-yet-valid license', () => {
      const state = licenseExpiryState('2026-09-01', null, now);
      expect(state.status).toBe('not_yet_valid');
    });

    it('treats a license without dates as valid', () => {
      const state = licenseExpiryState(null, null, now);
      expect(state.status).toBe('valid');
    });
  });

  describe('eccnControlWeight', () => {
    it('gives EAR99 no control weight', () => {
      expect(eccnControlWeight('EAR99')).toBe(0);
    });

    it('weights the Commerce Control List', () => {
      expect(eccnControlWeight('CCL')).toBe(60);
    });

    it('weights ITAR highest', () => {
      expect(eccnControlWeight('ITAR')).toBeGreaterThan(60);
    });

    it('returns 0 for a missing ECCN', () => {
      expect(eccnControlWeight(null)).toBe(0);
    });
  });

  describe('csv helpers', () => {
    it('quotes cells containing commas', () => {
      expect(csvEscape('a,b')).toBe('"a,b"');
    });

    it('escapes embedded quotes', () => {
      expect(csvEscape('say "hi"')).toBe('"say ""hi"""');
    });

    it('renders null as an empty cell', () => {
      expect(csvEscape(null)).toBe('');
    });

    it('builds a CRLF separated document', () => {
      const csv = toCsv(['a', 'b'], [[1, 'x']]);
      expect(csv).toBe('a,b\r\n1,x');
    });
  });
});
