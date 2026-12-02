/**
 * Pure reverse-logistics math: recovery valuation, SLA state and RMA numbering.
 */

const round2 = (n: number) => Math.round(n * 100) / 100;

export type DispositionLike =
  | 'pending'
  | 'restock'
  | 'return_to_supplier'
  | 'scrap'
  | 'repair'
  | 'liquidate';

export interface ReturnItemLike {
  qty_accepted: number;
  unit_cost: number;
  disposition: DispositionLike;
}

/** Share of unit cost recovered for each final disposition. */
export const DISPOSITION_RECOVERY: Record<DispositionLike, number> = {
  pending: 0,
  restock: 1,
  return_to_supplier: 0.8,
  repair: 0.6,
  liquidate: 0.3,
  scrap: 0,
};

export function lineRecovery(item: ReturnItemLike): number {
  const qty = Math.max(0, Number(item.qty_accepted) || 0);
  const cost = Math.max(0, Number(item.unit_cost) || 0);
  const fraction = DISPOSITION_RECOVERY[item.disposition] ?? 0;
  return round2(qty * cost * fraction);
}

export interface RecoverySummary {
  gross_value: number;
  recovered_value: number;
  recovery_rate_pct: number;
}

export function computeRecovery(items: ReturnItemLike[]): RecoverySummary {
  const gross = items.reduce(
    (s, i) => s + Math.max(0, Number(i.qty_accepted) || 0) * Math.max(0, Number(i.unit_cost) || 0),
    0,
  );
  const recovered = items.reduce((s, i) => s + lineRecovery(i), 0);
  return {
    gross_value: round2(gross),
    recovered_value: round2(recovered),
    recovery_rate_pct: gross > 0 ? round2((recovered / gross) * 100) : 0,
  };
}

export type SlaState = 'received' | 'on_track' | 'due_soon' | 'overdue';

export function slaState(
  expectedAt: Date | string | null | undefined,
  receivedAt: Date | string | null | undefined,
  now: Date = new Date(),
): SlaState {
  if (receivedAt) return 'received';
  if (!expectedAt) return 'on_track';
  const diffDays = (new Date(expectedAt).getTime() - now.getTime()) / 86_400_000;
  if (diffDays < 0) return 'overdue';
  if (diffDays <= 2) return 'due_soon';
  return 'on_track';
}

/** Human-readable, sequential RMA number, e.g. RMA-2611-00042. */
export function generateRmaNumber(date: Date, sequence: number): string {
  const yy = String(date.getUTCFullYear()).slice(-2);
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const seq = String(Math.max(1, Math.floor(sequence))).padStart(5, '0');
  return `RMA-${yy}${mm}-${seq}`;
}
