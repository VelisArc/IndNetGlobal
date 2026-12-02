/**
 * Pure early-payment-discount math. All rates are percentages (0-100),
 * amounts are in the invoice/program currency.
 */

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Buyer's annualised return for paying early.
 * APR = (discount / (1 - discount)) * (365 / days_early)
 */
export function effectiveApr(discountPct: number, daysEarly: number): number {
  const d = Number(discountPct) / 100;
  const days = Math.max(1, Number(daysEarly) || 1);
  if (!(d > 0) || d >= 1) return 0;
  return round2((d / (1 - d)) * (365 / days) * 100);
}

/** Discount percentage required to reach a target annualised return. */
export function pctForApr(targetApr: number, daysEarly: number): number {
  const target = Math.max(0, Number(targetApr) || 0) / 100;
  const days = Math.max(1, Number(daysEarly) || 1);
  const r = target * (days / 365);
  return round2((r / (1 + r)) * 100);
}

export interface DiscountCurve {
  min_discount_pct: number;
  max_discount_pct: number;
  min_annualized_return: number;
  min_days_early: number;
  max_days_early: number;
}

export interface RecommendedOffer {
  discount_pct: number;
  effective_apr: number;
  days_early: number;
}

/**
 * Compute a fair, budget-safe discount for an invoice. Earlier payment is
 * worth less discount (buyer gives up less cash yield), later payment needs
 * a higher discount to clear the target return. Result is clamped to the
 * program boundaries.
 */
export function recommendOffer(
  curve: DiscountCurve,
  dueDate: Date | string,
  asOf: Date | string = new Date(),
): RecommendedOffer {
  const daysEarly = Math.max(
    0,
    Math.floor(
      (new Date(dueDate).getTime() - new Date(asOf).getTime()) / 86_400_000,
    ),
  );
  const minPct = Math.max(0, Number(curve.min_discount_pct) || 0);
  const maxPct = Math.max(minPct, Number(curve.max_discount_pct) || maxPctDefault(minPct));
  if (
    daysEarly < (Number(curve.min_days_early) || 0) ||
    daysEarly > (Number(curve.max_days_early) || Number.MAX_SAFE_INTEGER)
  ) {
    return { discount_pct: 0, effective_apr: 0, days_early: daysEarly };
  }
  const required = pctForApr(curve.min_annualized_return, daysEarly);
  const discountPct = round2(Math.min(maxPct, Math.max(minPct, required)));
  return {
    discount_pct: discountPct,
    effective_apr: effectiveApr(discountPct, daysEarly),
    days_early: daysEarly,
  };
}

function maxPctDefault(min: number): number {
  return Math.max(min, 8);
}

export interface OfferLike {
  status: string;
  invoice_amount: number;
  discount_amount: number;
  net_amount: number;
  effective_apr: number;
  pay_by_date: string;
}

export interface DiscountSummary {
  potential_savings: number;
  realized_savings: number;
  offer_count: number;
  accepted_count: number;
  acceptance_rate_pct: number;
  avg_effective_apr: number;
}

export function summarizeOffers(offers: OfferLike[]): DiscountSummary {
  const eligible = offers.filter((o) =>
    ['offered', 'accepted', 'paid'].includes(o.status),
  );
  const accepted = offers.filter((o) =>
    ['accepted', 'paid'].includes(o.status),
  );
  const potential = eligible.reduce((s, o) => s + Number(o.discount_amount || 0), 0);
  const realized = offers
    .filter((o) => o.status === 'paid')
    .reduce((s, o) => s + Number(o.discount_amount || 0), 0);
  const avgApr =
    eligible.length > 0
      ? eligible.reduce((s, o) => s + Number(o.effective_apr || 0), 0) / eligible.length
      : 0;
  return {
    potential_savings: round2(potential),
    realized_savings: round2(realized),
    offer_count: eligible.length,
    accepted_count: accepted.length,
    acceptance_rate_pct: eligible.length ? round2((accepted.length / eligible.length) * 100) : 0,
    avg_effective_apr: round2(avgApr),
  };
}

/** Cash required over the next `horizonDays` for accepted offers. */
export function cashForecast(offers: OfferLike[], horizonDays: number, asOf = new Date()): number {
  const horizon = Math.max(0, Number(horizonDays) || 0);
  const limit = asOf.getTime() + horizon * 86_400_000;
  return round2(
    offers
      .filter((o) => o.status === 'accepted' || o.status === 'paid')
      .filter((o) => new Date(o.pay_by_date).getTime() <= limit)
      .reduce((s, o) => s + Number(o.net_amount || 0), 0),
  );
}
