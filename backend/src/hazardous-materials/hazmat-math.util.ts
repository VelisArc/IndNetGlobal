/**
 * Hazardous Materials / Dangerous Goods mathematical core.
 *
 * Pure, dependency-free functions for UN dangerous goods compliance:
 * transport-mode compatibility, segregation distance computation, quantity
 * limit lookup, shipping declaration assembly and packaging-group validation.
 * All functions are deterministic and side-effect free so they can be unit
 * tested in isolation and reused by the service layer and the frontend.
 */

export type HazMatClass =
  | '1' | '1.1' | '1.2' | '1.3' | '1.4' | '1.5' | '1.6'
  | '2' | '2.1' | '2.2' | '2.3'
  | '3'
  | '4' | '4.1' | '4.2' | '4.3'
  | '5' | '5.1' | '5.2'
  | '6' | '6.1' | '6.2'
  | '7'
  | '8'
  | '9';

export type HazMatPackingGroup = 'I' | 'II' | 'III';
export type HazMatTransportMode = 'road' | 'rail' | 'sea' | 'air';

export interface HazMatCompatibilityResult {
  compatible: boolean;
  reason?: string;
  segregationRequired?: boolean;
  minSegregationDistanceMeters?: number;
}

export interface HazMatQuantityViolation {
  packingGroup: HazMatPackingGroup;
  quantity: number;
  limit: number;
  exceeded: boolean;
}

export interface HazMatQuantityCheck {
  compliant: boolean;
  totalQuantity: number;
  violations: HazMatQuantityViolation[];
}

export interface HazMatDeclarationLine {
  unNumber: string;
  properShippingName: string;
  hazmatClass: HazMatClass;
  division: string | null;
  packingGroup: HazMatPackingGroup;
  quantity: number;
  unit: 'kg' | 'l';
  label: string[];
  mode: HazMatTransportMode;
  compliant: boolean;
  limit: number;
}

export interface HazMatPackage {
  packingGroup: HazMatPackingGroup;
  quantity: number;
  unit: 'kg' | 'l';
}

export interface HazMatDeclarationItem {
  unNumber: string;
  properShippingName: string;
  hazmatClass: HazMatClass;
  division?: string;
  packingGroup: HazMatPackingGroup;
  quantity: number;
  unit: 'kg' | 'l';
  mode: HazMatTransportMode;
}

/**
 * UN danger class labels referenced by the segregation and compatibility rules.
 */
export const HAZMAT_CLASSES: HazMatClass[] = [
  '1.1', '1.2', '1.3', '1.4', '1.5', '1.6', '1',
  '2.1', '2.2', '2.3', '2',
  '3',
  '4.1', '4.2', '4.3', '4',
  '5.1', '5.2', '5',
  '6.1', '6.2', '6',
  '7',
  '8',
  '9',
];

export const HAZMAT_PACKING_GROUPS: HazMatPackingGroup[] = ['I', 'II', 'III'];

export const HAZMAT_TRANSPORT_MODES: HazMatTransportMode[] = [
  'road', 'rail', 'sea', 'air',
];

export const HAZMAT_LABELS: Record<string, string[]> = {
  '1': ['Explosive'],
  '1.1': ['Explosive - Mass explosion hazard'],
  '1.2': ['Explosive - Projection hazard'],
  '1.3': ['Explosive - Fire hazard'],
  '2.1': ['Flammable gas'],
  '2.2': ['Non-flammable, non-toxic gas'],
  '2.3': ['Toxic gas'],
  '3': ['Flammable liquid'],
  '4.1': ['Flammable solid'],
  '4.2': ['Spontaneously combustible'],
  '4.3': ['Dangerous when wet'],
  '5.1': ['Oxidizer'],
  '5.2': ['Organic peroxide'],
  '6.1': ['Toxic substance'],
  '6.2': ['Infectious substance'],
  '7': ['Radioactive'],
  '8': ['Corrosive'],
  '9': ['Miscellaneous dangerous goods'],
};

/**
 * Maximum quantity (kg / litres) per package for each packing group and
 * transport mode. Values are indicative regulatory defaults and must be
 * confirmed against the applicable national/international regulation before
 * actual shipments are tendered.
 */
const QUANTITY_LIMITS: Record<HazMatTransportMode, Record<HazMatPackingGroup, number>> = {
  road: { I: 1, II: 5, III: 20 },
  rail: { I: 1, II: 5, III: 20 },
  sea: { I: 1, II: 5, III: 20 },
  air: { I: 0, II: 0.5, III: 1 },
};

/**
 * Minimum segregation distance (metres) between incompatible dangerous goods
 * classes when transported together on the same vehicle / vessel.
 */
const SEGREGATION_DISTANCE: Record<string, number> = {
  '1-2': 5,
  '1-3': 5,
  '1-4': 5,
  '1-5': 5,
  '1-6': 5,
  '2-3': 3,
  '2-4': 3,
  '2-5': 3,
  '2-6': 3,
  '2-8': 3,
  '3-4': 3,
  '3-5': 3,
  '3-8': 3,
  '4-5': 3,
  '5-6': 3,
  '5-8': 3,
  '6-8': 3,
  '7-8': 5,
  '8-9': 3,
};

