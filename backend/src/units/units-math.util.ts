/**
 * Unit-of-measure conversion maths.
 *
 * Procurement, inventory, receiving, production and invoicing all carry a
 * `unit_of_measure` string, but nothing in the platform can translate between
 * two units of the same dimension. That silently corrupts every cross-unit
 * comparison: a reorder point expressed in "kg" is compared against stock
 * counted in "box", a PO line in "tonne" is received in "kg", and a BOM
 * requiring 500 "g" is issued in "kg".
 *
 * This module provides the pure conversion core:
 *
 *  - Units belong to a dimension (mass, volume, length, count, ...).
 *  - Two units are convertible only when they share a dimension.
 *  - Conversions run through a canonical base unit per dimension, so
 *    `kg -> g` and `g -> kg` are exact inverses and a three-hop chain
 *    `t -> kg -> g` equals the direct `t -> g` factor.
 *  - Every result is rounded to a fixed number of decimals with half-up
 *    rounding, so repeated conversions do not drift.
 *
 * The maths is deliberately free of any repository or persistence concern so
 * it can be unit-tested directly and reused by every domain module.
 */

/** Canonical dimensions recognised by the conversion engine. */
export const UOM_DIMENSIONS = [
  'mass',
  'volume',
  'length',
  'count',
  'time',
  'area',
  'energy',
  'pressure',
] as const;
export type UomDimension = (typeof UOM_DIMENSIONS)[number];

/** How precise a converted quantity is allowed to be. */
export const UOM_PRECISION = 6;

/** Decimal places used when a factor is rendered for display. */
export const FACTOR_PRECISION = 10;

/**
 * A unit of measure.
 *
 * `factor` is the multiplier that converts one unit into the dimension's
 * canonical base unit: `1 kg = 1000 g` means the factor of `kg` against the
 * mass base unit (`g`) is 1000.
 */
export interface UomDefinition {
  code: string;
  name: string;
  dimension: UomDimension;
  /** Multiplier from this unit to the dimension's canonical base unit. */
  factor: number;
  /** Optional alias codes that resolve to this unit. */
  aliases?: string[];
  /** Rounding applied to quantities expressed in this unit. */
  decimals?: number;
}

/**
 * The canonical base unit of each dimension and the units built on it.
 *
 * The base unit is the smallest practical unit of the dimension so that
 * factors stay whole numbers: grams, millilitres, millimetres, pieces.
 */
