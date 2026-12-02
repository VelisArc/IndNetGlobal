/**
 * Deterministic GHG Protocol-lite emission factor table.
 *
 * Every entry below is a public reference value. The `source` label travels
 * with the number so a reviewer can always see where a figure came from, and so
 * the ESG report can state plainly that these are planning factors and not
 * audited, project-specific ones.
 *
 * Lookup key is `activity_type` + factor mode. The factor mode is the entity
 * `mode` value for every transport/electricity/waste activity, and the fuel
 * kind for combustion activities, because diesel, petrol and natural gas have
 * different factors per unit of energy.
 */

export const EMISSION_ACTIVITY_TYPES = [
  'freight',
  'electricity',
  'fuel',
  'material',
  'business_travel',
  'waste',
] as const;
export type EmissionActivityType = (typeof EMISSION_ACTIVITY_TYPES)[number];

/** Canonical transport / energy modes persisted on `esg_emission_records`. */
export const EMISSION_MODES = [
  'road',
  'rail',
  'air',
  'sea',
  'electricity',
  'other',
] as const;
export type EmissionMode = (typeof EMISSION_MODES)[number];

/** Fuel kinds. Accepted as the `mode` argument for combustion activities. */
export const FUEL_KINDS = ['diesel', 'petrol', 'natural_gas'] as const;
export type FuelKind = (typeof FUEL_KINDS)[number];

/** Everything the factor table can be keyed by. */
export type FactorMode = EmissionMode | FuelKind;

export const EMISSION_UNITS = [
  'kg_km',
  'tonne_km',
  'kwh',
  'litre',
  'tonne',
  'pcs',
] as const;
export type EmissionUnit = (typeof EMISSION_UNITS)[number];

export const DATA_QUALITY_LEVELS = ['measured', 'calculated', 'estimated'] as const;
export type DataQuality = (typeof DATA_QUALITY_LEVELS)[number];

export interface EmissionFactorEntry {
  /** `activity_type:factor_mode` — stable identifier for the row. */
  key: string;
  activity_type: string;
  /** Value the caller resolves by (fuel kind for fuel activities). */
  mode: FactorMode;
  /** Value stored in `esg_emission_records.mode`. */
  canonical_mode: EmissionMode;
  /** kgCO2e per `factor_unit` of activity. */
  emission_factor: number;
  /** Unit the factor is expressed in — the unit activity data should use. */
  factor_unit: string;
  /** Human label, e.g. "Diesel". */
  label: string;
  source: string;
}

export interface ResolvedEmissionFactor {
  key: string;
  activity_type: string;
  mode: FactorMode;
  canonical_mode: EmissionMode;
  label: string;
  emission_factor: number;
  factor_unit: string;
  source: string;
}

export interface EmissionComputation {
  emissions_kgco2e: number;
  emission_factor: number;
  factor_unit: string;
  canonical_mode: EmissionMode;
  label: string;
  source: string;
  /** Activity value converted into `factor_unit`. */
  converted_value: number;
  converted_unit: string;
}

/** Default mass assumed for one `pcs` when converting to a mass unit. */
export const DEFAULT_PIECE_WEIGHT_KG = 1;

const KG_PER_TONNE = 1000;

const round4 = (n: number): number => Math.round(n * 10000) / 10000;

function tableEntry(
  activity_type: string,
  canonical_mode: EmissionMode,
  mode: FactorMode,
  label: string,
  emission_factor: number,
  factor_unit: string,
  source: string,
): EmissionFactorEntry {
  return {
    key: `${activity_type}:${mode}`,
    activity_type: activity_type,
    mode,
    canonical_mode: canonical_mode,
    label,
    emission_factor: round4(emission_factor),
    factor_unit: factor_unit,
    source,
  };
}

