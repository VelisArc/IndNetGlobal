/**
 * Pure export-control & sanctions screening mathematics.
 *
 * No I/O, no database, no framework dependencies — every function here is a
 * pure transformation that can be unit-tested exhaustively. The screening
 * service composes these primitives; the service decides what is a hit, the
 * maths only produces an honest, explainable score.
 *
 * Design rules:
 *  - Scores are always in [0, 1] internally and scaled to 0-100 at the edge.
 *  - A missing value never silently becomes a match: absent fields are simply
 *    not compared, so a partial record can only produce a *weaker* score.
 *  - Every non-exact match reports which field produced it, because a
 *    compliance analyst must be able to justify a disposition.
 */

/** Strip diacritics, punctuation and casing so names compare structurally. */
export function normalizeText(input: string | null | undefined): string {
  if (!input) return '';
  return String(input)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Tokenize a normalized string; single characters are dropped as noise. */
export function tokenize(input: string | null | undefined): string[] {
  const normalized = normalizeText(input);
  if (!normalized) return [];
  return normalized.split(' ').filter((t) => t.length > 1);
}

/** Standard Levenshtein edit distance (iterative, O(n*m) time, O(min) space). */
export function levenshtein(a: string, b: string): number {
  const s = a ?? '';
  const t = b ?? '';
  if (s === t) return 0;
  if (!s.length) return t.length;
  if (!t.length) return s.length;

  let previous = new Array(t.length + 1);
  let current = new Array(t.length + 1);
  for (let j = 0; j <= t.length; j += 1) previous[j] = j;

  for (let i = 1; i <= s.length; i += 1) {
    current[0] = i;
    for (let j = 1; j <= t.length; j += 1) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      current[j] = Math.min(current[j - 1] + 1, previous[j] + 1, previous[j - 1] + cost);
    }
    const swap = previous;
    previous = current;
    current = swap;
  }
  return previous[t.length];
}

/** Levenshtein similarity in [0, 1]. */
export function normalizedSimilarity(a: string, b: string): number {
  const s = normalizeText(a);
  const t = normalizeText(b);
  if (!s && !t) return 1;
  if (!s || !t) return 0;
  const distance = levenshtein(s, t);
  return 1 - distance / Math.max(s.length, t.length);
}

/**
 * Jaro-Winkler similarity with the standard 0.7 prefix boost.
 * Strong on transpositions and single-character typos, which is exactly how
 * sanctioned-party names are misspelled in real onboarding data.
 */
export function jaroWinkler(a: string, b: string): number {
  const s = normalizeText(a);
  const t = normalizeText(b);
  if (!s && !t) return 1;
  if (!s || !t) return 0;
  if (s === t) return 1;

  const matchDistance = Math.max(0, Math.floor(Math.max(s.length, t.length) / 2) - 1);
  const sMatches = new Array<boolean>(s.length).fill(false);
  const tMatches = new Array<boolean>(t.length).fill(false);

  let matches = 0;
  for (let i = 0; i < s.length; i += 1) {
    const start = Math.max(0, i - matchDistance);
    const end = Math.min(i + matchDistance + 1, t.length);
    for (let j = start; j < end; j += 1) {
      if (tMatches[j] || s[i] !== t[j]) continue;
      sMatches[i] = true;
      tMatches[j] = true;
      matches += 1;
      break;
    }
  }
  if (matches === 0) return 0;

  let transpositions = 0;
  let k = 0;
  for (let i = 0; i < s.length; i += 1) {
    if (!sMatches[i]) continue;
    while (!tMatches[k]) k += 1;
    if (s[i] !== t[k]) transpositions += 1;
    k += 1;
  }
  transpositions /= 2;

  const jaro =
    (matches / s.length + matches / t.length + (matches - transpositions) / matches) / 3;

  let prefix = 0;
  for (let i = 0; i < Math.min(4, s.length, t.length); i += 1) {
    if (s[i] !== t[i]) break;
    prefix += 1;
  }
  return jaro + prefix * 0.1 * (1 - jaro);
}

/**
 * Order-insensitive token overlap (FuzzyWuzzy-style token set ratio).
 * Catches "ACME TRADING LLC" vs "TRADING ACME LLC".
 *
 * Strictly token-based: two names with no shared token score 0 here. The
 * character-level comparison lives in `nameSimilarity`, which is the only
 * place where a transliterated or misspelled name should still register.
 */
