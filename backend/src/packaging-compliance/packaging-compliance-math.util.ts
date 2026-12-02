/**
 * Pure arithmetic for packaging engineering and regulatory compliance: cube
 * utilisation, void fill, unit-load patterns, savings maths, recyclability
 * scoring, EPD / EPR fees and the regulation compliance engine. No Nest or
 * TypeORM imports, so every rule here is exhaustively testable without a
 * database.
 */

export const MAX_ROUND = 100;

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** Clamp into 0..100 and round, for percentage-style scores. */
export function clampPct(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return round2(Math.max(0, Math.min(100, value)));
}

function nonNegative(value: unknown): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 0;
  return parsed < 0 ? 0 : parsed;
}

// --------------------------------------------------------------- cube maths

/**
 * Share of the shipping box volume occupied by its contents, in percent.
 * Values above 100 % are returned as measured so an over-stuffed (or
 * mis-declared) box is visible rather than silently capped.
 */
export function cubeUtilization(
  contentsVolumeMm3: number,
  boxVolumeMm3: number,
): number {
  const contents = nonNegative(contentsVolumeMm3);
  const box = nonNegative(boxVolumeMm3);
  if (box <= 0) return 0;
  return round2((contents / box) * 100);
}

/** Empty space left in the box after the contents are loaded, in percent. */
export function voidFillPct(
  contentsVolumeMm3: number,
  boxVolumeMm3: number,
): number {
  const box = nonNegative(boxVolumeMm3);
  if (box <= 0) return 0;
  return round2(100 - cubeUtilization(contentsVolumeMm3, box));
}

/** Millimetres cubed from length × width × height in mm. */
export function volumeMm3(
  lengthMm: number,
  widthMm: number,
  heightMm: number,
): number {
  return nonNegative(lengthMm) * nonNegative(widthMm) * nonNegative(heightMm);
}

export interface PalletPattern {
  pallet_length_mm: number;
  pallet_width_mm: number;
  case_length_mm: number;
  case_width_mm: number;
  /** Cases that fit in a single pallet layer for the best orientation found. */
  cases_per_layer: number;
  columns: number;
  rows: number;
  /** True when at least one case fits in the layer. */
  fits: boolean;
  /** Footprint area consumed by the pattern, in mm². */
  footprint_mm2: number;
  pallet_footprint_mm2: number;
  /** Share of the pallet footprint covered by the pattern, in percent. */
  footprint_utilization_pct: number;
}

/**
 * Best interlocking-free pallet pattern for one carton size on one pallet size.
 * Both carton orientations are compared and the higher count wins, so a
 * 400×300 carton on a 1200×800 pallet yields 8 (2×4) rather than 6 (3×2).
 */
export function palletPatternFit(
  palletLengthMm: number,
  palletWidthMm: number,
  caseLengthMm: number,
  caseWidthMm: number,
): PalletPattern {
  const pL = nonNegative(palletLengthMm);
  const pW = nonNegative(palletWidthMm);
  const cL = nonNegative(caseLengthMm);
  const cW = nonNegative(caseWidthMm);
  const palletFootprint = pL * pW;
  if (pL <= 0 || pW <= 0 || cL <= 0 || cW <= 0) {
    return {
      pallet_length_mm: pL,
      pallet_width_mm: pW,
      case_length_mm: cL,
      case_width_mm: cW,
      cases_per_layer: 0,
      columns: 0,
      rows: 0,
      fits: false,
      footprint_mm2: 0,
      pallet_footprint_mm2: palletFootprint,
      footprint_utilization_pct: 0,
    };
  }
  const straight = {
    columns: Math.floor(pL / cL),
    rows: Math.floor(pW / cW),
  };
  const rotated = {
    columns: Math.floor(pL / cW),
    rows: Math.floor(pW / cL),
  };
  const straightCount = straight.columns * straight.rows;
  const rotatedCount = rotated.columns * rotated.rows;
  const best =
    rotatedCount > straightCount ? { ...rotated, count: rotatedCount } : { ...straight, count: straightCount };
  const footprint = cL * cW * best.count;
  return {
    pallet_length_mm: pL,
    pallet_width_mm: pW,
    case_length_mm: cL,
    case_width_mm: cW,
    cases_per_layer: best.count,
    columns: best.columns,
    rows: best.rows,
    fits: best.count > 0,
    footprint_mm2: footprint,
    pallet_footprint_mm2: palletFootprint,
    footprint_utilization_pct: palletFootprint > 0 ? round2((footprint / palletFootprint) * 100) : 0,
  };
}