const EMISSION_FACTOR_TABLE: EmissionFactorEntry[] = [
  tableEntry(
    'freight',
    'road',
    'road',
    'Road freight',
    0.104,
    'tonne_km',
    'DEFRA / GLEC Framework road average',
  ),
  tableEntry(
    'freight',
    'rail',
    'rail',
    'Rail freight',
    0.022,
    'tonne_km',
    'DEFRA rail freight',
  ),
  tableEntry(
    'freight',
    'air',
    'air',
    'Air freight',
    0.602,
    'tonne_km',
    'GLEC air freight incl. radiative forcing uplift',
  ),
  tableEntry(
    'freight',
    'sea',
    'sea',
    'Ocean container freight',
    0.011,
    'tonne_km',
    'GLEC ocean container',
  ),
  tableEntry(
    'fuel',
    'other',
    'diesel',
    'Diesel',
    2.68,
    'litre',
    'DEFRA fuels',
  ),
  tableEntry(
    'fuel',
    'other',
    'petrol',
    'Petrol',
    2.31,
    'litre',
    'DEFRA fuels',
  ),
  tableEntry(
    'fuel',
    'other',
    'natural_gas',
    'Natural gas',
    0.183,
    'kwh',
    'DEFRA fuels',
  ),
  tableEntry(
    'electricity',
    'electricity',
    'electricity',
    'India grid electricity',
    0.71,
    'kwh',
    'CEA CO2 baseline database India 2024',
  ),
  tableEntry(
    'business_travel',
    'air',
    'air',
    'Air travel (short haul)',
    0.15,
    'tonne_km',
    'DEFRA / GLEC air passenger short-haul',
  ),
  tableEntry(
    'waste',
    'other',
    'other',
    'Waste to landfill',
    467,
    'tonne',
    'DEFRA / IPCC waste to landfill',
  ),
  tableEntry(
    'material',
    'other',
    'other',
    'Purchased material (generic)',
    1,
    'tonne',
    'Internal generic placeholder factor — replace with supplier-specific data',
  ),
];

const BY_KEY = new Map<string, EmissionFactorEntry>(
  EMISSION_FACTOR_TABLE.map((entry) => [entry.key, entry]),
);

/**
 * The full reference table with source labels. Callers that need to display a
 * factor picker get real rows, never a stub.
 */
export function listEmissionFactors(): EmissionFactorEntry[] {
  return EMISSION_FACTOR_TABLE.map((entry) => ({ ...entry }));
}

/** Resolve one row of the table by activity type and mode (or fuel kind). */
export function resolveEmissionFactor(
  activity_type: unknown,
  mode: unknown,
  fuelType?: unknown,
): ResolvedEmissionFactor {
  const activity = normalizeKey(activity_type);
  if (!activity) {
    throw new Error('activity_type is required to resolve an emission factor');
  }
  const requested = normalizeKey(mode) || normalizeKey(fuelType);
  if (!requested) {
    throw new Error(
      `mode is required to resolve an emission factor for ${activity}`,
    );
  }
  // An explicit fuel kind always wins over the canonical mode, so
  // `fuel/other/diesel` and `fuel/diesel` land on the same row.
  const typed = normalizeKey(fuelType);
  const typedEntry = typed ? BY_KEY.get(`${activity}:${typed}`) : undefined;
  if (typedEntry) {
    return toResolved(typedEntry);
  }
  const entry = BY_KEY.get(`${activity}:${requested}`);
  if (entry) {
    return toResolved(entry);
  }
  // A fuel activity whose caller supplied a canonical mode rather than the
  // fuel kind defaults to diesel, the most common liquid fuel in the fleet.
  if (activity === 'fuel') {
    const fallback = BY_KEY.get('fuel:diesel');
    if (fallback) return toResolved(fallback);
  }
  throw new Error(
    `No reference emission factor for activity "${activity}" and mode "${requested}". ` +
      `Supply an emission_factor override.`,
  );
}

/**
 * Identify which table row produced a stored figure. Used to describe a record
 * after the fact without an extra column.
 */
export function matchEmissionFactor(
  emission_factor: unknown,
  factor_unit: unknown,
): ResolvedEmissionFactor | null {
  const factor = Number(emission_factor);
  if (!Number.isFinite(factor)) return null;
  const unit = String(factor_unit ?? '').trim();
  const exact = EMISSION_FACTOR_TABLE.find(
    (entry) => entry.emission_factor === factor && entry.factor_unit === unit,
  );
  return exact ? toResolved(exact) : null;
}

export interface ConvertOptions {
  /** Mass of one piece, in kg, used for `pcs` conversions. Defaults to 1. */
  piece_weight_kg?: number;
}

/**
 * Convert an activity value into the unit an emission factor is expressed in.
 * Only dimensionally compatible conversions are allowed; anything else throws
 * rather than silently producing a meaningless number.
 */
