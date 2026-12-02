/**
 * Pure arithmetic for intellectual property portfolio management.
 * No Nest, TypeORM or database imports live here.
 */

export type FeeStatus = 'due' | 'paid' | 'grace' | 'lapsed';
export type ExpiryBand = 'active' | 'expiring_soon' | 'expiring' | 'expired';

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

/** Computes maintenance fee status from due date, grace period and payment. */
export function maintenanceFeeStatus(
  dueDate: string | Date,
  gracePeriodDays: number,
  paidAt?: string | Date | null,
): FeeStatus {
  const days = daysBetween(new Date(), dueDate);
  if (paidAt) return 'paid';
  if (days >= 0) return 'due';
  if (days >= -gracePeriodDays) return 'grace';
  return 'lapsed';
}

/**
 * Computes the expiry band for an IP asset.
 *
 * Bands: `expired` (past), `expiring` (within 30 days — renewal is urgent),
 * `expiring_soon` (within 365 days), `active` (further out or no expiry).
 */
export function ipExpiryBand(
  expiryDate: string | Date | null | undefined,
  asOf: string | Date = new Date(),
): ExpiryBand {
  if (!expiryDate) return 'active';
  const days = daysBetween(asOf, expiryDate);
  if (days < 0) return 'expired';
  if (days <= 30) return 'expiring';
  if (days <= 365) return 'expiring_soon';
  return 'active';
}

/** Next maintenance fee due for an asset. */
export function nextMaintenanceFee(
  fees: Array<{ due_date: string; status: string; fee_number: number }>,
): { due_date: string | null; fee_number: number | null; days_until: number | null; status: FeeStatus | null } {
  const pending = (fees || [])
    .filter((f) => f.status === 'due' || f.status === 'grace')
    .sort((a, b) => new Date(a.due_date).getTime() - new Date(b.due_date).getTime());
  if (pending.length === 0) return { due_date: null, fee_number: null, days_until: null, status: null };
  const next = pending[0];
  return {
    due_date: next.due_date,
    fee_number: next.fee_number,
    days_until: daysBetween(new Date(), next.due_date),
    status: next.status as FeeStatus,
  };
}

/** Portfolio summary statistics. */
export interface PortfolioStatsInput {
  type: string;
  status: string;
  expiry_date?: string | Date | null;
}

export function portfolioStats(assets: PortfolioStatsInput[]) {
  const rows = assets || [];
  const byType = new Map<string, number>();
  const byStatus = new Map<string, number>();
  let expiring = 0;
  let expired = 0;
  for (const asset of rows) {
    byType.set(asset.type, (byType.get(asset.type) || 0) + 1);
    byStatus.set(asset.status, (byStatus.get(asset.status) || 0) + 1);
    const band = ipExpiryBand(asset.expiry_date);
    if (band === 'expiring' || band === 'expiring_soon') expiring++;
    if (band === 'expired') expired++;
  }
  return {
    total: rows.length,
    by_type: Object.fromEntries(byType),
    by_status: Object.fromEntries(byStatus),
    expiring,
    expired,
  };
}

/** Calculates royalty payment from revenue and rate. */
export function calculateRoyalty(
  revenue: number,
  ratePercent: number,
  basis?: string,
  minimumAnnual?: number,
): { royalty: number; minimum_applied: boolean } {
  const rev = Number(revenue) || 0;
  const rate = Number(ratePercent) || 0;
  const royalty = round2((rev * rate) / 100);
  const min = Number(minimumAnnual) || 0;
  if (min > 0 && royalty < min) return { royalty: min, minimum_applied: true };
  return { royalty, minimum_applied: false };
}

/** Generates a deterministic docket number. */
export function ipDocketNumber(prefix: string, sequence: number, date: Date | string): string {
  const stamp = new Date(date).toISOString().slice(0, 10).replace(/-/g, '');
  return `${String(prefix || 'IP').toUpperCase()}-${stamp}-${String(Math.max(0, Math.trunc(sequence))).padStart(4, '0')}`;
}

/** Patent term calculation (simplified: 20 years from filing). */
export function patentExpiryFromFiling(
  filingDate: string | Date,
  adjustmentsDays = 0,
): string {
  const base = new Date(filingDate);
  base.setFullYear(base.getFullYear() + 20);
  if (adjustmentsDays > 0) {
    base.setDate(base.getDate() + adjustmentsDays);
  }
  return base.toISOString().slice(0, 10);
}

/** Trademark renewal period (simplified: 10 years from registration). */
export function trademarkRenewalFromRegistration(
  registrationDate: string | Date,
): string {
  const base = new Date(registrationDate);
  base.setFullYear(base.getFullYear() + 10);
  return base.toISOString().slice(0, 10);
}