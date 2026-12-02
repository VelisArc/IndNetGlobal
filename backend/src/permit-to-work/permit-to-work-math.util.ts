/**
 * Pure arithmetic for permit-to-work and job safety management. No Nest or
 * TypeORM imports, so risk rating, permit validity windows, gas-test freshness,
 * isolation/approval completeness and compliance scoring are exhaustively
 * testable without a database.
 */

export type PtwRiskBand = 'low' | 'medium' | 'high' | 'extreme';

export type PtwPermitStatus =
  | 'draft'
  | 'pending_approval'
  | 'active'
  | 'suspended'
  | 'closed'
  | 'cancelled'
  | 'expired';

export interface PermitValidityResult {
  status: 'valid' | 'not_started' | 'expired' | 'invalid';
  minutes_remaining: number;
  minutes_overdue: number;
  expired: boolean;
}

export interface IsolationCounts {
  required: number;
  applied: number;
  verified: number;
  removed: number;
  pending: number;
  complete: boolean;
  verified_ratio: number;
}

export interface ApprovalCounts {
  required_roles: string[];
  approved_roles: string[];
  missing_roles: string[];
  rejected_roles: string[];
  complete: boolean;
  approved_count: number;
}

export interface PermitLike {
  status: string;
  valid_to?: string | Date | null;
  closed_at?: string | Date | null;
  isolation_required_count?: number;
  isolation_verified_count?: number;
}

export interface ComplianceScore {
  permits_evaluated: number;
  closed_permits: number;
  closed_within_window_pct: number;
  permits_with_isolations: number;
  complete_isolation_count: number;
  complete_isolation_pct: number;
  score: number;
}

export interface JsaStepLike {
  severity?: number | null;
  likelihood?: number | null;
  risk_rating?: number | null;
  residual_severity?: number | null;
  residual_likelihood?: number | null;
  residual_rating?: number | null;
}

export interface JsaExposureResult {
  step_count: number;
  by_band: Record<PtwRiskBand, number>;
  max_inherent_rating: number;
  max_residual_rating: number;
  average_residual_rating: number;
}

export interface FireWatchInput {
  work_started_at?: string | Date | null;
  work_completed_at?: string | Date | null;
  post_watch_minutes?: number;
  as_of?: Date;
}

export interface ConfinementEntryInput {
  permit_activated_at?: string | Date | null;
  entry_at?: string | Date | null;
}

const MINUTE_MS = 60_000;

/** Round to 2 decimals, guarding NaN/Infinity the way SQL numerics would not. */
export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function toTime(value: unknown): number {
  if (value === null || value === undefined || value === '') return Number.NaN;
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'string' || typeof value === 'number') {
    const parsed = new Date(value).getTime();
    return Number.isFinite(parsed) ? parsed : Number.NaN;
  }
  return Number.NaN;
}

/** Clamp severity/likelihood onto the 1-5 scale used by the JSA matrix. */
function clampScore(value: number): number {
  const parsed = Math.trunc(Number(value));
  if (!Number.isFinite(parsed)) return 1;
  return Math.min(5, Math.max(1, parsed));
}

/** Severity × likelihood, clamped onto the documented 1..25 matrix. */
export function riskRating(severity: number, likelihood: number): number {
  return clampScore(severity) * clampScore(likelihood);
}

/**
 * Band for a raw risk rating: 1-4 low, 5-9 medium, 10-15 high, 16-25 extreme.
 * Values outside the matrix (including 0 from an empty JSA) read as low.
 */
export function riskBand(rating: number): PtwRiskBand {
  const value = Math.trunc(Number(rating));
  if (!Number.isFinite(value) || value <= 4) return 'low';
  if (value <= 9) return 'medium';
  if (value <= 15) return 'high';
  return 'extreme';
}

/** Full inherent + residual view of one JSA step. */
export function residualRisk(step: JsaStepLike): {
  severity: number;
  likelihood: number;
  score: number;
  band: PtwRiskBand;
  residual_severity: number;
  residual_likelihood: number;
  residual_score: number;
  residual_band: PtwRiskBand;
} {
  const severity = clampScore(step.severity ?? 1);
  const likelihood = clampScore(step.likelihood ?? 1);
  const residualSeverity = clampScore(
    step.residual_severity === null || step.residual_severity === undefined
      ? (step.severity ?? 1)
      : step.residual_severity,
  );
  const residualLikelihood = clampScore(
    step.residual_likelihood === null || step.residual_likelihood === undefined
      ? (step.likelihood ?? 1)
      : step.residual_likelihood,
  );
  const score = riskRating(severity, likelihood);
  const residualScore = riskRating(residualSeverity, residualLikelihood);
  return {
    severity,
    likelihood,
    score,
    band: riskBand(score),
    residual_severity: residualSeverity,
    residual_likelihood: residualLikelihood,
    residual_score: residualScore,
    residual_band: riskBand(residualScore),
  };
}

