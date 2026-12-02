/**
 * Pure arithmetic for onboarding / offboarding: completion rates, time to
 * productivity, clearance percentages and milestone velocity. No Nest/TypeORM
 * imports so every rule is exhaustively unit-testable.
 */

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export interface CompletionInput {
  totalTasks: number;
  completedTasks: number;
}

export interface CompletionResult {
  total: number;
  completed: number;
  pending: number;
  completionPct: number;
}

/** Task completion percentage for an onboarding plan or instance. */
export function taskCompletion(input: CompletionInput): CompletionResult {
  const total = Math.max(0, Number(input.totalTasks) || 0);
  const completed = Math.max(0, Math.min(total, Number(input.completedTasks) || 0));
  return {
    total,
    completed,
    pending: total - completed,
    completionPct: total > 0 ? round2((completed / total) * 100) : 0,
  };
}

export interface TimeToProductivityInput {
  startDate: string | Date;
  productiveDate?: string | Date;
  asOf?: string | Date;
}

export interface TimeToProductivityResult {
  started: boolean;
  productive: boolean;
  daysSinceStart: number;
  daysToProductivity: number | null;
}

/** Days from onboarding start to marked-productive (or as-of if not yet). */
export function timeToProductivity(input: TimeToProductivityInput): TimeToProductivityResult {
  const start = new Date(input.startDate).getTime();
  const asOf = input.as_of ? new Date(input.as_of).getTime() : Date.now();
  const productive = input.productive_date ? new Date(input.productive_date).getTime() : null;
  if (!Number.isFinite(start)) return { started: false, productive: false, daysSinceStart: 0, daysToProductivity: null };
  const daysSinceStart = Math.max(0, Math.floor((asOf - start) / 86400000));
  const prod = productive != null ? Math.max(0, Math.floor((productive - start) / 86400000)) : null;
  return { started: true, productive: productive != null, daysSinceStart, daysToProductivity: prod };
}

export interface ClearanceInput {
  totalClearanceItems: number;
  clearedItems: number;
  waivedItems: number;
}

export interface ClearanceResult {
  total: number;
  cleared: number;
  waived: number;
  remaining: number;
  clearancePct: number;
}

/** Offboarding clearance percentage (cleared + waived) / total. */
export function clearanceRate(input: ClearanceInput): ClearanceResult {
  const total = Math.max(0, Number(input.totalClearanceItems) || 0);
  const cleared = Math.max(0, Math.min(total, Number(input.clearedItems) || 0));
  const waived = Math.max(0, Math.min(total - cleared, Number(input.waivedItems) || 0));
  const resolved = cleared + waived;
  return {
    total,
    cleared,
    waived,
    remaining: total - resolved,
    clearancePct: total > 0 ? round2((resolved / total) * 100) : 0,
  };
}

export interface OnboardingVelocityInput {
  instancesStarted: number;
  instancesCompleted: number;
  avgDaysToComplete: number;
}

export interface OnboardingVelocityResult {
  started: number;
  completed: number;
  completionRate: number;
  avgDaysToComplete: number;
}

/** Onboarding program velocity: completion rate and average duration. */
export function onboardingVelocity(input: OnboardingVelocityInput): OnboardingVelocityResult {
  const started = Math.max(0, Number(input.instancesStarted) || 0);
  const completed = Math.max(0, Math.min(started, Number(input.instancesCompleted) || 0));
  return {
    started,
    completed,
    completionRate: started > 0 ? round2((completed / started) * 100) : 0,
    avgDaysToComplete: round2(Math.max(0, Number(input.avgDaysToComplete) || 0)),
  };
}

export interface MilestoneInput {
  milestoneDate: string | Date;
  asOf: string | Date;
}

export interface MilestoneResult {
  daysUntil: number | null;
  overdue: boolean;
  achieved: boolean;
}

/** Days until a milestone, flagging overdue milestones. */
export function milestoneCheck(input: MilestoneInput): MilestoneResult {
  const milestone = new Date(input.milestone_date ?? input.milestoneDate).getTime();
  const asOf = new Date(input.asOf).getTime();
  if (!Number.isFinite(milestone) || !Number.isFinite(asOf)) {
    return { daysUntil: null, overdue: false, achieved: false };
  }
  const daysUntil = Math.floor((milestone - asOf) / 86400000);
  return {
    daysUntil: daysUntil < 0 ? null : daysUntil,
    overdue: daysUntil < 0,
    achieved: daysUntil <= 0,
  };
}