export interface UnitLoadInput {
  pallet_length_mm: number;
  pallet_width_mm: number;
  pallet_height_mm: number;
  case_length_mm: number;
  case_width_mm: number;
  case_height_mm: number;
  /** Stack height ceiling (pallet + load), in mm. */
  max_stack_height_mm: number;
  case_weight_g?: number;
  max_pallet_weight_g?: number;
}

export interface UnitLoadResult {
  cases_per_layer: number;
  layers: number;
  cases_loaded: number;
  /** Cases loaded × case volume as a share of the pallet bounding volume. */
  volume_utilization_pct: number;
  /** Stack height used as a share of the allowed stack height. */
  height_utilization_pct: number;
  weight_utilization_pct: number;
  /** Composite load quality: footprint, height and weight utilisation. */
  efficiency_pct: number;
}

/**
 * How efficiently a carton pattern fills a unit load. Layers are limited by
 * the stack-height ceiling; the composite score weights footprint (40 %),
 * height (35 %) and weight (25 %) utilisation so a pallet that is geometrically
 * full but weight-limited is not mistaken for a good load.
 */
export function unitLoadEfficiency(input: UnitLoadInput): UnitLoadResult {
  const pattern = palletPatternFit(
    input.pallet_length_mm,
    input.pallet_width_mm,
    input.case_length_mm,
    input.case_width_mm,
  );
  const caseHeight = nonNegative(input.case_height_mm);
  const stackLimit = nonNegative(input.max_stack_height_mm);
  const palletHeight = nonNegative(input.pallet_height_mm);
  const usableHeight = Math.max(0, stackLimit - palletHeight);
  const layers = caseHeight > 0 ? Math.floor(usableHeight / caseHeight) : 0;
  const cases = pattern.cases_per_layer * layers;
  const caseVolume = volumeMm3(input.case_length_mm, input.case_width_mm, input.case_height_mm);
  const boundingVolume = volumeMm3(input.pallet_length_mm, input.pallet_width_mm, Math.max(usableHeight, 0));
  const volumePct =
    boundingVolume > 0 ? round2((cases * caseVolume / boundingVolume) * 100) : 0;
  const heightPct = usableHeight > 0 ? round2((layers * caseHeight / usableHeight) * 100) : 0;
  const caseWeight = nonNegative(input.case_weight_g);
  const maxWeight = nonNegative(input.max_pallet_weight_g);
  const weightPct = maxWeight > 0 ? round2((cases * caseWeight / maxWeight) * 100) : 0;
  const efficiency = clampPct(
    pattern.footprint_utilization_pct * 0.4 +
      heightPct * 0.35 +
      (maxWeight > 0 ? weightPct : pattern.footprint_utilization_pct) * 0.25,
  );
  return {
    cases_per_layer: pattern.cases_per_layer,
    layers,
    cases_loaded: cases,
    volume_utilization_pct: volumePct,
    height_utilization_pct: heightPct,
    weight_utilization_pct: weightPct,
    efficiency_pct: efficiency,
  };
}

// ------------------------------------------------------------ savings maths

export interface DeltaResult {
  previous: number;
  next: number;
  /** next − previous. */
  delta: number;
  delta_pct: number;
}

/** Signed delta plus its percentage; a zero baseline yields 0 %. */
export function delta(previous: number, next: number): DeltaResult {
  const before = Number.isFinite(previous) ? round2(previous) : 0;
  const after = Number.isFinite(next) ? round2(next) : 0;
  const change = round2(after - before);
  const pct = before === 0 ? 0 : round2((change / Math.abs(before)) * 100);
  return { previous: before, next: after, delta: change, delta_pct: pct };
}

export interface SavingsResult {
  previous: number;
  next: number;
  /** Positive when the next value is lighter/cheaper than the previous one. */
  saving: number;
  saving_pct: number;
}