/** Default 30-minute atmospheric staleness limit. */
export const GAS_TEST_FRESH_MINUTES = 30;

/**
 * Age of an atmospheric reading in whole minutes. A reading stamped in the
 * future has age 0; a missing or unparseable stamp is NaN, never a number.
 */
export function gasTestAgeMinutes(
  measuredAt: string | Date | null | undefined,
  now: Date = new Date(),
): number {
  const measured = toTime(measuredAt);
  const current = toTime(now);
  if (!Number.isFinite(measured) || !Number.isFinite(current)) {
    return Number.NaN;
  }
  return Math.max(0, Math.floor((current - measured) / MINUTE_MS));
}

/**
 * A reading is fresh when it was taken inside `maxMinutes` of `now`.
 * Missing or unparseable timestamps are never fresh.
 */
export function gasTestFresh(
  measuredAt: string | Date | null | undefined,
  maxMinutes: number = GAS_TEST_FRESH_MINUTES,
  now: Date = new Date(),
): boolean {
  const age = gasTestAgeMinutes(measuredAt, now);
  if (!Number.isFinite(age)) return false;
  return age <= Math.max(0, Math.trunc(Number(maxMinutes) || 0));
}

/**
 * Validity window derived purely from `valid_to` versus now, so the service,
 * the sweep job and the UI all agree on expiry.
 */
export function permitValidity(
  validFrom: string | Date | null | undefined,
  validTo: string | Date | null | undefined,
  now: Date = new Date(),
): PermitValidityResult {
  const from = toTime(validFrom);
  const to = toTime(validTo);
  const current = toTime(now);
  if (
    !Number.isFinite(from) ||
    !Number.isFinite(to) ||
    !Number.isFinite(current)
  ) {
    return {
      status: 'invalid',
      minutes_remaining: 0,
      minutes_overdue: 0,
      expired: false,
    };
  }
  if (current < from) {
    return {
      status: 'not_started',
      minutes_remaining: Math.ceil((to - current) / MINUTE_MS),
      minutes_overdue: 0,
      expired: false,
    };
  }
  if (current > to) {
    return {
      status: 'expired',
      minutes_remaining: 0,
      minutes_overdue: Math.max(0, Math.floor((current - to) / MINUTE_MS)),
      expired: true,
    };
  }
  return {
    status: 'valid',
    minutes_remaining: Math.max(0, Math.ceil((to - current) / MINUTE_MS)),
    minutes_overdue: 0,
    expired: false,
  };
}

/** Count verified isolations and decide whether a permit may be activated. */
export function isolationCompleteness(rows: {
  status?: string | null;
}[]): IsolationCounts {
  const list = Array.isArray(rows) ? rows : [];
  const required = list.length;
  const applied = list.filter((row) => row.status === 'applied').length;
  const verified = list.filter((row) => row.status === 'verified').length;
  const removed = list.filter((row) => row.status === 'removed').length;
  const pending = list.filter(
    (row) =>
      row.status !== 'applied' &&
      row.status !== 'verified' &&
      row.status !== 'removed',
  ).length;
  return {
    required,
    applied,
    verified,
    removed,
    pending,
    complete: required > 0 && verified === required,
    verified_ratio: required > 0 ? round2((verified / required) * 100) : 0,
  };
}

/**
 * Approvals are complete once every required role for the permit's risk level
 * has approved. Medium risk needs the safety officer; high and extreme also
 * need the area owner. Low risk needs nothing.
 */
export function requiredApproverRoles(riskLevel: string): string[] {
  if (riskLevel === 'high' || riskLevel === 'extreme') {
    return ['area_owner', 'safety_officer'];
  }
  if (riskLevel === 'medium') return ['safety_officer'];
  return [];
}

/** Compare the required roles against the recorded approval decisions. */
export function approvalCompleteness(
  requiredRoles: string[],
  approvals: { approver_role: string; decision: string }[],
): ApprovalCounts {
  const roles = Array.isArray(requiredRoles) ? requiredRoles : [];
  const list = Array.isArray(approvals) ? approvals : [];
  const approved = new Set(
    list
      .filter((row) => row.decision === 'approved')
      .map((row) => row.approver_role),
  );
  const rejected = new Set(
    list
      .filter((row) => row.decision === 'rejected')
      .map((row) => row.approver_role),
  );
  const approvedRoles = roles.filter((role) => approved.has(role));
  const rejectedRoles = roles.filter((role) => rejected.has(role));
  const missingRoles = roles.filter(
    (role) => !approved.has(role) && !rejected.has(role),
  );
  return {
    required_roles: roles,
    approved_roles: approvedRoles,
    missing_roles: missingRoles,
    rejected_roles: rejectedRoles,
    complete: roles.length > 0 ? approvedRoles.length === roles.length : true,
    approved_count: approvedRoles.length,
  };
}

