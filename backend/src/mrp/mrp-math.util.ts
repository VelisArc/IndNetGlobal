/**
 * Pure MRP math: BOM explosion with scrap and cycle detection, net
 * requirements, lot sizing (L4L / FOQ / EOQ), lead-time offsetting and
 * ISO week bucketing. No I/O — fully unit-testable.
 */

export const round2 = (n: number): number =>
  Math.round((n + Number.EPSILON) * 100) / 100;

export const round4 = (n: number): number =>
  Math.round((n + Number.EPSILON) * 10000) / 10000;

export interface BomLine {
  parent: string;
  component: string;
  qty_per: number;
  scrap_pct: number;
}

export interface DemandLine {
  item: string;
  qty: number;
  due_date: string;
  ref?: string;
}

export interface ExplosionResult {
  /** Aggregated gross requirement per item (includes the demanded roots). */
  totals: Record<string, number>;
  /** Earliest due date per item across the exploded demand. */
  dueDates: Record<string, string>;
  /** Pegging text per item: which demand refs drove it. */
  pegs: Record<string, string[]>;
  /** Detected circular BOM paths (also depth-cap breaches). */
  cycles: string[];
}

/**
 * Explode independent demand through the BOM. Scrap inflates the component
 * requirement. Cycles and depth-cap breaches are reported, never infinite.
 */
export function explodeBom(
  bomMap: Map<string, BomLine[]>,
  demands: DemandLine[],
  maxDepth = 12,
): ExplosionResult {
  const totals: Record<string, number> = {};
  const dueDates: Record<string, string> = {};
  const pegs: Record<string, Set<string>> = {};
  const cycles: string[] = [];

  const visit = (
    item: string,
    qty: number,
    depth: number,
    path: string[],
    ref: string,
    dueDate: string,
  ): void => {
    if (path.includes(item)) {
      cycles.push([...path, item].join(' > '));
      return;
    }
    if (depth > maxDepth) {
      cycles.push(`${[...path, item].join(' > ')} (depth cap ${maxDepth})`);
      return;
    }
    totals[item] = round4((totals[item] || 0) + qty);
    if (!dueDates[item] || dueDate < dueDates[item]) dueDates[item] = dueDate;
    if (!pegs[item]) pegs[item] = new Set<string>();
    pegs[item].add(ref);
    for (const line of bomMap.get(item) || []) {
      const scrap = Math.max(0, line.scrap_pct || 0) / 100;
      const childQty = round4(qty * line.qty_per * (1 + scrap));
      if (childQty <= 0) continue;
      visit(line.component, childQty, depth + 1, [...path, item], ref, dueDate);
    }
  };

  for (const demand of demands) {
    if (!demand.item || demand.qty <= 0) continue;
    visit(
      demand.item,
      round4(demand.qty),
      0,
      [],
      demand.ref || demand.item,
      demand.due_date,
    );
  }

  const pegRecord: Record<string, string[]> = {};
  for (const [item, set] of Object.entries(pegs)) {
    pegRecord[item] = [...set].sort();
  }
  return { totals, dueDates, pegs: pegRecord, cycles };
}

export interface NetRequirement {
  gross: number;
  on_hand: number;
  scheduled_receipts: number;
  safety_stock: number;
  available: number;
  net: number;
}

/** Net requirement = gross - on-hand - scheduled receipts + safety stock. */
export function netRequirement(
  gross: number,
  onHand: number,
  scheduledReceipts: number,
  safetyStock: number,
): NetRequirement {
  const available = round4(Math.max(0, onHand) + Math.max(0, scheduledReceipts));
  const net = Math.max(0, round4(Math.max(0, gross) - available + Math.max(0, safetyStock)));
  return {
    gross: round4(Math.max(0, gross)),
    on_hand: round4(Math.max(0, onHand)),
    scheduled_receipts: round4(Math.max(0, scheduledReceipts)),
    safety_stock: round4(Math.max(0, safetyStock)),
    available,
    net,
  };
}

export type LotRule = 'l4l' | 'foq' | 'eoq';

/** Apply a lot-sizing rule to a net requirement. */
export function lotSize(
  rule: LotRule,
  net: number,
  fixedOrderQty = 0,
  eoqQty = 0,
  moq = 0,
): number {
  if (net <= 0) return 0;
  const floor = Math.max(0, moq);
  if (rule === 'foq') {
    const size = Math.max(1, fixedOrderQty);
    return round4(Math.max(floor, Math.ceil(net / size) * size));
  }
  if (rule === 'eoq') {
    const size = eoqQty > 0 ? eoqQty : Math.max(1, fixedOrderQty);
    return round4(Math.max(floor, Math.ceil(net / size) * size));
  }
  return round4(Math.max(floor, net));
}

/** Classic Wilson EOQ formula. */
export function economicOrderQty(
  annualDemand: number,
  orderingCost: number,
  holdingCostPerUnitYear: number,
): number {
  if (annualDemand <= 0 || orderingCost <= 0 || holdingCostPerUnitYear <= 0) return 0;
  return round2(
    Math.sqrt((2 * annualDemand * orderingCost) / holdingCostPerUnitYear),
  );
}

/** Order-release date = due date minus lead time (clamped, never in future logic here). */
export function offsetDate(dueDate: string, leadTimeDays: number): string {
  const base = new Date(`${dueDate}T00:00:00Z`);
  if (Number.isNaN(base.getTime())) return dueDate;
  base.setUTCDate(base.getUTCDate() - Math.max(0, Math.round(leadTimeDays)));
  return base.toISOString().slice(0, 10);
}

/** ISO-8601 week label, e.g. 2027-W05. */
export function weekOf(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return 'invalid';
  const date = new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()),
  );
  const dayNum = (date.getUTCDay() + 6) % 7; // Monday = 0
  date.setUTCDate(date.getUTCDate() - dayNum + 3); // Thursday of this week
  const firstThursday = new Date(Date.UTC(date.getUTCFullYear(), 0, 4));
  const firstDayNum = (firstThursday.getUTCDay() + 6) % 7;
  firstThursday.setUTCDate(firstThursday.getUTCDate() - firstDayNum + 3);
  const week =
    1 + Math.round((date.getTime() - firstThursday.getTime()) / 604800000);
  return `${date.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

/** Days from today (inclusive) until a due date; negative when overdue. */
export function daysUntil(dueDate: string, today: string): number {
  const due = new Date(`${dueDate}T00:00:00Z`).getTime();
  const now = new Date(`${today}T00:00:00Z`).getTime();
  return Math.round((due - now) / 86400000);
}

/** Late-order warning: order date already in the past. */
export function lateWarning(orderDate: string, today: string): string | null {
  return daysUntil(orderDate, today) < 0
    ? `Order date ${orderDate} is already past (late ${-daysUntil(orderDate, today)}d)`
    : null;
}
