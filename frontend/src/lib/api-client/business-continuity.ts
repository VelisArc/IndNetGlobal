/**
 * Business Continuity Management API client.
 *
 * Mirrors the backend controller at
 * `api/v1/private/business-continuity-management`
 * (backend/src/business-continuity-management/controllers/business-continuity-management.controller.ts)
 * and the response shapes produced by
 * backend/src/business-continuity-management/services/business-continuity-management.service.ts.
 *
 * `APIClient` is constructed with `API_BASE_URL`, which already ends in
 * `/api/v1`, so every path below is relative and includes the `private`
 * segment.
 */

import { API_BASE_URL } from '../api';
import { APIClient } from './client';

const BASE = '/private/business-continuity-management';

/* ------------------------------------------------------------------ *
 * Enumerations (mirror the backend entity enums)
 * ------------------------------------------------------------------ */

export type BcmPlanStatus =
  | 'draft'
  | 'assessment'
  | 'approved'
  | 'active'
  | 'exercise_due'
  | 'under_review'
  | 'retired';

export type BcmCriticality = 'critical' | 'high' | 'medium' | 'low';

export type BcmExerciseType = 'tabletop' | 'simulation' | 'full_scale' | 'technical';

export type BcmExerciseStatus = 'planned' | 'in_progress' | 'completed' | 'cancelled';

export type BcmIncidentSeverity = 'sev1' | 'sev2' | 'sev3' | 'sev4';

export type BcmIncidentStatus =
  | 'declared'
  | 'assessing'
  | 'responding'
  | 'recovering'
  | 'resolved'
  | 'post_incident';

/** Backend enum values, exported for filter dropdowns. */
export const BCM_PLAN_STATUSES: BcmPlanStatus[] = [
  'draft',
  'assessment',
  'approved',
  'active',
  'exercise_due',
  'under_review',
  'retired',
];

export const BCM_CRITICALITIES: BcmCriticality[] = ['critical', 'high', 'medium', 'low'];

export const BCM_EXERCISE_TYPES: BcmExerciseType[] = [
  'tabletop',
  'simulation',
  'full_scale',
  'technical',
];

export const BCM_EXERCISE_STATUSES: BcmExerciseStatus[] = [
  'planned',
  'in_progress',
  'completed',
  'cancelled',
];

export const BCM_INCIDENT_SEVERITIES: BcmIncidentSeverity[] = ['sev1', 'sev2', 'sev3', 'sev4'];

export const BCM_INCIDENT_STATUSES: BcmIncidentStatus[] = [
  'declared',
  'assessing',
  'responding',
  'recovering',
  'resolved',
  'post_incident',
];

/* ------------------------------------------------------------------ *
 * Entities
 * ------------------------------------------------------------------ */

