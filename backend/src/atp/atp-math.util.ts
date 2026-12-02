/**
 * Pure Available-to-Promise (ATP) / Capable-to-Promise (CTP) arithmetic.
 *
 * The engine computes net availability by netting supply against demand
 * across daily/weekly/monthly horizons. No Nest, TypeORM or database
 * imports live here. All functions are deterministic and easy to unit test.
 */

export type AtpDemandType =
  | 'sales_order'
  | 'purchase_order'
  | 'production_order'
  | 'transfer_order'
  | 'forecast'
  | 'manual';
export type AtpSupplyType =
  | 'purchase_order'
  | 'production_order'
  | 'transfer_in'
  | 'stock_receipt'
  | 'on_hand'
  | 'safety_stock';
export type AtpHorizonType = 'daily' | 'weekly' | 'monthly';
export type AtpConsumptionMethod = 'forward' | 'backward';

export interface AtpDemandInput {
  id: string;
  itemId: string;
  warehouseId?: string | null;
  demandType: AtpDemandType;
  sourceId?: string | null;
  quantity: number;
  requiredDate: string | Date;
  priority?: number;
}

export interface AtpSupplyInput {
  id: string;
  itemId: string;
  warehouseId?: string | null;
  supplyType: AtpSupplyType;
  sourceId?: string | null;
  quantity: number;
  availableDate: string | Date;
  committedQuantity?: number;
  expiresOn?: string | Date | null;
}

export interface AtpPolicyInput {
  timeFenceDays: number;
  demandTimeFenceDays: number;
  supplyTimeFenceDays: number;
  horizonDays: number;
  includeSafetyStock: boolean;
  includeOnHand: boolean;
  includePurchaseOrders: boolean;
  includeProductionOrders: boolean;
  includeTransfersIn: boolean;
  includeForecasts: boolean;
  consumptionMethod: AtpConsumptionMethod;
  peggingEnabled: boolean;
  autoPromise: boolean;
}

export interface AtpDayNetting {
  date: string;
  demand: number;
  supply: number;
  atp: number;
  ctp: number;
  netChange: number;
}

export interface AtpCalculationResult {
  itemId: string;
  onHand: number;
  availableToPromise: number;
  capableToPromise: number;
  netChange: number;
  firstPromiseDate: string | null;
  firstCpPromiseDate: string | null;
  totalDemand: number;
  totalSupply: number;
  daily: AtpDayNetting[];
  weekly: AtpDayNetting[];
  monthly: AtpDayNetting[];
}

const MS_PER_DAY = 86400000;

function normalizeDate(d: string | Date): Date {
  const date = new Date(d);
  date.setHours(0, 0, 0, 0);
  return date;
}

function dateKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function weekKey(d: Date): string {
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  const monday = new Date(d.setDate(diff));
  monday.setHours(0, 0, 0, 0);
  return dateKey(monday);
}

function monthKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

/**
 * Main ATP/CTP calculation engine.
 *
 * 1. Filters supply/demand by policy (time fences, included types)
 * 2. Sorts by date (ascending for forward consumption)
 * 3. Performs daily netting: ATP = running supply - running demand
 * 4. Computes CTP by adding future unconfirmed supply (POs, POs, transfers)
 * 5. Aggregates to weekly/monthly buckets
 */