export function tokenSetRatio(a: string, b: string): number {
  const ta = tokenize(a);
  const tb = tokenize(b);
  if (!ta.length && !tb.length) return 1;
  if (!ta.length || !tb.length) return 0;

  const setA = new Set(ta);
  const setB = new Set(tb);
  const intersection = [...setA].filter((t) => setB.has(t));
  if (!intersection.length) return 0;

  const sortedIntersection = intersection.slice().sort().join(' ');
  const sortedA = [...setA].sort().join(' ');
  const sortedB = [...setB].sort().join(' ');

  return Math.max(
    normalizedSimilarity(sortedIntersection, sortedA),
    normalizedSimilarity(sortedIntersection, sortedB),
    normalizedSimilarity(sortedA, sortedB),
  );
}

/** Best name similarity across the character and token strategies. */
export function nameSimilarity(a: string, b: string): number {
  if (!normalizeText(a) || !normalizeText(b)) return 0;
  const jw = jaroWinkler(a, b);
  const ts = tokenSetRatio(a, b);
  const lev = normalizedSimilarity(a, b);
  return Math.max(jw, ts * 0.98, lev * 0.95);
}

/**
 * Address comparison. Street numbers and postal codes carry disproportionate
 * weight in real screening, so they are compared separately and blended.
 */
export function addressSimilarity(a: string, b: string): number {
  const sa = normalizeText(a);
  const sb = normalizeText(b);
  if (!sa || !sb) return 0;
  if (sa === sb) return 1;

  const digitsA = (sa.match(/\d+/g) || []).join(' ');
  const digitsB = (sb.match(/\d+/g) || []).join(' ');
  const numericScore =
    digitsA && digitsB ? normalizedSimilarity(digitsA, digitsB) : 0;

  const textScore = tokenSetRatio(sa, sb);
  return textScore * 0.6 + numericScore * 0.4;
}

/** Identity-document comparison: compare on alphanumerics only. */
export function idNumberSimilarity(a: string, b: string): number {
  const sa = normalizeText(a).replace(/\s+/g, '');
  const sb = normalizeText(b).replace(/\s+/g, '');
  if (!sa || !sb) return 0;
  if (sa === sb) return 1;
  return normalizedSimilarity(sa, sb);
}

/** ISO country comparison; unknown codes never count as a match. */
export function countryMatches(a?: string | null, b?: string | null): boolean | null {
  const na = normalizeText(a);
  const nb = normalizeText(b);
  if (!na || !nb) return null;
  return na === nb;
}

export type MatchType = 'exact' | 'alias' | 'name' | 'address' | 'id_number';

export interface ScreeningCandidate {
  name: string;
  aliases?: string[];
  address?: string;
  country?: string;
  id_numbers?: string;
  entity_type?: string;
  entity_id?: string;
}

export interface ScreeningParty {
  id: string;
  name: string;
  aliases?: string[];
  address?: string;
  country?: string;
  id_numbers?: string;
  list_type?: string;
}

export interface MatchField {
  field: string;
  value: string;
  matched_value: string;
  score: number;
}

export interface ScreeningMatch {
  party_id: string;
  party_name: string;
  list_type?: string;
  score: number;
  match_type: MatchType;
  matched_fields: MatchField[];
}

export interface ScreeningThresholds {
  /** Minimum composite score to be reported at all. */
  report: number;
  /** Minimum score for an automatic potential-match disposition. */
  potential: number;
  /** Minimum score for an automatic confirmed-match disposition. */
  confirmed: number;
}

export const DEFAULT_THRESHOLDS: ScreeningThresholds = {
  report: 65,
  potential: 80,
  confirmed: 95,
};

export interface ScreenOptions {
  thresholds?: Partial<ScreeningThresholds>;
  /** Maximum number of party comparisons per candidate (guards bulk runs). */
  maxComparisons?: number;
}

