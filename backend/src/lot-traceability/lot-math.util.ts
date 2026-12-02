/**
 * Pure lot-traceability math: expiry windows, FEFO ranking, ledger balance
 * verification, genealogy traversal and recall scope computation. No I/O.
 */

export function round4(value: number): number {
  return Math.round((value + Number.EPSILON) * 10000) / 10000;
}

/** Whole calendar days from `today` to `expiry` (negative when expired). */
export function daysToExpiry(expiry: string | null | undefined, today: string): number | null {
  if (!expiry || !/^\d{4}-\d{2}-\d{2}$/.test(expiry)) return null;
  const exp = new Date(`${expiry}T00:00:00Z`).getTime();
  const now = new Date(`${today}T00:00:00Z`).getTime();
  if (!Number.isFinite(exp) || !Number.isFinite(now)) return null;
  return Math.round((exp - now) / 86_400_000);
}

export type ExpiryLevel = 'none' | 'warning' | 'critical' | 'expired';

export function expiryAlertLevel(
  days: number | null,
  warningDays = 30,
  criticalDays = 7,
): ExpiryLevel {
  if (days === null) return 'none';
  if (days < 0) return 'expired';
  if (days <= criticalDays) return 'critical';
  if (days <= warningDays) return 'warning';
  return 'none';
}

export interface FefoLot {
  id: string;
  expiry_date: string | null;
  received_date: string | null;
  quantity: number;
  status: string;
}

/** First-expiry-first-out ranking of available, in-stock lots. */
export function fefoOrder(lots: FefoLot[]): FefoLot[] {
  return lots
    .filter((l) => l.status === 'available' && Number(l.quantity) > 0)
    .slice()
    .sort((a, b) => {
      const ae = a.expiry_date ?? '9999-12-31';
      const be = b.expiry_date ?? '9999-12-31';
      if (ae !== be) return ae < be ? -1 : 1;
      const ar = a.received_date ?? '9999-12-31';
      const br = b.received_date ?? '9999-12-31';
      if (ar !== br) return ar < br ? -1 : 1;
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    });
}

/** Allocate quantity across FEFO-ranked lots; report any shortfall. */
export function fefoAllocate(
  lots: FefoLot[],
  quantity: number,
): { allocations: { lot_id: string; quantity: number }[]; shortfall: number } {
  const allocations: { lot_id: string; quantity: number }[] = [];
  let remaining = round4(quantity);
  for (const lot of fefoOrder(lots)) {
    if (remaining <= 0) break;
    const take = round4(Math.min(remaining, Number(lot.quantity)));
    if (take > 0) {
      allocations.push({ lot_id: lot.id, quantity: take });
      remaining = round4(remaining - take);
    }
  }
  return { allocations, shortfall: Math.max(0, remaining) };
}

export interface MovementLike {
  quantity_delta: number;
  balance_after: number;
  created_at?: Date | string;
}

/** Verify a ledger replays cleanly; returns the first mismatch index or -1. */
export function verifyBalance(movements: MovementLike[], opening = 0): number {
  let balance = round4(opening);
  for (let i = 0; i < movements.length; i++) {
    balance = round4(balance + Number(movements[i].quantity_delta));
    if (Math.abs(balance - Number(movements[i].balance_after)) > 0.0001) return i;
  }
  return -1;
}

export interface LinkLike {
  parent_lot_id: string;
  child_lot_id: string;
  quantity: number;
}

export interface TraceResult {
  root: string;
  lots: string[];
  edges: LinkLike[];
}

/** Cycle-safe breadth-first genealogy traversal in either direction. */
export function trace(
  root: string,
  links: LinkLike[],
  direction: 'forward' | 'backward',
): TraceResult {
  const visited = new Set<string>([root]);
  const queue = [root];
  const edges: LinkLike[] = [];
  while (queue.length) {
    const current = queue.shift()!;
    const next = links.filter((l) =>
      direction === 'forward' ? l.parent_lot_id === current : l.child_lot_id === current,
    );
    for (const edge of next) {
      edges.push(edge);
      const node = direction === 'forward' ? edge.child_lot_id : edge.parent_lot_id;
      if (!visited.has(node)) {
        visited.add(node);
        queue.push(node);
      }
    }
  }
  return { root, lots: [...visited], edges };
}

export interface RecallScope {
  recalledLots: string[];
  affectedLots: string[];
  affectedSerials: number;
  totalAffectedQuantity: number;
}

/** Downstream recall scope: recalled lots + descendants + registered serials. */
export function recallScope(
  recalledLotIds: string[],
  links: LinkLike[],
  serials: { lot_id: string }[],
  quantities: Record<string, number> = {},
): RecallScope {
  const affected = new Set<string>(recalledLotIds);
  for (const id of recalledLotIds) {
    for (const lot of trace(id, links, 'forward').lots) affected.add(lot);
  }
  return {
    recalledLots: [...new Set(recalledLotIds)],
    affectedLots: [...affected],
    affectedSerials: serials.filter((s) => affected.has(s.lot_id)).length,
    totalAffectedQuantity: round4(
      [...affected].reduce((sum, id) => sum + Number(quantities[id] ?? 0), 0),
    ),
  };
}

/** Expiry buckets for dashboard summaries. */
export function expiryBuckets(
  lots: { expiry_date: string | null }[],
  today: string,
  warningDays = 30,
  criticalDays = 7,
) {
  const buckets = { expired: 0, critical: 0, warning: 0, healthy: 0, undated: 0 };
  for (const lot of lots) {
    const level = expiryAlertLevel(daysToExpiry(lot.expiry_date, today), warningDays, criticalDays);
    if (!lot.expiry_date) buckets.undated += 1;
    else if (level === 'expired') buckets.expired += 1;
    else if (level === 'critical') buckets.critical += 1;
    else if (level === 'warning') buckets.warning += 1;
    else buckets.healthy += 1;
  }
  return buckets;
}