export function calculateAtp(inputs: {
  demands: AtpDemandInput[];
  supplies: AtpSupplyInput[];
  policy: AtpPolicyInput;
  onHand: number;
  safetyStock: number;
  snapshotDate: string | Date;
}): AtpCalculationResult {
  const { demands, supplies, policy, onHand, safetyStock, snapshotDate } = inputs;
  const snap = normalizeDate(snapshotDate);

  // Build horizon boundary
  const horizonEnd = addDays(snap, policy.horizonDays);

  // Filter demands by policy
  const filteredDemands = demands
    .filter((d) => {
      const rd = normalizeDate(d.requiredDate);
      if (rd < snap) return false;
      if (rd > horizonEnd) return false;

      // Demand time fence
      if (policy.demandTimeFenceDays > 0) {
        const fenceEnd = addDays(snap, policy.demandTimeFenceDays);
        if (rd > fenceEnd) return false;
      }

      // Type inclusion
      if (d.demandType === 'forecast' && !policy.includeForecasts) return false;
      return true;
    })
    .sort((a, b) => {
      const ad = normalizeDate(a.requiredDate).getTime();
      const bd = normalizeDate(b.requiredDate).getTime();
      if (ad !== bd) return ad - bd;
      // Higher priority first
      return (b.priority ?? 0) - (a.priority ?? 0);
    });

  // Filter supplies by policy
  const filteredSupplies = supplies
    .filter((s) => {
      const ad = normalizeDate(s.availableDate);
      if (ad < snap) return false;
      if (ad > horizonEnd) return false;

      // Supply time fence
      if (policy.supplyTimeFenceDays > 0) {
        const fenceEnd = addDays(snap, policy.supplyTimeFenceDays);
        if (ad > fenceEnd) return false;
      }

      // Type inclusion
      if (s.supplyType === 'purchase_order' && !policy.includePurchaseOrders) return false;
      if (s.supplyType === 'production_order' && !policy.includeProductionOrders) return false;
      if (s.supplyType === 'transfer_in' && !policy.includeTransfersIn) return false;
      if (s.supplyType === 'on_hand' && !policy.includeOnHand) return false;
      if (s.supplyType === 'safety_stock' && !policy.includeSafetyStock) return false;
      return true;
    })
    .sort((a, b) => normalizeDate(a.availableDate).getTime() - normalizeDate(b.availableDate).getTime());

  // Separate on-hand and safety stock
  const onHandSupply = filteredSupplies.filter((s) => s.supplyType === 'on_hand');
  const safetyStockSupply = filteredSupplies.filter((s) => s.supplyType === 'safety_stock');
  const futureSupplies = filteredSupplies.filter(
    (s) => s.supplyType !== 'on_hand' && s.supplyType !== 'safety_stock',
  );

  const onHandQty = onHandSupply.reduce((sum, s) => sum + s.quantity, 0);
  const safetyStockQty = safetyStockSupply.reduce((sum, s) => sum + s.quantity, 0);

  // Daily netting
  const dailyMap = new Map<string, { demand: number; supply: number }>();

  // Initialize daily map for every day in horizon
  for (let d = 0; d <= policy.horizonDays; d++) {
    const day = addDays(snap, d);
    dailyMap.set(dateKey(day), { demand: 0, supply: 0 });
  }

  // Accumulate demands
  for (const d of filteredDemands) {
    const day = dateKey(normalizeDate(d.requiredDate));
    const entry = dailyMap.get(day);
    if (entry) entry.demand += d.quantity;
  }

  // Accumulate supplies
  for (const s of filteredSupplies) {
    const day = dateKey(normalizeDate(s.availableDate));
    const entry = dailyMap.get(day);
    if (entry) entry.supply += s.quantity - (s.committedQuantity ?? 0);
  }

  // Compute running ATP/CTP
  const daily: AtpDayNetting[] = [];
  let runningAtp = onHandQty;
  let runningCtp = onHandQty + safetyStockQty;

  const sortedDays = Array.from(dailyMap.entries()).sort(([a], [b]) => a.localeCompare(b));

  for (const [dateKeyStr, { demand, supply }] of sortedDays) {
    runningAtp = runningAtp + supply - demand;
    runningCtp = runningCtp + supply - demand;

    const atp = Math.max(runningAtp, 0);
    const ctp = Math.max(runningCtp, 0);

    daily.push({
      date: dateKeyStr,
      demand,
      supply,
      atp,
      ctp,
      netChange: supply - demand,
    });
  }

  // Find first promise dates
  let firstPromiseDate: string | null = null;
  let firstCpPromiseDate: string | null = null;

  for (const day of daily) {
    if (!firstPromiseDate && day.atp > 0) firstPromiseDate = day.date;
    if (!firstCpPromiseDate && day.ctp > 0) firstCpPromiseDate = day.date;
  }

  // Weekly aggregation
  const weeklyMap = new Map<string, { demand: number; supply: number }>();
  for (const day of daily) {
    const wk = weekKey(normalizeDate(day.date));
    const entry = weeklyMap.get(wk) || { demand: 0, supply: 0 };
    entry.demand += day.demand;
    entry.supply += day.supply;
    weeklyMap.set(wk, entry);
  }

  const weekly: AtpDayNetting[] = [];
  let wAtp = onHandQty;
  let wCtp = onHandQty + safetyStockQty;
  for (const [dateKeyStr, { demand, supply }] of Array.from(weeklyMap.entries()).sort(([a], [b]) => a.localeCompare(b))) {
    wAtp = wAtp + supply - demand;
    wCtp = wCtp + supply - demand;
    weekly.push({
      date: dateKeyStr,
      demand,
      supply,
      atp: Math.max(wAtp, 0),
      ctp: Math.max(wCtp, 0),
      netChange: supply - demand,
    });
  }

  // Monthly aggregation
  const monthlyMap = new Map<string, { demand: number; supply: number }>();
  for (const day of daily) {
    const mk = monthKey(normalizeDate(day.date));
    const entry = monthlyMap.get(mk) || { demand: 0, supply: 0 };
    entry.demand += day.demand;
    entry.supply += day.supply;
    monthlyMap.set(mk, entry);
  }

  const monthly: AtpDayNetting[] = [];
  let mAtp = onHandQty;
  let mCtp = onHandQty + safetyStockQty;
  for (const [dateKeyStr, { demand, supply }] of Array.from(monthlyMap.entries()).sort(([a], [b]) => a.localeCompare(b))) {
    mAtp = mAtp + supply - demand;
    mCtp = mCtp + supply - demand;
    monthly.push({
      date: dateKeyStr,
      demand,
      supply,
      atp: Math.max(mAtp, 0),
      ctp: Math.max(mCtp, 0),
      netChange: supply - demand,
    });
  }

  const totalDemand = filteredDemands.reduce((sum, d) => sum + d.quantity, 0);
  const totalSupply = filteredSupplies.reduce((sum, s) => sum + s.quantity - (s.committedQuantity ?? 0), 0);

  return {
    itemId: filteredDemands[0]?.itemId ?? filteredSupplies[0]?.itemId ?? '',
    onHand: onHandQty,
    availableToPromise: daily[daily.length - 1]?.atp ?? onHandQty,
    capableToPromise: daily[daily.length - 1]?.ctp ?? onHandQty + safetyStockQty,
    netChange: totalSupply - totalDemand,
    firstPromiseDate,
    firstCpPromiseDate,
    totalDemand,
    totalSupply,
    daily,
    weekly,
    monthly,
  };
}

