/**
 * Pure arithmetic and analytics for talent acquisition. No Nest, TypeORM or
 * database imports live here so the rules can be unit-tested in isolation.
 */

export type AgingBand = 'fresh' | 'normal' | 'aging' | 'critical';
export type BandCheck = 'below' | 'within' | 'above';

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function daysBetween(asOf: string | Date, target: string | Date): number {
  const start = new Date(asOf).getTime();
  const end = new Date(target).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 0;
  return Math.ceil((end - start) / 86400000);
}

export interface ScoreComponent {
  score: number;
  weight?: number;
}

/** Weighted interview score; a missing/invalid weight counts as one. */
export function applicationScore(components: ScoreComponent[]): number {
  let weighted = 0;
  let total = 0;
  for (const item of components || []) {
    const score = Math.max(0, Math.min(100, Number(item?.score) || 0));
    const weight = Number(item?.weight);
    const usable = Number.isFinite(weight) && weight > 0 ? weight : 1;
    weighted += score * usable;
    total += usable;
  }
  return total > 0 ? round2(weighted / total) : 0;
}

/** Monotonic progress value used to guard backwards stage transitions. */
export const STAGE_INDEX: Record<string, number> = {
  applied: 0,
  screen: 1,
  assess: 2,
  interview: 3,
  offer: 4,
  hired: 5,
  rejected: 5,
  withdrawn: 5,
};

export function stageRank(stage: string): number {
  return STAGE_INDEX[stage] ?? -1;
}

export function isTerminalStage(stage: string): boolean {
  return ['hired', 'rejected', 'withdrawn'].includes(stage);
}

/** Normalises an email into a stable dedupe key. */
export function emailKey(email: string): string {
  return String(email || '')
    .trim()
    .toLowerCase();
}

export interface RequisitionHealthInput {
  openings: number;
  filled: number;
  created_at: string | Date;
  target_date?: string | Date | null;
  status: string;
  applications: number;
}

export interface RequisitionHealth {
  days_open: number;
  days_to_target: number | null;
  aging_band: AgingBand;
  fill_pct: number;
  remaining: number;
  breached: boolean;
}

/** Open requisitions age from creation; a past target date is a breach. */
export function requisitionHealth(
  requisition: RequisitionHealthInput,
  asOf: string | Date = new Date(),
): RequisitionHealth {
  const daysOpen = Math.max(0, daysBetween(requisition.created_at, asOf));
  const daysToTarget = requisition.target_date
    ? daysBetween(asOf, requisition.target_date)
    : null;
  const band: AgingBand =
    daysOpen > 90 ? 'critical' : daysOpen > 45 ? 'aging' : daysOpen > 14 ? 'normal' : 'fresh';
  const openings = Math.max(0, Number(requisition.openings) || 0);
  const filled = Math.max(0, Number(requisition.filled) || 0);
  const remaining = Math.max(0, openings - filled);
  return {
    days_open: daysOpen,
    days_to_target: daysToTarget,
    aging_band: band,
    fill_pct: openings > 0 ? round2((Math.min(filled, openings) / openings) * 100) : 0,
    remaining,
    breached:
      ['open', 'on_hold'].includes(requisition.status) && daysToTarget !== null && daysToTarget < 0,
  };
}

const FUNNEL_STAGES = ['applied', 'screen', 'assess', 'interview', 'offer', 'hired'];

export interface FunnelRow {
  stage: string;
  count: number;
  conversion_pct: number;
}

/** Funnel counts include everyone who reached at least a given stage. */
export function funnelMetrics(applications: Array<{ stage: string }>): FunnelRow[] {
  const rows = applications || [];
  const reached = (stage: string) => {
    const target = stageRank(stage);
    return rows.filter((row) => stageRank(row.stage) >= target).length;
  };
  const applied = reached('applied');
  return FUNNEL_STAGES.map((stage, index) => ({
    stage,
    count: reached(stage),
    conversion_pct:
      index === 0 || applied === 0 ? 100 : round2((reached(stage) / applied) * 100),
  }));
}

export function offerAcceptance(
  offers: Array<{ status: string }>,
): { total: number; accepted: number; declined: number; open: number; acceptance_pct: number } {
  const rows = offers || [];
  const accepted = rows.filter((row) => row.status === 'accepted').length;
  const declined = rows.filter((row) => row.status === 'declined').length;
  const decided = accepted + declined;
  return {
    total: rows.length,
    accepted,
    declined,
    open: rows.filter((row) => ['draft', 'approved', 'sent'].includes(row.status)).length,
    acceptance_pct: decided > 0 ? round2((accepted / decided) * 100) : 0,
  };
}

/** Compares a proposed salary with a requisition's budget band. Null/undefined bounds are unbounded. */
export function salaryBandCheck(
  salary: number,
  min: number | null | undefined,
  max: number | null | undefined,
): BandCheck {
  const value = Number(salary) || 0;
  const floor = min == null ? null : Number(min);
  const ceiling = max == null ? null : Number(max);
  if (floor != null && Number.isFinite(floor) && value < floor) return 'below';
  if (ceiling != null && Number.isFinite(ceiling) && value > ceiling) return 'above';
  return 'within';
}

export interface HiringStatsInput {
  stage: string;
  rating?: number;
}

export function hiringStats(applications: HiringStatsInput[]) {
  const rows = applications || [];
  const rated = rows.filter((row) => Number(row.rating) > 0);
  return {
    total: rows.length,
    hired: rows.filter((row) => row.stage === 'hired').length,
    rejected: rows.filter((row) => row.stage === 'rejected').length,
    withdrawn: rows.filter((row) => row.stage === 'withdrawn').length,
    active: rows.filter((row) => !isTerminalStage(row.stage)).length,
    average_rating:
      rated.length > 0
        ? round2(rated.reduce((sum, row) => sum + Number(row.rating || 0), 0) / rated.length)
        : 0,
    hire_pct: rows.length > 0 ? round2((rows.filter((r) => r.stage === 'hired').length / rows.length) * 100) : 0,
  };
}

/** Server-generated, stable and sortable document number. */
export function recruitingNumber(prefix: string, sequence: number, date: Date | string): string {
  const stamp = new Date(date).toISOString().slice(0, 10).replace(/-/g, '');
  return `${String(prefix || 'REC').toUpperCase()}-${stamp}-${String(Math.max(0, Math.trunc(sequence))).padStart(5, '0')}`;
}

/** Maps a numeric interview score to a standard recommendation label. */
export function recommendationFor(score: number): string {
  const value = Number(score) || 0;
  if (value >= 85) return 'strong_hire';
  if (value >= 70) return 'hire';
  if (value >= 50) return 'no_hire';
  return 'strong_no_hire';
}