function classKey(cls: HazMatClass): string {
  return String(cls).replace('.', '');
}

function pairKey(a: HazMatClass, b: HazMatClass): string {
  const x = classKey(a);
  const y = classKey(b);
  return x < y ? `${x}-${y}` : `${y}-${x}`;
}

/**
 * Validate a UN number (4 digits). Returns the normalized 4-digit string.
 */
export function validateUnNumber(value: unknown): string {
  const raw = typeof value === 'string' ? value.trim() : value;
  if (raw === undefined || raw === null || raw === '') {
    throw new Error('UN number is required');
  }
  if (typeof raw !== 'string' || !/^\d{4}$/.test(raw)) {
    throw new Error('UN number must be exactly 4 digits');
  }
  return raw;
}

/**
 * Validate a packing group.
 */
export function validatePackingGroup(value: unknown): HazMatPackingGroup {
  const pg = typeof value === 'string' ? value.trim() : value;
  if (!HAZMAT_PACKING_GROUPS.includes(pg as HazMatPackingGroup)) {
    throw new Error(`Packing group must be one of: ${HAZMAT_PACKING_GROUPS.join(', ')}`);
  }
  return pg as HazMatPackingGroup;
}

/**
 * Validate a danger class.
 */
export function validateHazMatClass(value: unknown): HazMatClass {
  const cls = typeof value === 'string' ? value.trim() : value;
  if (!HAZMAT_CLASSES.includes(cls as HazMatClass)) {
    throw new Error(`HazMat class must be one of: ${HAZMAT_CLASSES.join(', ')}`);
  }
  return cls as HazMatClass;
}

/**
 * Maximum permitted quantity per package for a packing group and transport
 * mode. Returns `0` when carriage is prohibited (e.g. packing group I by air).
 */
export function maxQuantityPerPackage(
  packingGroup: HazMatPackingGroup,
  mode: HazMatTransportMode,
): number {
  const byMode = QUANTITY_LIMITS[mode];
  return byMode?.[packingGroup] ?? 0;
}

/**
 * Check whether two dangerous goods classes may be loaded/transported
 * together and, if not, the required segregation distance.
 */
export function checkCompatibility(
  classA: HazMatClass,
  classB: HazMatClass,
  mode: HazMatTransportMode = 'road',
): HazMatCompatibilityResult {
  const key = pairKey(classA, classB);
  const distance = SEGREGATION_DISTANCE[key];

  // Same class is generally compatible with itself.
  if (classKey(classA) === classKey(classB)) {
    return { compatible: true };
  }

  // Explosives (class 1) are broadly incompatible with everything else.
  if (classKey(classA).startsWith('1') || classKey(classB).startsWith('1')) {
    if (classKey(classA) === classKey(classB)) {
      return { compatible: true };
    }
    return {
      compatible: false,
      reason: `Explosives (class ${classA}/${classB}) must be segregated from other dangerous goods`,
      segregationRequired: true,
      minSegregationDistanceMeters: distance ?? 10,
    };
  }

  if (distance !== undefined) {
    return {
      compatible: false,
      reason: `Class ${classA} and class ${classB} require segregation`,
      segregationRequired: true,
      minSegregationDistanceMeters: distance,
    };
  }

  return { compatible: true };
}

/**
 * Check whether each package respects the per-package quantity limit for its
 * packing group and transport mode, and compute the aggregate quantity.
 */
export function checkQuantityLimits(
  packages: HazMatPackage[],
  mode: HazMatTransportMode,
): HazMatQuantityCheck {
  const violations: HazMatQuantityViolation[] = [];
  let totalQuantity = 0;

  for (const pkg of packages) {
    const limit = maxQuantityPerPackage(pkg.packingGroup, mode);
    const exceeded = pkg.quantity > limit;
    violations.push({
      packingGroup: pkg.packingGroup,
      quantity: pkg.quantity,
      limit,
      exceeded,
    });
    totalQuantity += pkg.quantity;
  }

  return { compliant: !violations.some((v) => v.exceeded), totalQuantity, violations };
}

/**
 * Assemble the dangerous goods shipping declaration line items from a set of
 * consignment packages.
 */
export function buildDeclarationLines(
  items: HazMatDeclarationItem[],
): HazMatDeclarationLine[] {
  return items.map((item) => {
    const limit = maxQuantityPerPackage(item.packingGroup, item.mode);
    const compliant = item.quantity <= limit;
    return {
      unNumber: item.unNumber,
      properShippingName: item.properShippingName,
      hazmatClass: item.hazmatClass,
      division: item.division ?? null,
      packingGroup: item.packingGroup,
      quantity: item.quantity,
      unit: item.unit,
      label: HAZMAT_LABELS[item.hazmatClass] ?? [],
      mode: item.mode,
      compliant,
      limit,
    };
  });
}

/**
 * Round a quantity to 3 decimal places for declaration output.
 */
export function roundQty(value: number): number {
  return Math.round(value * 1000) / 1000;
}
