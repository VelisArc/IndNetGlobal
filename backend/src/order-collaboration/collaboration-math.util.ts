/** Pure order-collaboration arithmetic: confirmation reconciliation, ASN checks and delivery windows. */

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function round4(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 10000) / 10000;
}

export interface OrderedLine {
  line_id?: string;
  product_sku: string;
  ordered_qty: number;
  confirmed_qty?: number;
  status?: string;
  confirmed_date?: string | null;
}

export interface ReconciliationResult {
  ordered_qty: number;
  confirmed_qty: number;
  shortfall_qty: number;
  excess_qty: number;
  backordered_lines: string[];
  rejected_lines: string[];
  max_date_variance_days: number;
  risk: 'low' | 'medium' | 'high';
  issues: string[];
}

function daysBetween(from: string | null | undefined, to: string | null | undefined): number {
  if (!from || !to) return 0;
  const start = new Date(from).getTime();
  const end = new Date(to).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 0;
  return Math.round((end - start) / 86400000);
}

/** Compare supplier-confirmed lines with the order and grade the variance. */
export function reconcileAcknowledgement(
  lines: OrderedLine[],
  requestedDate?: string,
): ReconciliationResult {
  let orderedQty = 0;
  let confirmedQty = 0;
  const backordered: string[] = [];
  const rejected: string[] = [];
  const issues: string[] = [];
  let maxVariance = 0;
  for (const line of lines) {
    const ordered = Math.max(0, Number(line.ordered_qty) || 0);
    const confirmed = Math.max(0, Number(line.confirmed_qty) || 0);
    orderedQty = round4(orderedQty + ordered);
    confirmedQty = round4(confirmedQty + confirmed);
    const variance = daysBetween(requestedDate, line.confirmed_date);
    maxVariance = Math.max(maxVariance, variance);
    if (line.status === 'backordered') backordered.push(line.product_sku);
    if (line.status === 'rejected') rejected.push(line.product_sku);
    if (confirmed > ordered) issues.push(`${line.product_sku} confirmed above ordered quantity`);
    if (line.status === 'confirmed' && confirmed <= 0) {
      issues.push(`${line.product_sku} confirmed with zero quantity`);
    }
    if (variance > 30) issues.push(`${line.product_sku} date variance exceeds 30 days`);
  }
  const shortfall = round4(Math.max(0, orderedQty - confirmedQty));
  const excess = round4(Math.max(0, confirmedQty - orderedQty));
  const shortfallPct = orderedQty > 0 ? (shortfall / orderedQty) * 100 : 0;
  let risk: ReconciliationResult['risk'] = 'low';
  if (shortfallPct > 0 || rejected.length || maxVariance > 30 || issues.length) risk = 'medium';
  if (shortfallPct > 25 || backordered.length > 1 || maxVariance > 60) risk = 'high';
  return {
    ordered_qty: round4(orderedQty),
    confirmed_qty: round4(confirmedQty),
    shortfall_qty: shortfall,
    excess_qty: excess,
    backordered_lines: backordered,
    rejected_lines: rejected,
    max_date_variance_days: maxVariance,
    risk,
    issues,
  };
}

export interface AsnPackageInput {
  package_number: string;
  quantity: number;
  weight_kg?: number;
  length_cm?: number;
  width_cm?: number;
  height_cm?: number;
}

export interface AsnCheckResult {
  package_count: number;
  total_quantity: number;
  total_weight_kg: number;
  chargeable_weight_kg: number;
  issues: string[];
  ready: boolean;
}

/** Volumetric weight using the standard cm³/5000 air-freight divisor. */
export function chargeableWeight(
  weightKg: number,
  lengthCm: number,
  widthCm: number,
  heightCm: number,
  divisor = 5000,
): number {
  const volumetric = (Math.max(0, lengthCm) * Math.max(0, widthCm) * Math.max(0, heightCm)) / Math.max(1, divisor);
  return round4(Math.max(0, Number(weightKg) || 0, volumetric));
}

/** Verify that declared package contents and dimensions are internally consistent. */
export function checkAsn(packages: AsnPackageInput[], expectedQuantity?: number): AsnCheckResult {
  const issues: string[] = [];
  const numbers = new Set<string>();
  let totalQuantity = 0;
  let totalWeight = 0;
  let chargeable = 0;
  for (const pkg of packages) {
    const quantity = Number(pkg.quantity) || 0;
    if (quantity <= 0) issues.push(`${pkg.package_number} has a non-positive quantity`);
    if (!pkg.package_number) issues.push('A package is missing its package_number');
    if (numbers.has(pkg.package_number)) issues.push(`Duplicate package_number ${pkg.package_number}`);
    numbers.add(pkg.package_number);
    const weight = Math.max(0, Number(pkg.weight_kg) || 0);
    totalQuantity = round4(totalQuantity + Math.max(0, quantity));
    totalWeight = round4(totalWeight + weight);
    chargeable = round4(
      chargeable +
        chargeableWeight(
          weight,
          Number(pkg.length_cm) || 0,
          Number(pkg.width_cm) || 0,
          Number(pkg.height_cm) || 0,
        ),
    );
  }
  if (packages.length === 0) issues.push('ASN must contain at least one package');
  if (expectedQuantity !== undefined && round4(totalQuantity) !== round4(expectedQuantity)) {
    issues.push(`ASN quantity ${totalQuantity} does not match expected ${expectedQuantity}`);
  }
  return {
    package_count: packages.length,
    total_quantity: round4(totalQuantity),
    total_weight_kg: totalWeight,
    chargeable_weight_kg: chargeable,
    issues,
    ready: issues.length === 0,
  };
}

export interface DeliveryWindowResult {
  within_window: boolean;
  minutes_early: number;
  minutes_late: number;
  score: number;
}

/** Linear punctuality score: 100 inside the slot, decaying to 0 after 24h late. */
export function deliveryWindowScore(
  slotStart: string | Date,
  slotEnd: string | Date,
  actualArrival: string | Date,
): DeliveryWindowResult {
  const start = new Date(slotStart).getTime();
  const end = new Date(slotEnd).getTime();
  const arrival = new Date(actualArrival).getTime();
  if (![start, end, arrival].every(Number.isFinite) || end < start) {
    throw new Error('Invalid delivery window');
  }
  const early = Math.max(0, Math.round((start - arrival) / 60000));
  const late = Math.max(0, Math.round((arrival - end) / 60000));
  const within = arrival >= start && arrival <= end;
  const score = within ? 100 : late > 0 ? Math.max(0, round2(100 - (late / 1440) * 100)) : Math.max(0, round2(100 - (early / 1440) * 100));
  return { within_window: within, minutes_early: early, minutes_late: late, score };
}
