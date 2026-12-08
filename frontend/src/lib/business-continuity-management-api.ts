import { api } from './api';

/* ============================================================
   Business Continuity Management API
   ============================================================ */

export type BcmPlanStatus =
  | 'draft' | 'assessment' | 'approved' | 'active'
  | 'exercise_due' | 'under_review' | 'retired';

export type BcmCriticality = 'critical' | 'high' | 'medium' | 'low';

export interface BcmPlan {
  id: string;
  planCode: string;
  name: string;
  scope?: string;
  status: BcmPlanStatus;
  owner?: string;
  department?: string;
  approvedBy?: string;
  approvedAt?: string;
  lastExercisedAt?: string;
  nextExerciseDue?: string;
  healthScore: number;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BcmPlanListResponse {
  data: BcmPlan[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface BcmImpactAnalysis {
  id: string;
  planId: string;
  processName: string;
  description?: string;
  criticality: BcmCriticality;
  impactScores?: Record<string, number>;
  criticalityScore: number;
  biaScore: number;
  rtoHours: number;
  rpoHours: number;
  maxTolerableDowntimeHours: number;
  dependencies?: string[];
  recoveryStrategies?: string[];
  owner?: string;
}

export interface BcmExercise {
  id: string;
  planId: string;
  type: string;
  status: string;
  scheduledAt?: string;
  completedAt?: string;
  durationMinutes: number;
  participants?: string[];
  objectives?: string[];
  results?: Record<string, any>;
  findings?: any[];
  successRate: number;
  score: number;
  lessonsLearned?: string;
}

export interface BcmIncident {
  id: string;
  planId: string;
  incidentCode: string;
  title: string;
  severity: string;
  status: string;
  declaredAt?: string;
  resolvedAt?: string;
  impact?: Record<string, any>;
  activationReason?: string;
  recoveryActions?: any[];
  rtoAchievedHours: number;
  dataLossHours: number;
  postIncidentReview?: Record<string, any>;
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

export const BIA_IMPACT_DIMENSIONS = ['financial', 'operational', 'regulatory', 'reputational', 'safety'];

export const businessContinuityApi = {
  listPlans(params?: { search?: string; status?: string; page?: number; limit?: number }) {
    return api.get<BcmPlanListResponse>('/private/business-continuity-management/plans', { params });
  },
  createPlan(body: { name: string; scope?: string; owner?: string; department?: string }) {
    return api.post<BcmPlan>('/private/business-continuity-management/plans', body);
  },
  getPlan(id: string) {
    return api.get<BcmPlan & { impactAnalyses: BcmImpactAnalysis[]; exercises: BcmExercise[]; incidents: BcmIncident[] }>(
      `/private/business-continuity-management/plans/${id}`,
    );
  },
  updatePlan(id: string, body: { name?: string; scope?: string; owner?: string; department?: string }) {
    return api.patch<BcmPlan>(`/private/business-continuity-management/plans/${id}`, body);
  },
  archivePlan(id: string) {
    return api.delete(`/private/business-continuity-management/plans/${id}`);
  },
  transitionPlan(id: string, status: BcmPlanStatus) {
    return api.post<BcmPlan>(`/private/business-continuity-management/plans/${id}/transition`, { status });
  },
  createBia(id: string, body: {
    processName: string;
    description?: string;
    impactScores?: Record<string, number>;
    rtoHours?: number;
    rpoHours?: number;
    dependencies?: string[];
    recoveryStrategies?: string[];
    owner?: string;
  }) {
    return api.post<BcmImpactAnalysis>(`/private/business-continuity-management/plans/${id}/impact-analyses`, body);
  },
  listBias(id: string) {
    return api.get<{ data: BcmImpactAnalysis[]; total: number }>(
      `/private/business-continuity-management/plans/${id}/impact-analyses`,
    );
  },
  updateBia(id: string, biaId: string, body: Record<string, any>) {
    return api.patch<BcmImpactAnalysis>(
      `/private/business-continuity-management/plans/${id}/impact-analyses/${biaId}`,
      body,
    );
  },
  criticalProcesses() {
    return api.get<{ data: BcmImpactAnalysis[]; total: number }>(
      '/private/business-continuity-management/critical-processes',
    );
  },
  createExercise(id: string, body: {
    type: string;
    scheduledAt?: string;
    durationMinutes?: number;
    participants?: string[];
    objectives?: string[];
  }) {
    return api.post<BcmExercise>(`/private/business-continuity-management/plans/${id}/exercises`, body);
  },
  listExercises(planId?: string) {
    return api.get<{ data: BcmExercise[]; total: number }>(
      '/private/business-continuity-management/exercises',
      { params: { planId } },
    );
  },
  completeExercise(id: string, exerciseId: string, body: {
    results?: Record<string, any>;
    findings?: any[];
    allowedMinutes?: number;
    lessonsLearned?: string;
  }) {
    return api.post<BcmExercise>(
      `/private/business-continuity-management/plans/${id}/exercises/${exerciseId}/complete`,
      body,
    );
  },
  overdue() {
    return api.get<{
      overduePlans: BcmPlan[];
      pendingExercises: BcmExercise[];
      total: number;
    }>('/private/business-continuity-management/overdue');
  },
  declareIncident(id: string, body: {
    title: string;
    severity?: string;
    activationReason?: string;
    impact?: Record<string, any>;
  }) {
    return api.post<BcmIncident>(`/private/business-continuity-management/plans/${id}/incidents`, body);
  },
  listIncidents(planId?: string) {
    return api.get<{ data: BcmIncident[]; total: number }>(
      '/private/business-continuity-management/incidents',
      { params: { planId } },
    );
  },
  updateIncident(incidentId: string, body: { status?: string; severity?: string }) {
    return api.patch<BcmIncident>(`/private/business-continuity-management/incidents/${incidentId}`, body);
  },
  resolveIncident(incidentId: string, body: {
    rtoAchievedHours?: number;
    dataLossHours?: number;
    recoveryActions?: any[];
  }) {
    return api.post<BcmIncident>(
      `/private/business-continuity-management/incidents/${incidentId}/resolve`,
      body,
    );
  },
  getSummary() {
    return api.get<BcmSummary>('/private/business-continuity-management/summary');
  },
};
