/**
 * Pure allocation mathematics for the cost-allocation (FinOps) engine.
 *
 * The rules implemented here are deliberately deterministic and side-effect
 * free: the same input always produces the same centred allocation, which is a
 * prerequisite for auditable showback/chargeback runs. Totals are handled in
 * integer cents so that the sum of allocated lines always equals the pool
 * total exactly (no pennies are created or lost).
 */

export type DriverMode = 'equal' | 'quantity' | 'value' | 'usage' | 'weight';

export interface AllocationTarget {
  id: string;
  quantity?: number;
  value?: number;
  usage?: number;
  weight?: number;
}

export interface AllocationInput {
  total: number;
  targets: AllocationTarget[];
  mode: DriverMode;
}

export interface AllocationLine {
  target_id: string;
  driver: number;
  share_bps: number;
  amount: number;
  amount_cents: number;
}

export interface AllocationResult {
  lines: AllocationLine[];
  allocated: number;
  residual: number;
  parity: boolean;
  driver_total: number;
}

export interface VarianceResult {
  budget: number;
  actual: number;
  variance: number;
  variance_pct: number;
  band: 'under' | 'on_track' | 'watch' | 'over_budget';
}

const DRIVER_FIELDS: Record<Exclude<DriverMode, 'equal'>, keyof AllocationTarget> = {
  quantity: 'quantity',
  value: 'value',
  usage: 'usage',
  weight: 'weight',
};

/** Round to 2 decimals using integer cents, avoiding binary float drift. */
export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** Convert a money amount to integer cents. */
export function toCents(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100);
}

/** Resolve the driver value for one target. Negative/missing drivers are zero. */
export function resolveDriver(target: AllocationTarget, mode: DriverMode): number {
  if (mode === 'equal') return 1;
  const field = DRIVER_FIELDS[mode];
  const raw = target[field] as unknown;
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0) return 0;
  return raw;
}

/**
 * Allocate a pool total across targets with the largest-remainder method.
 *
 * - Drivers are read from the selected field (or 1 each for `equal`).
 * - If no positive driver exists the pool is split equally, deterministically.
 * - Every cent is assigned: the residual cents go to the largest fractional
 *   remainders, with the original index as a stable tie-breaker.
 * - `parity` is true only when the lines sum exactly to the rounded total.
 */
export function allocateCost(input: AllocationInput): AllocationResult {
  const totalCents = Math.max(0, toCents(input.total));
  const targets = Array.isArray(input.targets) ? input.targets : [];
  if (targets.length === 0) {
    return { lines: [], allocated: 0, residual: 0, parity: totalCents === 0, driver_total: 0 };
  }

  const drivers = targets.map((t) => resolveDriver(t, input.mode));
  let driverTotal = drivers.reduce((sum, d) => sum + d, 0);
  if (driverTotal <= 0) {
    for (let i = 0; i < drivers.length; i++) drivers[i] = 1;
    driverTotal = drivers.length;
  }

  const exact = drivers.map((d) => (totalCents * d) / driverTotal);
  const floors = exact.map((v) => Math.floor(v));
  let assigned = floors.reduce((sum, v) => sum + v, 0);
  const remainder = totalCents - assigned;

  const order = exact
    .map((v, index) => ({ index, fraction: v - Math.floor(v) }))
    .sort((a, b) => b.fraction - a.fraction || a.index - b.index);

  for (let i = 0; i < remainder && i < order.length; i++) {
    floors[order[i].index] += 1;
  }
  assigned = floors.reduce((sum, v) => sum + v, 0);

  const lines: AllocationLine[] = targets.map((target, index) => {
    const cents = floors[index];
    return {
      target_id: target.id,
      driver: roundMoney(drivers[index]),
      share_bps: driverTotal > 0 ? Math.round((drivers[index] / driverTotal) * 10000) : 0,
      amount: roundMoney(cents / 100),
      amount_cents: cents,
    };
  });

  return {
    lines,
    allocated: roundMoney(assigned / 100),
    residual: roundMoney((totalCents - assigned) / 100),
    parity: assigned === totalCents,
    driver_total: roundMoney(driverTotal),
  };
}

/** True when the sum of allocation lines equals the pool total to the cent. */
export function hasParity(lines: AllocationLine[], total: number): boolean {
  const sum = lines.reduce((acc, line) => acc + toCents(line.amount), 0);
  return sum === toCents(total);
}

/** Budget variance with a conservative banding scheme. */
export function computeVariance(actual: number, budget: number): VarianceResult {
  const a = roundMoney(actual);
  const b = roundMoney(budget);
  const variance = roundMoney(b - a);
  const variance_pct = b > 0 ? Math.round((variance / b) * 10000) / 100 : 0;
  let band: VarianceResult['band'];
  if (a > b) band = 'over_budget';
  else if (a > b * 0.9) band = 'watch';
  else if (a >= b * 0.75) band = 'on_track';
  else band = 'under';
  return { budget: b, actual: a, variance, variance_pct, band };
}

export type PeriodFrequency = 'monthly' | 'quarterly' | 'annually';

/** Deterministic YYYY-MM / YYYY-Qn / YYYY period key. */
export function periodKey(value: Date | string, frequency: PeriodFrequency): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) throw new Error('Invalid period date');
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + 1;
  if (frequency === 'monthly') return `${year}-${String(month).padStart(2, '0')}`;
  if (frequency === 'quarterly') return `${year}-Q${Math.ceil(month / 3)}`;
  return String(year);
}

/** FNV-1a hash over a canonical representation of an allocation run. */
export function allocationHash(lines: AllocationLine[]): string {
  const canonical = lines
    .map((l) => `${l.target_id}:${l.amount_cents}:${l.share_bps}`)
    .sort()
    .join('|');
  let hash = 0x811c9dc5;
  for (let i = 0; i < canonical.length; i++) {
    hash ^= canonical.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/** Normalise arbitrary weights to a sum of 1 within floating tolerance. */
export function normalizeWeights(weights: number[]): number[] {
  const safe = weights.map((w) => (Number.isFinite(w) && w > 0 ? w : 0));
  const sum = safe.reduce((a, b) => a + b, 0);
  if (sum <= 0) return safe.map(() => (safe.length ? 1 / safe.length : 0));
  return safe.map((w) => w / sum);
}