/**
 * Composite weights.
 *
 * The name is the anchor: an exact name match on its own is a genuine
 * sanctions signal and must surface (85%). Corroborating evidence — a
 * matching identity document, a matching address, a matching country — adds
 * the remaining 15% so that a fully corroborated exact match reaches 100%.
 *
 * A country mismatch is *subtractive*: it is the classic false-positive
 * trigger (two different companies sharing a trading name) and therefore
 * lowers, rather than merely failing to raise, the score.
 */
export const SCORE_WEIGHTS = {
  name: 0.85,
  id_numbers: 0.09,
  address: 0.04,
  country_match: 0.02,
  country_mismatch: -0.05,
} as const;

/**
 * Score one candidate against one denied party.
 *
 * Weights are explicit and documented so a reviewer can audit the decision:
 * name dominates, aliases are treated as equally authoritative names,
 * address and identity documents corroborate.
 */
export function scorePair(
  candidate: ScreeningCandidate,
  party: ScreeningParty,
): { score: number; matchType: MatchType; fields: MatchField[] } {
  const fields: MatchField[] = [];

  const candidateNames = [candidate.name, ...(candidate.aliases || [])].filter(Boolean);
  const partyNames = [party.name, ...(party.aliases || [])].filter(Boolean);

  let bestNameScore = 0;
  let bestNameMatch: MatchType = 'name';
  let bestField: MatchField | null = null;

  for (let ci = 0; ci < candidateNames.length; ci += 1) {
    const cn = candidateNames[ci];
    for (let pi = 0; pi < partyNames.length; pi += 1) {
      const pn = partyNames[pi];
      const score = nameSimilarity(cn, pn);
      if (score <= bestNameScore) continue;
      bestNameScore = score;
      const normalizedExact = normalizeText(cn) === normalizeText(pn);
      const involvesAlias = ci > 0 || pi > 0;
      bestNameMatch = normalizedExact
        ? involvesAlias
          ? 'alias'
          : 'exact'
        : involvesAlias
          ? 'alias'
          : 'name';
      bestField = { field: 'name', value: cn, matched_value: pn, score };
    }
  }

  if (bestField) fields.push(bestField);

  let addressScore = 0;
  if (candidate.address && party.address) {
    addressScore = addressSimilarity(candidate.address, party.address);
    fields.push({
      field: 'address',
      value: candidate.address,
      matched_value: party.address,
      score: addressScore,
    });
  }

  let idScore = 0;
  if (candidate.id_numbers && party.id_numbers) {
    idScore = idNumberSimilarity(candidate.id_numbers, party.id_numbers);
    fields.push({
      field: 'id_numbers',
      value: candidate.id_numbers,
      matched_value: party.id_numbers,
      score: idScore,
    });
  }

  const country = countryMatches(candidate.country, party.country);
  if (country !== null) {
    fields.push({
      field: 'country',
      value: candidate.country || '',
      matched_value: party.country || '',
      score: country ? 1 : 0,
    });
  }

  const countryAdjustment =
    country === true
      ? SCORE_WEIGHTS.country_match
      : country === false
        ? SCORE_WEIGHTS.country_mismatch
        : 0;

  const composite =
    bestNameScore * SCORE_WEIGHTS.name +
    idScore * SCORE_WEIGHTS.id_numbers +
    addressScore * SCORE_WEIGHTS.address +
    countryAdjustment;

  return {
    score: Math.max(0, Math.min(1, composite)),
    matchType: bestNameMatch,
    fields,
  };
}

/**
 * Screen a candidate against a party population.
 * Returns only matches at or above the reporting threshold, highest first.
 */
export function screenParty(
  candidate: ScreeningCandidate,
  parties: ScreeningParty[],
  options: ScreenOptions = {},
): ScreeningMatch[] {
  const thresholds: ScreeningThresholds = {
    ...DEFAULT_THRESHOLDS,
    ...(options.thresholds || {}),
  };
  const maxComparisons = options.maxComparisons ?? 5000;

  const results: ScreeningMatch[] = [];
  const limit = Math.min(parties.length, maxComparisons);

  for (let i = 0; i < limit; i += 1) {
    const party = parties[i];
    const { score, matchType, fields } = scorePair(candidate, party);
    const scaled = Math.round(score * 10000) / 100;
    if (scaled < thresholds.report) continue;
    results.push({
      party_id: party.id,
      party_name: party.name,
      list_type: party.list_type,
      score: scaled,
      match_type: matchType,
      matched_fields: fields,
    });
  }

  results.sort((a, b) => b.score - a.score || a.party_name.localeCompare(b.party_name));
  return results;
}