/**
 * Promise a specific demand quantity against available supply (pegging).
 * Returns the supply IDs and quantities consumed.
 */
export function pegDemandToSupply(
  demandQty: number,
  supplies: AtpSupplyInput[],
  policy: AtpPolicyInput,
): Array<{ supplyId: string; quantity: number }> {
  if (!policy.peggingEnabled) return [];

  const sorted = supplies
    .filter((s) => s.quantity > (s.committedQuantity ?? 0))
    .sort((a, b) => {
      // Prefer earlier available date, then on-hand
      const ad = normalizeDate(a.availableDate).getTime();
      const bd = normalizeDate(b.availableDate).getTime();
      if (ad !== bd) return ad - bd;
      return a.supplyType === 'on_hand' ? -1 : 1;
    });

  const result: Array<{ supplyId: string; quantity: number }> = [];
  let remaining = demandQty;

  for (const s of sorted) {
    if (remaining <= 0) break;
    const available = s.quantity - (s.committedQuantity ?? 0);
    if (available <= 0) continue;

    const take = Math.min(remaining, available);
    result.push({ supplyId: s.id, quantity: take });
    remaining -= take;
  }

  return result;
}

/**
 * Round quantity to 4 decimals.
 */
export function roundQty(value: number): number {
  return Math.round((value + Number.EPSILON) * 10000) / 10000;
}