/** Gram (or currency) saving from moving from `previous` to `next`. */
export function savings(previous: number, next: number): SavingsResult {
  const result = delta(previous, next);
  return {
    previous: result.previous,
    next: result.next,
    saving: round2(-result.delta),
    saving_pct: round2(-result.delta_pct),
  };
}

/** Weight reduction achieved by change requests, in grams and percent. */
export function weightSavings(previousG: number, nextG: number): SavingsResult {
  return savings(previousG, nextG);
}

/** Cost movement between two specifications, signed. */
export function costDelta(previousCost: number, nextCost: number): DeltaResult {
  return delta(previousCost, nextCost);
}

/** Cost reduction achieved by change requests, positive when cheaper. */
export function costSavings(previousCost: number, nextCost: number): SavingsResult {
  return savings(previousCost, nextCost);
}

// ----------------------------------------------------- recyclability scoring

/** Inherent recyclability of a substrate family, 0..30 points. */
export const MATERIAL_RECYCLABILITY: Record<string, number> = {
  paper: 30,
  corrugated: 28,
  glass: 26,
  metal: 26,
  bioplastic: 18,
  plastic: 14,
  wood: 12,
  foam: 4,
  composite: 0,
};

export interface MaterialScoreInput {
  category: string;
  recycled_content_pct?: number;
  recyclable?: boolean;
}

export interface RecyclabilityScore {
  score: number;
  recycled_points: number;
  family_points: number;
  recyclable_points: number;
  mono_material_penalty: number;
}

/**
 * Composite recyclability score in 0..100:
 *   recycled content  (max 40) × 0.4
 *   substrate family   (max 30)
 *   recyclable flag    (max 20)
 *   mono-material      (penalty of 5..15 for multi-material substrates)
 */
export function recyclabilityScore(
  input: MaterialScoreInput,
): RecyclabilityScore {
  const family = MATERIAL_RECYCLABILITY[input.category] ?? 0;
  const recycled = clampPct(
    Math.min(100, nonNegative(input.recycled_content_pct)) * 0.4,
  );
  const recyclable = input.recyclable ? 20 : 0;
  const penalty =
    input.category === 'composite' ? 15 : input.category === 'bioplastic' ? 5 : 0;
  const score = clampPct(recycled + family + recyclable - penalty);
  return {
    score,
    recycled_points: recycled,
    family_points: family,
    recyclable_points: recyclable,
    mono_material_penalty: penalty,
  };
}

/** Kreislauf (in-use) recyclability of a whole specification, weighted by
 * nothing more than the average of its materials. */
export function specRecyclabilityScore(
  materials: MaterialScoreInput[],
): number {
  if (!Array.isArray(materials) || materials.length === 0) return 0;
  const total = materials.reduce((sum, material) => sum + recyclabilityScore(material).score, 0);
  return clampPct(total / materials.length);
}

// -------------------------------------------------------- emissions and fees

/** Embodied CO2e per unit in kg: factor (kg CO2e / kg) × unit weight. */
export function epdGwpPerUnit(
  weightG: number,
  emissionFactorKgCo2ePerKg: number,
): number {
  const weight = nonNegative(weightG);
  const factor = Number.isFinite(emissionFactorKgCo2ePerKg)
    ? Math.max(0, emissionFactorKgCo2ePerKg)
    : 0;
  return round2((weight / 1000) * factor);
}

/** Annual extended-producer-responsibility disposal fee in the fee currency. */
export function eprFeeAnnual(
  annualTonnage: number,
  disposalFeePerTonne: number,
): number {
  const tonnage = nonNegative(annualTonnage);
  const fee = nonNegative(disposalFeePerTonne);
  return round2(tonnage * fee);
}

/** Tonnage implied by an annual unit volume and a per-unit gram weight. */
export function annualTonnage(annualUnits: number, weightG: number): number {
  const units = nonNegative(annualUnits);
  const weight = nonNegative(weightG);
  return round2((units * weight) / 1_000_000);
}

// --------------------------------------------------------- compliance engine

export type ViolationSeverity = 'critical' | 'major' | 'minor';

export interface ComplianceRuleInput {
  code: string;
  regulation: string;
  jurisdiction?: string;
  product_category?: string;
  market?: string;
  requirement?: string;
  mandatory?: boolean;
  evidence_required?: boolean;
  effective_from?: string | null;
}

