/**
 * Pure arithmetic for recruitment / ATS: funnel conversion, time-to-fill,
 * offer acceptance and interview scoring. No Nest/TypeORM imports so every
 * rule is exhaustively unit-testable and reusable by dashboards and reports.
 */

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export interface FunnelSnapshot {
  applications: number;
  screened: number;
  shortlisted: number;
  interviewing: number;
  offered: number;
  hired: number;
}

export interface FunnelResult {
  screen_rate: number;
  shortlist_rate: number;
  interview_rate: number;
  offer_rate: number;
  hire_rate: number;
  overall_conversion: number;
}

/** Stage-to-stage conversion percentages through the hiring funnel. */
export function hiringFunnelConversion(snapshot: FunnelSnapshot): FunnelResult {
  const applications = Math.max(0, Number(snapshot.applications) || 0);
  const screened = Math.max(0, Number(snapshot.screened) || 0);
  const shortlisted = Math.max(0, Number(snapshot.shortlisted) || 0);
  const interviewing = Math.max(0, Number(snapshot.interviewing) || 0);
  const offered = Math.max(0, Number(snapshot.offered) || 0);
  const hired = Math.max(0, Number(snapshot.hired) || 0);

  const screenRate = applications > 0 ? round2((screened / applications) * 100) : 0;
  const shortlistRate = screened > 0 ? round2((shortlisted / screened) * 100) : 0;
  const interviewRate = shortlisted > 0 ? round2((interviewing / shortlisted) * 100) : 0;
  const offerRate = interviewing > 0 ? round2((offered / interviewing) * 100) : 0;
  const hireRate = offered > 0 ? round2((hired / offered) * 100) : 0;
  const overall = applications > 0 ? round2((hired / applications) * 100) : 0;

  return { screen_rate: screenRate, shortlist_rate: shortlistRate, interview_rate: interviewRate, offer_rate: offerRate, hire_rate: hireRate, overall_conversion: overall };
}

export interface TimeToFillInput {
  requisition_opened_at: string | Date;
  candidate_hired_at?: string | Date;
  requisition_closed_at?: string | Date;
}

export interface TimeToFillResult {
  days_open: number;
  days_to_fill: number | null;
  filled: boolean;
}

/** Business-day aware time-to-fill: days from opening to hire/close. */
export function timeToFillDays(input: TimeToFillInput): TimeToFillResult {
  const opened = new Date(input.requisition_opened_at).getTime();
  const end = input.candidate_hired_at
    ? new Date(input.candidate_hired_at).getTime()
    : input.requisition_closed_at
      ? new Date(input.requisition_closed_at).getTime()
      : null;
  const now = Date.now();
  if (!Number.isFinite(opened)) return { days_open: 0, days_to_fill: null, filled: false };
  const daysOpen = Math.max(0, Math.floor(((end ?? now) - opened) / 86400000));
  const filled = Boolean(input.candidate_hired_at);
  const daysToFill = filled && end ? Math.max(0, Math.floor((end - opened) / 86400000)) : null;
  return { days_open: daysOpen, days_to_fill: daysToFill, filled };
}

export interface OfferAcceptanceInput {
  offersSent: number;
  offersAccepted: number;
  offersRejected: number;
  offersWithdrawn: number;
}

export interface OfferAcceptanceResult {
  sent: number;
  accepted: number;
  rejected: number;
  withdrawn: number;
  acceptanceRate: number;
  rejectionRate: number;
  withdrawRate: number;
  decisionRate: number;
}

/** Offer outcome rates: acceptance, rejection and withdrawal. */
export function offerAcceptanceRate(input: OfferAcceptanceInput): OfferAcceptanceResult {
  const sent = Math.max(0, Number(input.offersSent) || 0);
  const accepted = Math.max(0, Number(input.offersAccepted) || 0);
  const rejected = Math.max(0, Number(input.offersRejected) || 0);
  const withdrawn = Math.max(0, Number(input.offersWithdrawn) || 0);
  const decided = accepted + rejected + withdrawn;
  return {
    sent,
    accepted,
    rejected,
    withdrawn,
    acceptanceRate: sent > 0 ? round2((accepted / sent) * 100) : 0,
    rejectionRate: sent > 0 ? round2((rejected / sent) * 100) : 0,
    withdrawRate: sent > 0 ? round2((withdrawn / sent) * 100) : 0,
    decisionRate: sent > 0 ? round2((decided / sent) * 100) : 0,
  };
}

export interface InterviewScoreInput {
  scores: number[];
}

export interface InterviewScoreResult {
  count: number;
  average: number;
  median: number;
  min: number;
  max: number;
  strongHireShare: number;
  hireShare: number;
}

/** Aggregate interview scores across a requisition or interviewer. */
export function aggregateInterviewScores(input: InterviewScoreInput): InterviewScoreResult {
  const scores = (input.scores || [])
    .map((s) => Number(s))
    .filter((s) => Number.isFinite(s));
  const count = scores.length;
  if (count === 0) {
    return { count: 0, average: 0, median: 0, min: 0, max: 0, strongHireShare: 0, hireShare: 0 };
  }
  const sorted = [...scores].sort((a, b) => a - b);
  const sum = scores.reduce((a, b) => a + b, 0);
  const average = round2(sum / count);
  const mid = Math.floor(count / 2);
  const median = count % 2 === 1 ? round2(sorted[mid]) : round2((sorted[mid - 1] + sorted[mid]) / 2);
  const min = round2(sorted[0]);
  const max = round2(sorted[count - 1]);
  const strongHireShare = round2((scores.filter((s) => s >= 90).length / count) * 100);
  const hireShare = round2((scores.filter((s) => s >= 70).length / count) * 100);
  return { count, average, median, min, max, strongHireShare, hireShare };
}

export interface SalaryBandInput {
  salaryMin: number;
  salaryMax: number;
  offeredCtc: number;
}

export interface SalaryBandResult {
  withinBand: boolean;
  penetrationPct: number;
  variancePct: number;
  midpoint: number;
}

/** Check whether an offered CTC sits inside the requisition salary band. */
export function salaryBandCheck(input: SalaryBandInput): SalaryBandResult {
  const min = Math.max(0, Number(input.salaryMin) || 0);
  const max = Math.max(0, Number(input.salaryMax) || 0);
  const ctc = Math.max(0, Number(input.offeredCtc) || 0);
  const midpoint = min > 0 && max > 0 ? round2((min + max) / 2) : 0;
  const withinBand = min > 0 && max > 0 ? ctc >= min && ctc <= max : true;
  const penetration = min > 0 && max > 0 && max > min ? round2(((ctc - min) / (max - min)) * 100) : 0;
  const variance = midpoint > 0 ? round2(((ctc - midpoint) / midpoint) * 100) : 0;
  return { withinBand, penetrationPct: penetration, variancePct: variance, midpoint };
}