export const UOM_CATALOG: readonly UomDefinition[] = [
  // ---- mass (base: gram) ----
  { code: 'g', name: 'Gram', dimension: 'mass', factor: 1, aliases: ['gram', 'grams', 'gm'] },
  { code: 'kg', name: 'Kilogram', dimension: 'mass', factor: 1000, aliases: ['kilogram', 'kilograms', 'kgs'] },
  { code: 'mg', name: 'Milligram', dimension: 'mass', factor: 0.001, aliases: ['milligram', 'milligrams'] },
  { code: 't', name: 'Tonne', dimension: 'mass', factor: 1_000_000, aliases: ['tonne', 'tonnes', 'ton', 'tons', 'mt'] },
  { code: 'q', name: 'Metric Quintal', dimension: 'mass', factor: 100_000, aliases: ['quintal', 'quintals'] },
  { code: 'lb', name: 'Pound', dimension: 'mass', factor: 453.59237, aliases: ['lbs', 'pound', 'pounds'] },
  { code: 'oz', name: 'Ounce', dimension: 'mass', factor: 28.349523125, aliases: ['ounce', 'ounces'] },

  // ---- volume (base: millilitre) ----
  { code: 'ml', name: 'Millilitre', dimension: 'volume', factor: 1, aliases: ['millilitre', 'milliliter', 'cc'] },
  { code: 'l', name: 'Litre', dimension: 'volume', factor: 1000, aliases: ['litre', 'liter', 'litres', 'liters'] },
  { code: 'cl', name: 'Centilitre', dimension: 'volume', factor: 10, aliases: ['centilitre', 'centiliter'] },
  { code: 'dl', name: 'Decilitre', dimension: 'volume', factor: 100, aliases: ['decilitre', 'deciliter'] },
  {
    code: 'm3',
    name: 'Cubic metre',
    dimension: 'volume',
    factor: 1_000_000,
    aliases: ['m^3', 'cbm', 'cubic meter', 'cubic metre'],
  },
  { code: 'gal', name: 'US Gallon', dimension: 'volume', factor: 3785.411784, aliases: ['gallon', 'gallons'] },

  // ---- length (base: millimetre) ----
  { code: 'mm', name: 'Millimetre', dimension: 'length', factor: 1, aliases: ['millimetre', 'millimeter'] },
  { code: 'cm', name: 'Centimetre', dimension: 'length', factor: 10, aliases: ['centimetre', 'centimeter'] },
  { code: 'm', name: 'Metre', dimension: 'length', factor: 1000, aliases: ['metre', 'meter', 'meters', 'metres'] },
  { code: 'km', name: 'Kilometre', dimension: 'length', factor: 1_000_000, aliases: ['kilometre', 'kilometer'] },
  { code: 'in', name: 'Inch', dimension: 'length', factor: 25.4, aliases: ['inch', 'inches'] },
  { code: 'ft', name: 'Foot', dimension: 'length', factor: 304.8, aliases: ['foot', 'feet'] },

  // ---- count (base: piece) ----
  { code: 'pcs', name: 'Piece', dimension: 'count', factor: 1, aliases: ['pc', 'piece', 'pieces', 'nos', 'no', 'unit', 'units'] },
  { code: 'box', name: 'Box', dimension: 'count', factor: 1, aliases: ['boxes'] },
  { code: 'carton', name: 'Carton', dimension: 'count', factor: 1, aliases: ['cartons'] },
  { code: 'pallet', name: 'Pallet', dimension: 'count', factor: 1, aliases: ['pallets', 'plt'] },
  { code: 'set', name: 'Set', dimension: 'count', factor: 1, aliases: ['sets'] },
  { code: 'pair', name: 'Pair', dimension: 'count', factor: 2, aliases: ['pairs'] },
  { code: 'dozen', name: 'Dozen', dimension: 'count', factor: 12, aliases: ['dozens', 'doz'] },

  // ---- time (base: second) ----
  { code: 's', name: 'Second', dimension: 'time', factor: 1, aliases: ['sec', 'secs', 'second', 'seconds'] },
  { code: 'min', name: 'Minute', dimension: 'time', factor: 60, aliases: ['minute', 'minutes'] },
  { code: 'h', name: 'Hour', dimension: 'time', factor: 3600, aliases: ['hr', 'hrs', 'hour', 'hours'] },
  { code: 'd', name: 'Day', dimension: 'time', factor: 86400, aliases: ['day', 'days'] },
  { code: 'wk', name: 'Week', dimension: 'time', factor: 604800, aliases: ['week', 'weeks'] },
  { code: 'mo', name: 'Month', dimension: 'time', factor: 2_592_000, aliases: ['month', 'months'] },
  { code: 'yr', name: 'Year', dimension: 'time', factor: 31_536_000, aliases: ['year', 'years'] },

  // ---- area (base: square metre) ----
  { code: 'sqm', name: 'Square metre', dimension: 'area', factor: 1, aliases: ['m2', 'm^2', 'sq meter'] },
  { code: 'sqft', name: 'Square foot', dimension: 'area', factor: 0.09290304, aliases: ['ft2', 'sq feet'] },
  { code: 'acre', name: 'Acre', dimension: 'area', factor: 4046.8564224, aliases: ['acres'] },

  // ---- energy (base: kilojoule) ----
  { code: 'kj', name: 'Kilojoule', dimension: 'energy', factor: 1, aliases: ['kilojoule', 'kilojoules'] },
  { code: 'j', name: 'Joule', dimension: 'energy', factor: 0.001, aliases: ['joule', 'joules'] },
  { code: 'kwh', name: 'Kilowatt hour', dimension: 'energy', factor: 3600, aliases: ['kwhs'] },
  { code: 'cal', name: 'Calorie', dimension: 'energy', factor: 0.004184, aliases: ['calorie', 'calories'] },

  // ---- pressure (base: pascal) ----
  { code: 'pa', name: 'Pascal', dimension: 'pressure', factor: 1, aliases: ['pascal', 'pascals'] },
  { code: 'kpa', name: 'Kilopascal', dimension: 'pressure', factor: 1000, aliases: ['kilopascal'] },
  { code: 'bar', name: 'Bar', dimension: 'pressure', factor: 100_000, aliases: ['bars'] },
  { code: 'psi', name: 'Pound per square inch', dimension: 'pressure', factor: 6894.757293168, aliases: ['pound per square inch'] },
];

/** Raised when a unit code cannot be resolved to a known unit. */
export class UnknownUnitError extends Error {
  constructor(public readonly code: string) {
    super(`Unknown unit of measure: ${code}`);
    this.name = 'UnknownUnitError';
  }
}