export interface ComplianceMaterialInput {
  material_code: string;
  name?: string;
  category: string;
  recycled_content_pct?: number;
  recyclable?: boolean;
  food_contact_grade?: boolean;
  certifications?: string[];
}

export interface ComplianceSpecInput {
  product_category: string;
  markets: string[];
  food_contact?: boolean;
  child_resistant?: boolean;
  recycled_content_target_pct?: number;
  /** Evidence packs attached to the specification, keyed by rule code. */
  evidence_codes?: string[];
  materials: ComplianceMaterialInput[];
}

export interface ComplianceViolation {
  rule_code: string;
  regulation: string;
  severity: ViolationSeverity;
  message: string;
  mandatory: boolean;
  evidence_required: boolean;
  material_code?: string;
}

export interface ComplianceResult {
  violations: ComplianceViolation[];
  applicable_rule_codes: string[];
  checked_rule_count: number;
  violation_count: number;
  /** Violations that block activation: mandatory regulations and failed tests. */
  blocking_count: number;
  compliant: boolean;
}

function escalation(base: ViolationSeverity, mandatory: boolean): ViolationSeverity {
  if (!mandatory) return base;
  if (base === 'minor') return 'major';
  if (base === 'major') return 'critical';
  return 'critical';
}

function matches(
  ruleValue: string | undefined,
  specValue: string,
): boolean {
  const rule = (ruleValue ?? '*').trim();
  if (rule === '' || rule === '*') return true;
  return rule.toLowerCase() === specValue.trim().toLowerCase();
}

function marketMatches(ruleValue: string | undefined, markets: string[]): boolean {
  const rule = (ruleValue ?? '*').trim();
  if (rule === '' || rule === '*') return true;
  const list = Array.isArray(markets) ? markets : [];
  return list.some((market) => market.trim().toLowerCase() === rule.toLowerCase());
}

function isEffective(rule: ComplianceRuleInput, asOf: Date): boolean {
  if (!rule.effective_from) return true;
  const start = new Date(`${String(rule.effective_from).slice(0, 10)}T00:00:00Z`).getTime();
  if (!Number.isFinite(start)) return true;
  return start <= asOf.getTime();
}

/**
 * Evaluate every applicable regulation against a specification and its bill of
 * materials. Rules match on product category and market, and only take effect
 * from their `effective_from` date. Mandatory rules escalate one severity
 * level, and any violation of a mandatory rule blocks activation.
 */
