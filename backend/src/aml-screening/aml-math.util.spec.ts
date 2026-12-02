import {
  customerRiskScore,
  jaccard,
  levenshtein,
  matchStatus,
  nameSimilarity,
  normalizeName,
  riskRatingFromScore,
  screeningSummary,
  structuringDetected,
} from './aml-math.util';

describe('aml math', () => {
  it('normalizes names by stripping punctuation and collapsing spaces', () => {
    expect(normalizeName('  O’Brien,  John-Paul  ')).toBe('O BRIEN JOHN PAUL');
    expect(normalizeName('José  García')).toBe('JOSE GARCIA');
  });

  it('computes jaccard token overlap', () => {
    expect(jaccard('alpha beta gamma', 'beta gamma delta')).toBeCloseTo(0.4, 5);
    expect(jaccard('', 'anything')).toBe(0);
  });

  it('computes levenshtein edit distance on normalized strings', () => {
    expect(levenshtein('kitten', 'sitting')).toBe(3);
    expect(levenshtein('', 'abc')).toBe(3);
  });

  it('scores exact and fuzzy name matches', () => {
    expect(nameSimilarity('Acme Corporation', 'ACME CORPORATION')).toBe(1);
    expect(nameSimilarity('Acme Corporation', 'Acme Corporations')).toBeGreaterThan(0.9);
    expect(nameSimilarity('Acme Corporation', 'Globex Industries')).toBeLessThan(0.5);
    expect(nameSimilarity('', 'Acme')).toBe(0);
  });

  it('maps scores to clear, potential and confirmed bands', () => {
    expect(matchStatus(0.95)).toBe('confirmed');
    expect(matchStatus(0.7)).toBe('potential');
    expect(matchStatus(0.2)).toBe('clear');
  });

  it('computes a weighted customer risk score with uplifts', () => {
    const base = customerRiskScore({ country_risk: 100, product_risk: 100, volume_risk: 100 });
    expect(base).toBe(80);
    expect(customerRiskScore({ country_risk: 100, product_risk: 100, volume_risk: 100, pep: true })).toBe(95);
    expect(customerRiskScore({ country_risk: 0, product_risk: 0, volume_risk: 0, sanctions_hit: true })).toBe(100);
  });

  it('maps risk scores to ratings', () => {
    expect(riskRatingFromScore(85)).toBe('prohibited');
    expect(riskRatingFromScore(60)).toBe('high');
    expect(riskRatingFromScore(35)).toBe('medium');
    expect(riskRatingFromScore(10)).toBe('low');
  });

  it('detects structuring just below the reporting threshold', () => {
    expect(structuringDetected([9000, 9500, 8800], 10000)).toBe(true);
    expect(structuringDetected([9000, 9500], 10000)).toBe(false);
    expect(structuringDetected([5000, 1000, 2000], 10000)).toBe(false);
    expect(structuringDetected([9000, 9500, 8800], 0)).toBe(false);
  });

  it('summarises a screening score', () => {
    const summary = screeningSummary({ score: 0.9 });
    expect(summary.status).toBe('confirmed');
    expect(summary.requires_review).toBe(true);
    expect(screeningSummary({ score: 0.1 }).requires_review).toBe(false);
  });
});