export interface BcmPlan {
  id: string;
  organizationId: string;
  createdById: string;
  planCode: string;
  name: string;
  scope: string | null;
  status: BcmPlanStatus;
  owner: string | null;
  department: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
  lastExercisedAt: string | null;
  nextExerciseDue: string | null;
  healthScore: number;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BcmImpactAnalysis {
  id: string;
  organizationId: string;
  planId: string;
  processName: string;
  description: string | null;
  criticality: BcmCriticality;
  impactScores: Record<string, number>;
  criticalityScore: number;
  biaScore: number;
  rtoHours: number;
  rpoHours: number;
  maxTolerableDowntimeHours: number;
  dependencies: string[];
  recoveryStrategies: string[];
  owner: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BcmExercise {
  id: string;
  organizationId: string;
  planId: string;
  type: BcmExerciseType;
  status: BcmExerciseStatus;
  scheduledAt: string | null;
  completedAt: string | null;
  durationMinutes: number;
  participants: string[];
  objectives: string[];
  results: Record<string, any>;
  findings: any[];
  successRate: number;
  score: number;
  lessonsLearned: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BcmIncident {
  id: string;
  organizationId: string;
  planId: string;
  incidentCode: string;
  title: string;
  severity: BcmIncidentSeverity;
  status: BcmIncidentStatus;
  declaredAt: string | null;
  resolvedAt: string | null;
  impact: Record<string, any>;
  activationReason: string | null;
  recoveryActions: any[];
  rtoAchievedHours: number;
  dataLossHours: number;
  postIncidentReview: Record<string, any>;
  createdAt: string;
  updatedAt: string;
}

/** `GET /plans/:id` returns the plan together with its child collections. */
export interface BcmPlanDetail extends BcmPlan {
  impactAnalyses: BcmImpactAnalysis[];
  exercises: BcmExercise[];
  incidents: BcmIncident[];
}

/* ------------------------------------------------------------------ *
 * List envelopes and dashboard
 * ------------------------------------------------------------------ */

export interface BcmList<T> {
  data: T[];
  total: number;
  page?: number;
  limit?: number;
  totalPages?: number;
}

export interface BcmOverdueResult {
  overduePlans: BcmPlan[];
  pendingExercises: BcmExercise[];
  total: number;
}

export interface BcmSummary {
  totalPlans: number;
  activePlans: number;
  byStatus: Record<string, number>;
  totalProcesses: number;
  byCriticality: Record<string, number>;
  totalExercises: number;
  completedExercises: number;
  averageExerciseScore: number;
  openIncidents: number;
  averageHealthScore: string;
}

/** Aggregated view used by dashboards and KPI cards. */
export interface BCMDashboard {
  totalPlans: number;
  activePlans: number;
  totalProcesses: number;
  byStatus: Record<string, number>;
  byCriticality: Record<string, number>;
  totalExercises: number;
  completedExercises: number;
  averageExerciseScore: number;
  openIncidents: number;
  averageHealthScore: number;
}

/* ------------------------------------------------------------------ *
 * DTOs
 * ------------------------------------------------------------------ */

export interface ListBcmPlansDto {
  search?: string;
  status?: BcmPlanStatus;
  page?: number;
  limit?: number;
}

export interface CreateBcmPlanDto {
  name: string;
  scope?: string;
  owner?: string;
  department?: string;
}

export interface UpdateBcmPlanDto {
  name?: string;
  scope?: string;
  owner?: string;
  department?: string;
  status?: BcmPlanStatus;
}

export interface CreateBcmImpactAnalysisDto {
  processName: string;
  description?: string;
  criticality?: BcmCriticality;
  impactScores?: Record<string, number>;
  rtoHours?: number;
  rpoHours?: number;
  maxTolerableDowntimeHours?: number;
  dependencies?: string[];
  recoveryStrategies?: string[];
  owner?: string;
}

export interface UpdateBcmImpactAnalysisDto {
  processName?: string;
  description?: string;
  criticality?: BcmCriticality;
  impactScores?: Record<string, number>;
  rtoHours?: number;
  rpoHours?: number;
  maxTolerableDowntimeHours?: number;
  dependencies?: string[];
  recoveryStrategies?: string[];
  owner?: string;
}

export interface CreateBcmExerciseDto {
  type: BcmExerciseType;
  scheduledAt?: string;
  durationMinutes?: number;
  participants?: string[];
  objectives?: string[];
}

export interface CompleteBcmExerciseDto {
  results?: Record<string, any>;
  findings?: any[];
  allowedMinutes?: number;
  lessonsLearned?: string;
  status?: BcmExerciseStatus;
}

export interface CreateBcmIncidentDto {
  title: string;
  severity?: BcmIncidentSeverity;
  activationReason?: string;
  impact?: Record<string, any>;
}

export interface UpdateBcmIncidentDto {
  status?: BcmIncidentStatus;
  severity?: BcmIncidentSeverity;
  title?: string;
  impact?: Record<string, any>;
}

export interface ResolveBcmIncidentDto {
  rtoAchievedHours?: number;
  dataLossHours?: number;
  recoveryActions?: any[];
  postIncidentReview?: Record<string, any>;
}

/* ------------------------------------------------------------------ *
 * API client
 * ------------------------------------------------------------------ */

export class BusinessContinuityAPI {
  constructor(private readonly client: APIClient = new APIClient({ baseURL: API_BASE_URL })) {}

  /* ---------------- plans ---------------- */

  /** GET /plans?search&status&page&limit */
  async listPlans(params?: ListBcmPlansDto): Promise<BcmList<BcmPlan>> {
    return this.client.get(`${BASE}/plans`, params);
  }

  /** GET /plans/:id (plan plus impact analyses, exercises and incidents) */
  async getPlan(id: string): Promise<BcmPlanDetail> {
    return this.client.get(`${BASE}/plans/${id}`);
  }

  /** POST /plans */
  async createPlan(dto: CreateBcmPlanDto): Promise<BcmPlan> {
    return this.client.post(`${BASE}/plans`, dto);
  }

  /** PATCH /plans/:id */
  async updatePlan(id: string, dto: UpdateBcmPlanDto): Promise<BcmPlan> {
    return this.client.patch(`${BASE}/plans/${id}`, dto);
  }

  /** DELETE /plans/:id (soft archive) */
  async archivePlan(id: string): Promise<{ archived: boolean }> {
    return this.client.delete(`${BASE}/plans/${id}`);
  }

  /** POST /plans/:id/transition */
  async transitionPlan(id: string, status: BcmPlanStatus): Promise<BcmPlan> {
    return this.client.post(`${BASE}/plans/${id}/transition`, { status });
  }

  /* ---------------- impact analyses ---------------- */

  /** GET /plans/:id/impact-analyses */
  async listImpactAnalyses(planId: string): Promise<BcmList<BcmImpactAnalysis>> {
    return this.client.get(`${BASE}/plans/${planId}/impact-analyses`);
  }

  /** POST /plans/:id/impact-analyses */
  async createImpactAnalysis(
    planId: string,
    dto: CreateBcmImpactAnalysisDto,
  ): Promise<BcmImpactAnalysis> {
    return this.client.post(`${BASE}/plans/${planId}/impact-analyses`, dto);
  }

  /** PATCH /plans/:id/impact-analyses/:biaId */
  async updateImpactAnalysis(
    planId: string,
    biaId: string,
    dto: UpdateBcmImpactAnalysisDto,
  ): Promise<BcmImpactAnalysis> {
    return this.client.patch(`${BASE}/plans/${planId}/impact-analyses/${biaId}`, dto);
  }

  /** GET /critical-processes */
  async listCriticalProcesses(): Promise<BcmList<BcmImpactAnalysis>> {
    return this.client.get(`${BASE}/critical-processes`);
  }

  /* ---------------- exercises ---------------- */

  /** GET /exercises?planId */
  async listExercises(planId?: string): Promise<BcmList<BcmExercise>> {
    return this.client.get(`${BASE}/exercises`, planId ? { planId } : undefined);
  }

  /** POST /plans/:id/exercises */
  async createExercise(planId: string, dto: CreateBcmExerciseDto): Promise<BcmExercise> {
    return this.client.post(`${BASE}/plans/${planId}/exercises`, dto);
  }

  /** POST /plans/:id/exercises/:exerciseId/complete */
  async completeExercise(
    planId: string,
    exerciseId: string,
    dto: CompleteBcmExerciseDto,
  ): Promise<BcmExercise> {
    return this.client.post(`${BASE}/plans/${planId}/exercises/${exerciseId}/complete`, dto);
  }

  /** GET /overdue */
  async listOverdue(): Promise<BcmOverdueResult> {
    return this.client.get(`${BASE}/overdue`);
  }

  /* ---------------- incidents ---------------- */

  /** GET /incidents?planId */
  async listIncidents(planId?: string): Promise<BcmList<BcmIncident>> {
    return this.client.get(`${BASE}/incidents`, planId ? { planId } : undefined);
  }

  /** POST /plans/:id/incidents */
  async declareIncident(planId: string, dto: CreateBcmIncidentDto): Promise<BcmIncident> {
    return this.client.post(`${BASE}/plans/${planId}/incidents`, dto);
  }

  /** PATCH /incidents/:incidentId */
  async updateIncident(incidentId: string, dto: UpdateBcmIncidentDto): Promise<BcmIncident> {
    return this.client.patch(`${BASE}/incidents/${incidentId}`, dto);
  }

  /** POST /incidents/:incidentId/resolve */
  async resolveIncident(
    incidentId: string,
    dto: ResolveBcmIncidentDto,
  ): Promise<BcmIncident> {
    return this.client.post(`${BASE}/incidents/${incidentId}/resolve`, dto);
  }

  /* ---------------- summary ---------------- */

  /** GET /summary */
  async getSummary(): Promise<BcmSummary> {
    return this.client.get(`${BASE}/summary`);
  }

  /** Aggregate the raw backend summary into the dashboard shape. */
  async getDashboard(): Promise<BCMDashboard> {
    const summary = await this.getSummary();
    return {
      totalPlans: summary.totalPlans,
      activePlans: summary.activePlans,
      totalProcesses: summary.totalProcesses,
      byStatus: summary.byStatus,
      byCriticality: summary.byCriticality,
      totalExercises: summary.totalExercises,
      completedExercises: summary.completedExercises,
      averageExerciseScore: summary.averageExerciseScore,
      openIncidents: summary.openIncidents,
      averageHealthScore: Number(summary.averageHealthScore ?? 0),
    };
  }
}

let instance: BusinessContinuityAPI | null = null;

export function getBusinessContinuityAPI(baseURL: string = API_BASE_URL): BusinessContinuityAPI {
  if (!instance || baseURL !== API_BASE_URL) {
    instance = new BusinessContinuityAPI(new APIClient({ baseURL }));
  }
  return instance;
}

export const businessContinuityAPI = getBusinessContinuityAPI();