/** Raised when two units belong to different dimensions. */
export class IncompatibleUnitError extends Error {
  constructor(
    public readonly from: string,
    public readonly to: string,
    public readonly fromDimension: string,
    public readonly toDimension: string,
  ) {
    super(
      `Cannot convert ${from} (${fromDimension}) to ${to} (${toDimension}): different dimensions`,
    );
    this.name = 'IncompatibleUnitError';
  }
}

/** Half-up rounding to a fixed number of decimals. */
export function roundTo(value: number, decimals: number = UOM_PRECISION): number {
  if (!Number.isFinite(value)) return value;
  const factor = Math.pow(10, decimals);
  // `Number.EPSILON` nudges values such as 1.005 that are stored slightly
  // below their decimal representation so they round the way a human expects.
  return Math.round((value + Number.EPSILON * Math.sign(value) * factor) * factor) / factor;
}

/**
 * Resolve a unit code (or alias) to its definition.
 *
 * Lookup is case-insensitive and tolerates surrounding whitespace, because
 * unit codes arrive from supplier catalogues and spreadsheets.
 */
export function resolveUnit(code: string, catalog: readonly UomDefinition[] = UOM_CATALOG): UomDefinition {
  const needle = String(code ?? '').trim().toLowerCase();
  if (!needle) throw new UnknownUnitError(String(code ?? ''));

  for (const unit of catalog) {
    if (unit.code.toLowerCase() === needle) return unit;
  }
  for (const unit of catalog) {
    const aliases = unit.aliases ?? [];
    if (aliases.some((alias) => alias.toLowerCase() === needle)) return unit;
  }
  throw new UnknownUnitError(String(code ?? ''));
}

/** True when the code resolves to a known unit. */
export function isKnownUnit(code: string, catalog: readonly UomDefinition[] = UOM_CATALOG): boolean {
  try {
    resolveUnit(code, catalog);
    return true;
  } catch {
    return false;
  }
}

/**
 * The conversion factor between two units of the same dimension.
 *
 * `factor('kg', 'g')` is 1000 — multiply a quantity in `kg` by 1000 to get
 * grams. `factor('g', 'kg')` is 0.001.
 */
export function factor(
  fromCode: string,
  toCode: string,
  catalog: readonly UomDefinition[] = UOM_CATALOG,
): number {
  const from = resolveUnit(fromCode, catalog);
  const to = resolveUnit(toCode, catalog);

  if (from.dimension !== to.dimension) {
    throw new IncompatibleUnitError(from.code, to.code, from.dimension, to.dimension);
  }
  if (from.code === to.code) return 1;

  return roundTo(from.factor / to.factor, FACTOR_PRECISION);
}

/**
 * Convert a quantity between two units.
 *
 * The result is rounded to the target unit's configured precision (or the
 * default) so that a value converted back and forth is stable.
 */
export function convert(
  quantity: number,
  fromCode: string,
  toCode: string,
  catalog: readonly UomDefinition[] = UOM_CATALOG,
): number {
  if (!Number.isFinite(quantity)) {
    throw new Error(`Quantity must be a finite number, received ${quantity}`);
  }
  const from = resolveUnit(fromCode, catalog);
  const to = resolveUnit(toCode, catalog);

  if (from.dimension !== to.dimension) {
    throw new IncompatibleUnitError(from.code, to.code, from.dimension, to.dimension);
  }
  if (from.code === to.code) return roundTo(quantity, to.decimals ?? UOM_PRECISION);

  const converted = (quantity * from.factor) / to.factor;
  return roundTo(converted, to.decimals ?? UOM_PRECISION);
}

/**
 * Convert a quantity into the dimension's canonical base unit.
 *
 * Useful for comparisons and aggregation across mixed units.
 */
export function toBase(
  quantity: number,
  code: string,
  catalog: readonly UomDefinition[] = UOM_CATALOG,
): number {
  const unit = resolveUnit(code, catalog);
  return roundTo(quantity * unit.factor, UOM_PRECISION);
}

/** Convert a quantity from the dimension's canonical base unit. */
export function fromBase(
  baseQuantity: number,
  code: string,
  catalog: readonly UomDefinition[] = UOM_CATALOG,
): number {
  const unit = resolveUnit(code, catalog);
  return roundTo(baseQuantity / unit.factor, unit.decimals ?? UOM_PRECISION);
}

/**
 * Whether two units can be converted into one another.
 */
export function areCompatible(
  a: string,
  b: string,
  catalog: readonly UomDefinition[] = UOM_CATALOG,
): boolean {
  try {
    const left = resolveUnit(a, catalog);
    const right = resolveUnit(b, catalog);
    return left.dimension === right.dimension;
  } catch {
    return false;
  }
}

