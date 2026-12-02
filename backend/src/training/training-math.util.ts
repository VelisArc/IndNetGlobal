/**
 * Pure arithmetic for training, certification and competency management.
 * No Nest, TypeORM or database imports live here.
 */

export type ExpiryState = 'valid' | 'expiring' | 'expired';
export type PriorityBand = 'low' | 'normal' | 'high' | 'critical';
export type GapSeverity = 'none' | 'minor' | 'major' | 'critical';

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

/** Weighted assessment score; weights that are absent or invalid count as one. */
export function weightedScore(components: ScoreComponent[]): number {
  let weighted = 0;
  let totalWeight = 0;
  for (const item of components || []) {
    const score = Math.max(0, Math.min(100, Number(item?.score) || 0));
    const weight = Number(item?.weight);
    const usable = Number.isFinite(weight) && weight > 0 ? weight : 1;
    weighted += score * usable;
    totalWeight += usable;
  }
  return totalWeight > 0 ? round2(weighted / totalWeight) : 0;
}

export function isPassing(score: number, passingScore: number): boolean {
  return round2(score) >= round2(passingScore);
}

/** Expiry is evaluated in UTC calendar days so time zones cannot shift it. */
export function expiryState(
  expiresAt: string | Date | null | undefined,
  asOf: string | Date = new Date(),
  warnDays = 30,
): ExpiryState {
  if (!expiresAt) return 'valid';
  const days = daysBetween(asOf, expiresAt);
  if (days < 0) return 'expired';
  if (days <= Math.max(0, Number(warnDays) || 0)) return 'expiring';
  return 'valid';
}

/** Overdue mandatory work escalates; completed/waived work has no priority. */
export function assignmentPriority(
  dueDate: string | Date | null | undefined,
  mandatory: boolean,
  asOf: string | Date = new Date(),
): PriorityBand {
  if (!dueDate) return mandatory ? 'normal' : 'low';
  const days = daysBetween(asOf, dueDate);
  if (days < 0) return mandatory ? 'critical' : 'high';
  if (days <= 7) return mandatory ? 'high' : 'normal';
  return mandatory ? 'normal' : 'low';
}

export interface ComplianceRequirement {
  id: string;
  course_id: string;
  role: string;
  department?: string | null;
  mandatory?: boolean;
}

export interface CompliancePerson {
  ref: string;
  role?: string | null;
  department?: string | null;
}

export interface ComplianceAssignment {
  course_id: string;
  assignee_ref: string;
  status: string;
  expires_at?: string | Date | null;
}

export interface ComplianceRow {
  requirement_id: string;
  course_id: string;
  role: string;
  department: string | null;
  required: number;
  completed: number;
  failed: number;
  expired: number;
  missing: number;
  compliance_pct: number;
}

/**
 * Compliance is based on the live roster and requirement scope. A completion
 * whose certificate has expired is not treated as compliant; an in-progress
 * assignment is still missing.
 */
export function complianceMatrix(
  requirements: ComplianceRequirement[],
  people: CompliancePerson[],
  assignments: ComplianceAssignment[],
  asOf: string | Date = new Date(),
): ComplianceRow[] {
  return (requirements || [])
    .filter((requirement) => requirement.mandatory !== false)
    .map((requirement) => {
      const scoped = (people || []).filter(
        (person) =>
          String(person.role || '').toLowerCase() ===
            String(requirement.role || '').toLowerCase() &&
          (!requirement.department ||
            String(person.department || '').toLowerCase() ===
              String(requirement.department || '').toLowerCase()),
      );
      let completed = 0;
      let failed = 0;
      let expired = 0;
      let missing = 0;
      for (const person of scoped) {
        const match = (assignments || []).find(
          (assignment) =>
            assignment.course_id === requirement.course_id &&
            assignment.assignee_ref === person.ref &&
            assignment.status === 'completed',
        );
        if (!match) {
          missing += 1;
          continue;
        }
        if (match.expires_at && expiryState(match.expires_at, asOf) === 'expired') {
          expired += 1;
        } else {
          completed += 1;
        }
      }
      if ((assignments || []).some(
        (assignment) =>
          assignment.course_id === requirement.course_id &&
          assignment.status === 'failed',
      )) {
        failed += 1;
      }
      const required = scoped.length;
      return {
        requirement_id: requirement.id,
        course_id: requirement.course_id,
        role: requirement.role,
        department: requirement.department || null,
        required,
        completed,
        failed,
        expired,
        missing,
        compliance_pct:
          required > 0 ? round2((completed / required) * 100) : 0,
      };
    });
}

