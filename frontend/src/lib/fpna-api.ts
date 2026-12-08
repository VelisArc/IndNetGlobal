import { api } from './api';

/* ============================================================
   FP&A (Financial Planning & Analysis) API
   ============================================================ */

export type FpnaPlanStatus =
  | 'draft' | 'submitted' | 'under_review' | 'approved' | 'active' | 'locked';

export type FpnaCategory =
  | 'revenue' | 'cogs' | 'opex' | 'capex' | 'payroll' | 'marketing' | 'other';

export type VarianceStatus = 'favorable' | 'unfavorable' | 'on_track';

export interface FpnaPlan {
  id: string;
  planCode: string;
  name: string;
  fiscalYear: string;
  planType: string;
  status: FpnaPlanStatus;
  owner?: string;
  budgetTotal: number;
  actualTotal: number;
  varianceTotal: number;
  currency: string;
  periodStart?: string;
  periodEnd?: string;
  approvedAt?: string;
  archived: boolean;
  createdAt: string;
}

export interface FpnaPlanListResponse {
  data: FpnaPlan[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface FpnaBudgetLine {
  id: string;
  planId: string;
  category: FpnaCategory;
  costCenter: string;
  accountCode?: string;
  period: string;
  budgetAmount: number;
  actualAmount: number;
  varianceAmount: number;
  variancePercent: number;
  varianceStatus: VarianceStatus;
  forecastAmount: number;
  owner?: string;
  notes?: string;
}

export interface FpnaScenario {
  id: string;
  planId: string;
  name: string;
  scenarioType: string;
  assumptions?: Record<string, number>;
  projectedRevenue: number;
  projectedCost: number;
  projectedMargin: number;
  probabilityWeight: number;
  isPrimary: boolean;
}

export interface FpnaVarianceAlert {
  id: string;
  planId: string;
  budgetLineId?: string;
  thresholdPercent: number;
  severity: string;
  title: string;
  message: string;
  status: string;
  resolvedAt?: string;
  createdAt: string;
}

export interface FpnaSummary {
  totalPlans: number;
  byStatus: Record<string, number>;
  totalBudget: number;
  totalActual: number;
  totalVariance: number;
  budgetLines: number;
  favorableLines: number;
  unfavorableLines: number;
  openAlerts: number;
  criticalAlerts: number;
  scenarios: number;
}

export const fpnaApi = {
  listPlans(params?: {
    search?: string;
    status?: string;
    planType?: string;
    fiscalYear?: string;
    page?: number;
    limit?: number;
  }) {
    return api.get<FpnaPlanListResponse>('/private/fpna/plans', { params });
  },
  createPlan(body: {
    name: string;
    fiscalYear: string;
    planType?: string;
    owner?: string;
    currency?: string;
    periodStart?: string;
    periodEnd?: string;
  }) {
    return api.post<FpnaPlan>('/private/fpna/plans', body);
  },
  getPlan(id: string) {
    return api.get<FpnaPlan & {
      budgetLines: FpnaBudgetLine[];
      scenarios: FpnaScenario[];
      varianceAlerts: FpnaVarianceAlert[];
    }>(`/private/fpna/plans/${id}`);
  },
  updatePlan(id: string, body: { name?: string; owner?: string; planType?: string }) {
    return api.patch<FpnaPlan>(`/private/fpna/plans/${id}`, body);
  },
  archivePlan(id: string) {
    return api.delete(`/private/fpna/plans/${id}`);
  },
  transitionPlan(id: string, status: FpnaPlanStatus) {
    return api.post<FpnaPlan>(`/private/fpna/plans/${id}/status`, { status });
  },
  createBudgetLines(id: string, lines: Array<{
    category: FpnaCategory;
    costCenter: string;
    accountCode?: string;
    period: string;
    budgetAmount: number;
    actualAmount?: number;
    owner?: string;
    notes?: string;
  }>) {
    return api.post<FpnaBudgetLine[]>(`/private/fpna/plans/${id}/budget-lines`, lines);
  },
  listBudgetLines(id: string, params?: { costCenter?: string; category?: string }) {
    return api.get<{ data: FpnaBudgetLine[]; total: number }>(
      `/private/fpna/plans/${id}/budget-lines`,
      { params },
    );
  },
  updateBudgetLine(id: string, lineId: string, body: Record<string, any>) {
    return api.patch<FpnaBudgetLine>(`/private/fpna/plans/${id}/budget-lines/${lineId}`, body);
  },
  submitActuals(id: string, lines: Array<{
    costCenter: string;
    period: string;
    actualAmount: number;
    accountCode?: string;
  }>) {
    return api.post<FpnaBudgetLine[]>(`/private/fpna/plans/${id}/actuals`, { lines });
  },
  recalculate(id: string) {
    return api.post<{ recalculated: number }>(`/private/fpna/plans/${id}/recalculate`, {});
  },
  rollingForecast(id: string, periods = 3) {
    return api.post<{ planId: string; periods: number; points: any[] }>(
      `/private/fpna/plans/${id}/rolling-forecast`,
      { periods },
    );
  },
  createScenario(id: string, body: {
    name: string;
    scenarioType?: string;
    assumptions?: Record<string, number>;
    probabilityWeight?: number;
    isPrimary?: boolean;
  }) {
    return api.post<FpnaScenario>(`/private/fpna/plans/${id}/scenarios`, body);
  },
  listScenarios(id: string) {
    return api.get<{ data: FpnaScenario[]; total: number }>(`/private/fpna/plans/${id}/scenarios`);
  },
  updateScenario(id: string, scenarioId: string, body: Record<string, any>) {
    return api.patch<FpnaScenario>(`/private/fpna/plans/${id}/scenarios/${scenarioId}`, body);
  },
  compareScenarios(id: string) {
    return api.get<{
      scenarios: FpnaScenario[];
      best: FpnaScenario | null;
      spread: number;
      probabilityWeightedMargin: number;
    }>(`/private/fpna/plans/${id}/scenario-comparison`);
  },
  costCenters(id: string) {
    return api.get<{ data: any[]; total: number }>(`/private/fpna/plans/${id}/cost-centers`);
  },
  listAlerts(planId?: string) {
    return api.get<{ data: FpnaVarianceAlert[]; total: number }>('/private/fpna/alerts', {
      params: { planId },
    });
  },
  updateAlert(alertId: string, status: string) {
    return api.patch<FpnaVarianceAlert>(`/private/fpna/alerts/${alertId}`, { status });
  },
  planComparison(planIds: string[]) {
    return api.get<{ data: any[]; total: number }>('/private/fpna/plan-comparison', {
      params: { planIds: planIds.join(',') },
    });
  },
  getSummary() {
    return api.get<FpnaSummary>('/private/fpna/summary');
  },
};
