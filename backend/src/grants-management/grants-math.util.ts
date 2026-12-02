/**
 * Pure arithmetic and state rules for grants, awards, milestones and
 * compliance obligations. No Nest, TypeORM or database imports live here.
 */

export type ApplicationStatus =
  | 'draft'
  | 'submitted'
  | 'under_review'
  | 'awarded'
  | 'rejected'
  | 'withdrawn';

export type AwardStatus =
  | 'active'
  | 'on_hold'
  | 'completed'
  | 'terminated'
  | 'clawed_back';

export type MilestoneStatus =
  | 'pending'
  | 'submitted'
  | 'accepted'
  | 'rejected'
  | 'overdue';

export type ComplianceStatus =
  | 'pending'
  | 'submitted'
  | 'accepted'
  | 'overdue'
  | 'waived';

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function nonNegative(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

/** UTC calendar-day distance. Invalid dates are treated as zero. */
export function daysUntil(target: string | Date | null | undefined, asOf: string | Date = new Date()): number {
  if (!target) return 0;
  const end = new Date(target).getTime();
  const start = new Date(asOf).getTime();
  if (!Number.isFinite(end) || !Number.isFinite(start)) return 0;
  return Math.ceil((end - start) / 86400000);
}

export const APPLICATION_TRANSITIONS: Record<ApplicationStatus, ApplicationStatus[]> = {
  draft: ['submitted', 'withdrawn'],
  submitted: ['under_review', 'rejected', 'withdrawn'],
  under_review: ['awarded', 'rejected', 'withdrawn'],
  awarded: [],
  rejected: [],
  withdrawn: [],
};

export const AWARD_TRANSITIONS: Record<AwardStatus, AwardStatus[]> = {
  active: ['on_hold', 'completed', 'terminated', 'clawed_back'],
  on_hold: ['active', 'terminated', 'clawed_back'],
  completed: [],
  terminated: [],
  clawed_back: [],
};

export function canTransition<T extends string>(
  map: Record<T, T[]>,
  from: string,
  to: string,
): boolean {
  const allowed = map[from as T];
  return Array.isArray(allowed) && allowed.includes(to as T);
}

export function validateTransition<T extends string>(
  map: Record<T, T[]>,
  from: string,
  to: string,
  label = 'status',
): string | null {
  if (from === to) return `Already in ${label} ${from}`;
  if (!canTransition(map, from, to)) {
    return `Illegal ${label} transition ${from} -> ${to}`;
  }
  return null;
}

/** A milestone cannot silently age into a different persisted status. */
export function milestoneState(
  dueDate: string | Date | null | undefined,
  asOf: string | Date = new Date(),
  warnDays = 14,
  status?: string,
): 'accepted' | 'submitted' | 'overdue' | 'due_soon' | 'on_track' {
  if (status === 'accepted') return 'accepted';
  if (status === 'submitted') return 'submitted';
  if (status === 'overdue') return 'overdue';
  const days = daysUntil(dueDate, asOf);
  if (days < 0) return 'overdue';
  if (days <= Math.max(0, Number(warnDays) || 0)) return 'due_soon';
  return 'on_track';
}

export function complianceState(
  dueDate: string | Date | null | undefined,
  asOf: string | Date = new Date(),
  warnDays = 14,
  status?: string,
): 'accepted' | 'submitted' | 'waived' | 'overdue' | 'due_soon' | 'on_track' {
  if (status === 'accepted') return 'accepted';
  if (status === 'submitted') return 'submitted';
  if (status === 'waived') return 'waived';
  if (status === 'overdue') return 'overdue';
  const days = daysUntil(dueDate, asOf);
  if (days < 0) return 'overdue';
  if (days <= Math.max(0, Number(warnDays) || 0)) return 'due_soon';
  return 'on_track';
}

/** Percentage of an award already disbursed, clamped to 0..100. */
export function awardUtilization(disbursed: number, awarded: number): number {
  const total = nonNegative(awarded);
  if (total === 0) return 0;
  const used = Math.max(0, nonNegative(disbursed));
  return round2(Math.min(100, (used / total) * 100));
}

/** Remaining program budget after all awarded amounts, never negative. */
export function budgetHeadroom(totalBudget: number, awardedTotals: number[]): number {
  const budget = nonNegative(totalBudget);
  const used = (awardedTotals || []).reduce((sum, value) => sum + nonNegative(value), 0);
  return round2(Math.max(0, budget - used));
}

export function matchingRequirement(awardAmount: number, matchRatePercent: number): number {
  const amount = nonNegative(awardAmount);
  const rate = Math.max(0, Math.min(1000, Number(matchRatePercent) || 0));
  return round2((amount * rate) / 100);
}

export function matchingRatio(grantAmount: number, matchingAmount: number): number {
  const grant = nonNegative(grantAmount);
  if (grant === 0) return 0;
  return round2((nonNegative(matchingAmount) / grant) * 100);
}

export interface ScheduleInput {
  title: string;
  due_date?: string | null;
  amount: number;
  status?: string;
}

export interface ScheduleRow {
  title: string;
  due_date: string | null;
  amount: number;
  cumulative: number;
  status: string;
}

/** Milestone payment plan. Amounts beyond the award are clipped to the cap. */
export function disbursementSchedule(
  milestones: ScheduleInput[],
  awardAmount: number,
): { rows: ScheduleRow[]; total: number; remaining: number; over_awarded: boolean } {
  const cap = nonNegative(awardAmount);
  let cumulative = 0;
  let overAwarded = false;
  const rows = (milestones || []).map((milestone) => {
    const requested = nonNegative(milestone.amount);
    const available = Math.max(0, cap - cumulative);
    const amount = Math.min(requested, available);
    if (amount < requested) overAwarded = true;
    cumulative = round2(cumulative + amount);
    return {
      title: String(milestone.title || ''),
      due_date: milestone.due_date || null,
      amount,
      cumulative,
      status: String(milestone.status || 'pending'),
    };
  });
  return {
    rows,
    total: round2(cumulative),
    remaining: round2(Math.max(0, cap - cumulative)),
    over_awarded: overAwarded,
  };
}

export interface GrantExpenseInput {
  amount: number;
  allowable?: boolean;
  category?: string;
}

export interface AllowableSummary {
  allowable: number;
  disallowed: number;
  total: number;
  allowable_pct: number;
  variance_to_disbursed: number;
}

export function allowableExpenses(
  expenses: GrantExpenseInput[],
  disbursed = 0,
): AllowableSummary {
  let allowable = 0;
  let disallowed = 0;
  for (const expense of expenses || []) {
    const amount = nonNegative(expense?.amount);
    if (expense?.allowable === false) disallowed += amount;
    else allowable += amount;
  }
  const total = round2(allowable + disallowed);
  return {
    allowable: round2(allowable),
    disallowed: round2(disallowed),
    total,
    allowable_pct: total > 0 ? round2((allowable / total) * 100) : 0,
    variance_to_disbursed: round2(nonNegative(disbursed) - allowable),
  };
}

export interface ComplianceInput {
  status: string;
}

/** Accepted obligations as a percentage of obligations still in scope. */
export function complianceScore(obligations: ComplianceInput[]): number {
  const scoped = (obligations || []).filter((item) => item?.status !== 'waived');
  if (scoped.length === 0) return 100;
  const accepted = scoped.filter((item) => item.status === 'accepted').length;
  return round2((accepted / scoped.length) * 100);
}

export interface PortfolioSummary {
  programs: number;
  open_programs: number;
  applications: number;
  awarded: number;
  under_review: number;
  awards: number;
  active_awards: number;
  awarded_total: number;
  disbursed_total: number;
  utilization_pct: number;
}

export function portfolioSummary(
  programs: { status: string }[],
  applications: { status: string }[],
  awards: { status: string; amount: number; disbursed_amount: number }[],
): PortfolioSummary {
  const awardList = awards || [];
  const awardedTotal = awardList.reduce((sum, award) => sum + nonNegative(award?.amount), 0);
  const disbursedTotal = awardList.reduce(
    (sum, award) => sum + nonNegative(award?.disbursed_amount),
    0,
  );
  const applicationList = applications || [];
  return {
    programs: (programs || []).length,
    open_programs: (programs || []).filter((program) => program?.status === 'open').length,
    applications: applicationList.length,
    awarded: applicationList.filter((item) => item?.status === 'awarded').length,
    under_review: applicationList.filter((item) => item?.status === 'under_review').length,
    awards: awardList.length,
    active_awards: awardList.filter((item) => item?.status === 'active').length,
    awarded_total: round2(awardedTotal),
    disbursed_total: round2(disbursedTotal),
    utilization_pct: awardUtilization(disbursedTotal, awardedTotal),
  };
}