/** Map a composite score onto the screening disposition ladder. */
export function dispositionForScore(
  score: number,
  thresholds: ScreeningThresholds = DEFAULT_THRESHOLDS,
): 'clear' | 'potential_match' | 'confirmed_match' {
  if (score >= thresholds.confirmed) return 'confirmed_match';
  if (score >= thresholds.potential) return 'potential_match';
  return 'clear';
}

/** ISO country-code risk bands used by the country-risk register. */
export type CountryRiskLevel = 'low' | 'medium' | 'high' | 'extreme' | 'embargoed';

/** Numeric weight of each country risk band (0-100). */
export const COUNTRY_RISK_WEIGHT: Record<CountryRiskLevel, number> = {
  low: 10,
  medium: 30,
  high: 55,
  extreme: 80,
  embargoed: 100,
};

/**
 * Composite country-risk score. An embargo always dominates; sanctions
 * programmes add pressure but can never cancel an embargo.
 */
export function countryRiskScore(
  level: CountryRiskLevel,
  isEmbargoed: boolean,
  sanctionsPrograms: string[] = [],
): number {
  const base = COUNTRY_RISK_WEIGHT[level] ?? COUNTRY_RISK_WEIGHT.low;
  const programmePressure = Math.min(15, Math.max(0, sanctionsPrograms.length) * 5);
  const embargoBump = isEmbargoed ? 20 : 0;
  return Math.min(100, base + programmePressure + embargoBump);
}

export interface LicenseExpiryState {
  status: 'valid' | 'expiring' | 'expired' | 'not_yet_valid';
  days_remaining: number;
}

/**
 * Evaluate a license validity window. `expiringSoonDays` lets the caller
 * decide how early a license starts being flagged.
 */
export function licenseExpiryState(
  issueDate: Date | string | null | undefined,
  expiryDate: Date | string | null | undefined,
  now: Date = new Date(),
  expiringSoonDays = 30,
): LicenseExpiryState {
  const toDate = (value: Date | string | null | undefined): Date | null => {
    if (!value) return null;
    const d = value instanceof Date ? value : new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  };

  const start = toDate(issueDate);
  const end = toDate(expiryDate);
  const nowMs = now.getTime();
  const dayMs = 86400000;

  if (end) {
    const daysRemaining = Math.floor((end.getTime() - nowMs) / dayMs);
    if (daysRemaining < 0) return { status: 'expired', days_remaining: daysRemaining };
    if (daysRemaining <= expiringSoonDays) return { status: 'expiring', days_remaining: daysRemaining };
    return { status: 'valid', days_remaining: daysRemaining };
  }
  if (start) {
    const daysRemaining = Math.floor((start.getTime() - nowMs) / dayMs);
    if (daysRemaining > 0) return { status: 'not_yet_valid', days_remaining: daysRemaining };
  }
  return { status: 'valid', days_remaining: Number.POSITIVE_INFINITY };
}

/**
 * Export-control weight of an ECCN. EAR99 is uncontrolled (0), the Commerce
 * Control List is progressively more restrictive. The value drives the
 * severity of a missing-license alert.
 */
export function eccnControlWeight(eccn: string | null | undefined): number {
  const code = normalizeText(eccn).toUpperCase();
  if (!code) return 0;
  if (code === 'EAR99') return 0;
  if (/^EAR\d/.test(code)) return 20;
  if (/^CCL/.test(code)) return 60;
  if (/^ITAR|^\d{1}\.\d{1}/.test(code)) return 90;
  if (/^NUCLEAR|^\d{2}\.\d{2}/.test(code)) return 80;
  return 40;
}

/** CSV cell escaping that survives commas, quotes and newlines. */
export function csvEscape(value: unknown): string {
  if (value === null || value === undefined) return '';
  const text = String(value);
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

/** Build a CSV document from a header row and records. */
export function toCsv(headers: string[], rows: Array<Array<unknown>>): string {
  const lines = [headers.map(csvEscape).join(',')];
  for (const row of rows) lines.push(row.map(csvEscape).join(','));
  return lines.join('\r\n');
}