export function complianceCheck(
  spec: ComplianceSpecInput,
  rules: ComplianceRuleInput[],
  asOf: Date = new Date(),
): ComplianceResult {
  const violations: ComplianceViolation[] = [];
  const applicable: string[] = [];
  const materials = Array.isArray(spec.materials) ? spec.materials : [];
  const evidence = Array.isArray(spec.evidence_codes) ? spec.evidence_codes : [];
  const hasEvidence = (code: string) =>
    evidence.some((entry) => entry.trim().toLowerCase() === code.trim().toLowerCase());
  const foodContact = Boolean(spec.food_contact);
  const recycledTarget = nonNegative(spec.recycled_content_target_pct);

  for (const rule of Array.isArray(rules) ? rules : []) {
    if (!isEffective(rule, asOf)) continue;
    if (!matches(rule.product_category, spec.product_category ?? '')) continue;
    if (!marketMatches(rule.market, spec.markets ?? [])) continue;
    applicable.push(rule.code);
    const mandatory = Boolean(rule.mandatory);
    const push = (
      severity: ViolationSeverity,
      message: string,
      materialCode?: string,
    ) => {
      violations.push({
        rule_code: rule.code,
        regulation: rule.regulation,
        severity: escalation(severity, mandatory),
        message,
        mandatory,
        evidence_required: Boolean(rule.evidence_required),
        ...(materialCode ? { material_code: materialCode } : {}),
      });
    };

    const foodContactRules = ['FDA_food_contact', 'EU_1935_2004'];
    if (foodContact && foodContactRules.includes(rule.regulation)) {
      for (const material of materials) {
        if (!material.food_contact_grade) {
          push(
            'major',
            `Material ${material.material_code} is not food-contact graded for ${rule.regulation}`,
            material.material_code,
          );
        }
      }
    }

    const disposabilityRules = ['EPR', 'PPWR'];
    if (disposabilityRules.includes(rule.regulation)) {
      for (const material of materials) {
        const unrecyclable = !material.recyclable;
        const unclassified =
          (material.category === 'composite' || material.category === 'foam') &&
          !material.recyclable;
        if (unrecyclable) {
          push(
            unclassified ? 'critical' : 'major',
            `Material ${material.material_code} is not recyclable under ${rule.regulation}`,
            material.material_code,
          );
        }
      }
      if (recycledTarget > 0) {
        const averageRecycled =
          materials.length > 0
            ? materials.reduce(
                (sum, material) => sum + nonNegative(material.recycled_content_pct),
                0,
              ) / materials.length
            : 0;
        if (averageRecycled < recycledTarget) {
          push(
            'major',
            `Average recycled content ${round2(averageRecycled)}% is below the ${recycledTarget}% target`,
          );
        }
      }
    }

    if (rule.regulation === 'FSC') {
      for (const material of materials) {
        const woody = material.category === 'wood' || material.category === 'paper';
        const certified = (material.certifications ?? []).some((entry) =>
          entry.trim().toUpperCase() === 'FSC',
        );
        if (woody && !certified) {
          push(
            'major',
            `Material ${material.material_code} has no FSC chain-of-custody certification`,
            material.material_code,
          );
        }
      }
    }

    if (rule.regulation === 'child_resistant' && !spec.child_resistant) {
      push('critical', 'Specification is not declared child-resistant');
    }

    if (rule.evidence_required && !hasEvidence(rule.code)) {
      push(
        'minor',
        `Objective evidence is required for ${rule.regulation} and has not been attached`,
      );
    }
  }

  const blocking = violations.filter((violation) => violation.mandatory).length;
  return {
    violations,
    applicable_rule_codes: applicable,
    checked_rule_count: applicable.length,
    violation_count: violations.length,
    blocking_count: blocking,
    compliant: violations.length === 0,
  };
}

/** True when any mandatory regulation is violated, i.e. activation is blocked. */
export function hasBlockingViolation(result: ComplianceResult): boolean {
  return result.blocking_count > 0;
}

/** Highest severity present in a violation list, or null when it is empty. */
export function highestSeverity(
  violations: ComplianceViolation[],
): ViolationSeverity | null {
  if (!Array.isArray(violations) || violations.length === 0) return null;
  if (violations.some((violation) => violation.severity === 'critical')) return 'critical';
  if (violations.some((violation) => violation.severity === 'major')) return 'major';
  return 'minor';
}

// ------------------------------------------------------------ test analytics

export interface TestResultInput {
  result: string;
}

export interface TestPassRate {
  total: number;
  passed: number;
  failed: number;
  conditional: number;
  pass_rate: number;
}

/** Pass rate across a set of distribution tests; an empty set passes 100 %. */
export function testPassRate(tests: TestResultInput[]): TestPassRate {
  const rows = Array.isArray(tests) ? tests : [];
  let passed = 0;
  let failed = 0;
  let conditional = 0;
  for (const test of rows) {
    if (test.result === 'pass') passed += 1;
    else if (test.result === 'fail') failed += 1;
    else if (test.result === 'conditional') conditional += 1;
  }
  const total = rows.length;
  return {
    total,
    passed,
    failed,
    conditional,
    pass_rate: total === 0 ? 100 : round2((passed / total) * 100),
  };
}

/**
 * Composite ISTA readiness score: verified test behaviour dominates (50 %),
 * then cube utilisation (25 %) and unit-load efficiency (25 %). Any failed
 * test caps the score at 49 so a partially passing design can never look
 * release-ready.
 */
export function istaVolumeScore(input: {
  pass_rate_pct: number;
  cube_utilization_pct: number;
  unit_load_efficiency_pct: number;
  has_failed_test?: boolean;
}): number {
  const passRate = clampPct(input.pass_rate_pct);
  const cube = clampPct(input.cube_utilization_pct);
  const load = clampPct(input.unit_load_efficiency_pct);
  const score = clampPct(passRate * 0.5 + cube * 0.25 + load * 0.25);
  return input.has_failed_test ? Math.min(score, 49) : score;
}