export interface CertificateInput {
  status: string;
  expires_at?: string | Date | null;
  holder_ref: string;
}

export interface RecertificationRow {
  holder_ref: string;
  state: ExpiryState;
  days_until_expiry: number;
  expired: boolean;
}

export function recertificationDue(
  certificates: CertificateInput[],
  asOf: string | Date = new Date(),
  noticeDays = 30,
): RecertificationRow[] {
  return (certificates || [])
    .filter((certificate) => certificate.status !== 'revoked')
    .map((certificate) => ({
      holder_ref: certificate.holder_ref,
      state: expiryState(certificate.expires_at, asOf, noticeDays),
      days_until_expiry: certificate.expires_at
        ? daysBetween(asOf, certificate.expires_at)
        : 36500,
      expired: expiryState(certificate.expires_at, asOf, noticeDays) === 'expired',
    }))
    .filter((row) => row.state !== 'valid')
    .sort((a, b) => a.days_until_expiry - b.days_until_expiry);
}

export interface SkillInput {
  holder_ref: string;
  skill_code: string;
  required_level: number;
  current_level: number;
}

export interface SkillGapRow {
  holder_ref: string;
  skill_code: string;
  gap: number;
  severity: GapSeverity;
}

export function skillGap(skills: SkillInput[]): SkillGapRow[] {
  return (skills || []).map((skill) => {
    const required = Math.max(0, Math.min(5, Number(skill.required_level) || 0));
    const current = Math.max(0, Math.min(5, Number(skill.current_level) || 0));
    const gap = round2(Math.max(0, required - current));
    const severity: GapSeverity =
      gap === 0 ? 'none' : gap >= 3 ? 'critical' : gap === 2 ? 'major' : 'minor';
    return {
      holder_ref: skill.holder_ref,
      skill_code: skill.skill_code,
      gap,
      severity,
    };
  });
}

export function competencyCoverage(skills: SkillInput[]): number {
  const gaps = skillGap(skills);
  if (gaps.length === 0) return 0;
  return round2((gaps.filter((row) => row.gap === 0).length / gaps.length) * 100);
}

export interface TrainingStatsInput {
  status: string;
  score?: number;
}

export function trainingStats(assignments: TrainingStatsInput[]) {
  const rows = assignments || [];
  const completed = rows.filter((row) => row.status === 'completed');
  const failed = rows.filter((row) => row.status === 'failed');
  const scored = rows.filter((row) => Number(row.score) > 0);
  const averageScore =
    scored.length > 0
      ? round2(scored.reduce((sum, row) => sum + Number(row.score || 0), 0) / scored.length)
      : 0;
  return {
    total: rows.length,
    completed: completed.length,
    failed: failed.length,
    in_progress: rows.filter((row) => row.status === 'in_progress').length,
    expired: rows.filter((row) => row.status === 'expired').length,
    completion_pct: rows.length > 0 ? round2((completed.length / rows.length) * 100) : 0,
    pass_pct:
      completed.length > 0 ? round2((completed.length / (completed.length + failed.length)) * 100) : 0,
    average_score: averageScore,
  };
}

/** Server-side certificate number: stable, sortable and unique per sequence. */
export function certificateNumber(prefix: string, sequence: number, date: Date | string): string {
  const stamp = new Date(date).toISOString().slice(0, 10).replace(/-/g, '');
  return `${String(prefix || 'TRN').toUpperCase()}-${stamp}-${String(Math.max(0, Math.trunc(sequence))).padStart(5, '0')}`;
}

export function seatAvailability(capacity: number, enrolled: number, requested: number) {
  const cap = Math.max(0, Math.trunc(Number(capacity) || 0));
  const used = Math.max(0, Math.trunc(Number(enrolled) || 0));
  const left = Math.max(0, cap - used);
  const count = Math.max(0, Math.trunc(Number(requested) || 0));
  return {
    seats_left: left,
    accepted: Math.min(left, count),
    rejected: Math.max(0, count - left),
    feasible: count > 0 && count <= left,
  };
}