export function convertToFactorUnit(
  value: unknown,
  fromUnit: unknown,
  toUnit: unknown,
  options: ConvertOptions = {},
): number {
  const amount = Number(value);
  if (!Number.isFinite(amount)) {
    throw new Error('value must be a finite number to convert units');
  }
  const from = String(fromUnit ?? '').trim();
  const to = String(toUnit ?? '').trim();
  if (!from) throw new Error('fromUnit is required');
  if (!to) throw new Error('toUnit is required');
  if (from === to) return round4(amount);

  const pieceWeightKg = Number.isFinite(Number(options.piece_weight_kg))
    ? Math.max(0, Number(options.piece_weight_kg))
    : DEFAULT_PIECE_WEIGHT_KG;

  const distancePairs: Record<string, boolean> = {
    'kg_km->tonne_km': true,
    'tonne_km->kg_km': true,
  };
  const pair = `${from}->${to}`;
  if (distancePairs[pair]) {
    return round4(from === 'kg_km' ? amount / KG_PER_TONNE : amount * KG_PER_TONNE);
  }

  const massPairs: Record<string, boolean> = {
    'pcs->tonne': true,
    'pcs->kg': true,
    'tonne->pcs': true,
    'kg->pcs': true,
    'kg->tonne': true,
    'tonne->kg': true,
  };
  if (massPairs[pair]) {
    switch (pair) {
      case 'pcs->tonne':
        return round4((amount * pieceWeightKg) / KG_PER_TONNE);
      case 'pcs->kg':
        return round4(amount * pieceWeightKg);
      case 'tonne->pcs':
        return pieceWeightKg > 0 ? round4((amount * KG_PER_TONNE) / pieceWeightKg) : 0;
      case 'kg->pcs':
        return pieceWeightKg > 0 ? round4(amount / pieceWeightKg) : 0;
      case 'kg->tonne':
        return round4(amount / KG_PER_TONNE);
      default:
        return round4(amount * KG_PER_TONNE);
    }
  }

  throw new Error(
    `Cannot convert "${from}" to "${to}": these units are not dimensionally compatible`,
  );
}

/** Compute kgCO2e for one activity, resolving the factor from the table. */
export function computeEmissions(
  activityType: unknown,
  mode: unknown,
  value: unknown,
  unit: unknown,
  fuelType?: unknown,
  options: ConvertOptions = {},
): EmissionComputation {
  const factor = resolveEmissionFactor(activityType, mode, fuelType);
  const converted = convertToFactorUnit(value, unit, factor.factor_unit, options);
  return {
    emissions_kgco2e: round4(converted * factor.emission_factor),
    emission_factor: factor.emission_factor,
    factor_unit: factor.factor_unit,
    canonical_mode: factor.canonical_mode,
    label: factor.label,
    source: factor.source,
    converted_value: converted,
    converted_unit: factor.factor_unit,
  };
}

/** tonne-km implied by a freight shipment, the basis of every freight factor. */
export function freightTonneKm(
  actual_weight_kg: unknown,
  distance_km: unknown,
): number {
  const weight = Number(actual_weight_kg);
  const distance = Number(distance_km);
  if (!Number.isFinite(weight) || weight < 0) {
    throw new Error('actual_weight_kg must be a non-negative number');
  }
  if (!Number.isFinite(distance) || distance < 0) {
    throw new Error('distance_km must be a non-negative number');
  }
  return round4((weight / KG_PER_TONNE) * distance);
}

/** Default GHG Protocol scope for an activity, used when a caller omits one. */
export function defaultScopeForActivity(activityType: unknown): 'scope1' | 'scope2' | 'scope3' {
  switch (String(activityType || '')) {
    case 'electricity':
      return 'scope2';
    case 'freight':
    case 'business_travel':
    case 'waste':
      return 'scope3';
    case 'fuel':
    case 'material':
    default:
      return 'scope1';
  }
}

function toResolved(entry: EmissionFactorEntry): ResolvedEmissionFactor {
  return {
    key: entry.key,
    activity_type: entry.activity_type,
    mode: entry.mode,
    canonical_mode: entry.canonical_mode,
    label: entry.label,
    emission_factor: entry.emission_factor,
    factor_unit: entry.factor_unit,
    source: entry.source,
  };
}

function normalizeKey(value: unknown): string {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
}