/** The dimension a unit belongs to, or `null` when the unit is unknown. */
export function dimensionOf(
  code: string,
  catalog: readonly UomDefinition[] = UOM_CATALOG,
): UomDimension | null {
  try {
    return resolveUnit(code, catalog).dimension;
  } catch {
    return null;
  }
}

/**
 * Pack-size aware conversion.
 *
 * Packaging hierarchies ("1 box = 12 pieces", "1 carton = 6 boxes") are a
 * tenant-defined relationship rather than a physical dimension. A pack is
 * expressed as a count of its parent unit, so the maths is: base quantity is
 * `packSize * packs`, and the parent quantity is `baseQuantity / packSize`.
 */
export interface PackRelationship {
  /** Code of the smaller unit, e.g. "pcs". */
  childUnit: string;
  /** Code of the larger unit, e.g. "box". */
  parentUnit: string;
  /** How many child units make one parent unit. */
  packSize: number;
}

/**
 * Convert between a packaged unit and its base unit using pack relationships.
 *
 * `convertByPack(2, 'box', 'pcs', [{childUnit:'pcs',parentUnit:'box',packSize:12}])`
 * returns 24.
 */
export function convertByPack(
  quantity: number,
  fromCode: string,
  toCode: string,
  relationships: readonly PackRelationship[],
): number {
  if (!Number.isFinite(quantity)) {
    throw new Error(`Quantity must be a finite number, received ${quantity}`);
  }
  const from = resolveUnit(fromCode);
  const to = resolveUnit(toCode);
  if (from.code === to.code) return quantity;

  // Build the chain of pack relationships so multi-level packs
  // (pallet -> carton -> box -> piece) resolve in one pass.
  const byParent = new Map<string, PackRelationship>();
  for (const relation of relationships) {
    byParent.set(relation.parentUnit.toLowerCase(), relation);
  }

  const chainToBase = (code: string): { total: number; unit: UomDefinition } => {
    let unit = resolveUnit(code);
    let multiplier = 1;
    let guard = 0;
    // Walk up the pack hierarchy while the current unit is a packaged parent.
    while (guard++ < 20) {
      const relation = byParent.get(unit.code.toLowerCase());
      if (!relation) break;
      const child = resolveUnit(relation.childUnit);
      // Only walk up when the child is in the same dimension as the parent,
      // otherwise the pack hierarchy is inconsistent.
      if (child.dimension !== unit.dimension) break;
      multiplier *= relation.packSize;
      unit = child;
    }
    return { total: multiplier, unit };
  };

  const fromChain = chainToBase(from.code);
  const toChain = chainToBase(to.code);

  if (fromChain.unit.dimension !== toChain.unit.dimension) {
    throw new IncompatibleUnitError(
      fromChain.unit.code,
      toChain.unit.code,
      fromChain.unit.dimension,
      toChain.unit.dimension,
    );
  }

  // Physical base units (kg, g, ...) plus the pack multiplier give the
  // canonical base quantity for both sides.
  const fromBaseQuantity = quantity * fromChain.total * fromChain.unit.factor;
  const toBaseQuantity = fromBaseQuantity / toChain.unit.factor;
  return roundTo(toBaseQuantity / toChain.total, UOM_PRECISION);
}

/**
 * Suggest a conversion for a free-text unit that is not in the catalog.
 *
 * Supplier catalogues frequently use units such as "ROLL", "BAG" or "BUNDLE"
 * that only the tenant knows the meaning of. The suggestion is derived from
 * the closest known unit within the same dimension, and is never applied
 * automatically — a tenant must confirm the factor.
 */
export function suggestFactor(
  quantity: number,
  knownQuantity: number,
  fromCode: string,
  toCode: string,
  catalog: readonly UomDefinition[] = UOM_CATALOG,
): number {
  if (!Number.isFinite(quantity) || quantity === 0) {
    throw new Error('A non-zero source quantity is required to infer a factor');
  }
  if (!Number.isFinite(knownQuantity)) {
    throw new Error('The reference quantity must be a finite number');
  }
  // Infer the factor from two observations: knownQuantity in `fromCode`
  // corresponds to `quantity` in `toCode`.
  const baseKnown = toBase(knownQuantity, fromCode, catalog);
  const baseUnknown = toBase(quantity, toCode, catalog);
  if (baseKnown === 0) {
    throw new Error('The reference quantity must not be zero');
  }
  return roundTo(baseUnknown / baseKnown, FACTOR_PRECISION);
}