/**
 * Compliance score over a population of permits: how often permits close
 * inside their validity window and how often isolation programmes are
 * complete. 0..100, rounded to 2 decimals.
 */
export function ptwComplianceScore(permits: PermitLike[]): ComplianceScore {
  const list = Array.isArray(permits) ? permits : [];
  const closed = list.filter((row) => row.status === 'closed');
  const inWindow = closed.filter((row) => {
    const to = toTime(row.valid_to);
    const at = toTime(row.closed_at);
    if (!Number.isFinite(to) || !Number.isFinite(at)) return false;
    return at <= to;
  });
  const withIsolations = list.filter(
    (row) => (Number(row.isolation_required_count) || 0) > 0,
  );
  const completeIsolations = withIsolations.filter(
    (row) =>
      (Number(row.isolation_verified_count) || 0) >=
      (Number(row.isolation_required_count) || 0),
  );
  const windowScore =
    closed.length > 0 ? (inWindow.length / closed.length) * 100 : 100;
  const isolationScore =
    withIsolations.length > 0
      ? (completeIsolations.length / withIsolations.length) * 100
      : 100;
  return {
    permits_evaluated: list.length,
    closed_permits: closed.length,
    closed_within_window_pct: round2(windowScore),
    permits_with_isolations: withIsolations.length,
    complete_isolation_count: completeIsolations.length,
    complete_isolation_pct: round2(isolationScore),
    score: round2(windowScore * 0.6 + isolationScore * 0.4),
  };
}

/**
 * Hot-work fire watch duration: from work start to completion plus the
 * post-work observation window. Missing bounds yield 0.
 */
export function hotWorkFireWatchMinutes(input: FireWatchInput): number {
  const start = toTime(input.work_started_at);
  if (!Number.isFinite(start)) return 0;
  const completed =
    input.work_completed_at === undefined || input.work_completed_at === null
      ? toTime(input.as_of ?? new Date())
      : toTime(input.work_completed_at);
  if (!Number.isFinite(completed)) return 0;
  const post = Math.max(0, Math.trunc(Number(input.post_watch_minutes) || 0));
  return round2(Math.max(0, (completed - start) / MINUTE_MS) + post);
}

/**
 * Minutes between permit activation and the crew's first confined-space
 * entry; the pre-entry atmospheric re-test the delay protects.
 */
export function confinementEntryDelayMinutes(
  input: ConfinementEntryInput,
): number {
  const activated = toTime(input.permit_activated_at);
  const entry = toTime(input.entry_at);
  if (!Number.isFinite(activated) || !Number.isFinite(entry)) return 0;
  return round2(Math.max(0, (entry - activated) / MINUTE_MS));
}

/** Hazard count per residual band plus the worst step, for exposure reporting. */
export function jsaExposure(steps: JsaStepLike[]): JsaExposureResult {
  const list = Array.isArray(steps) ? steps : [];
  const byBand: Record<PtwRiskBand, number> = {
    low: 0,
    medium: 0,
    high: 0,
    extreme: 0,
  };
  const inherent: number[] = [];
  const residual: number[] = [];
  for (const step of list) {
    const view = residualRisk(step);
    const inherentRating =
      Number(step.risk_rating) > 0 ? Number(step.risk_rating) : view.score;
    const residualRating =
      Number(step.residual_rating) > 0
        ? Number(step.residual_rating)
        : view.residual_score;
    byBand[riskBand(residualRating)] += 1;
    inherent.push(inherentRating);
    residual.push(residualRating);
  }
  return {
    step_count: list.length,
    by_band: byBand,
    max_inherent_rating: inherent.length > 0 ? Math.max(...inherent) : 0,
    max_residual_rating: residual.length > 0 ? Math.max(...residual) : 0,
    average_residual_rating:
      residual.length > 0
        ? round2(
            residual.reduce((sum, value) => sum + value, 0) / residual.length,
          )
        : 0,
  };
}

/** Approver roles a risk level demands, in escalation order. */
export function approvalRolesForRisk(riskLevel: string): string[] {
  return requiredApproverRoles(riskLevel);
}