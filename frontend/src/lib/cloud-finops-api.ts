import { api } from './api';

/* ============================================================
   Cloud FinOps API
   ============================================================ */

export type CloudProvider = 'aws' | 'azure' | 'gcp' | 'oracle' | 'other';
export type CloudEnvironment = 'prod' | 'staging' | 'dev' | 'sandbox';
export type CloudBudgetScope = 'account' | 'team' | 'cost_center' | 'service' | 'provider';
export type CloudBudgetPeriod = 'monthly' | 'quarterly' | 'annual';
export type CloudBudgetStatus = 'on_track' | 'warning' | 'breached';
export type OptimizationType =
  | 'rightsizing' | 'idle_resource' | 'reserved_instance' | 'spot'
  | 'storage_tiering' | 'orphaned_volume' | 'autoscaling' | 'committed_use';
export type OptimizationStatus =
  | 'open' | 'in_progress' | 'implemented' | 'dismissed' | 'expired';

export interface CloudCostRecord {
  id: string;
  provider: CloudProvider;
  accountId?: string;
  service: string;
  region?: string;
  costCenter?: string;
  team?: string;
  environment: CloudEnvironment;
  usageAmount: number;
  usageUnit?: string;
  costAmount: number;
  currency: string;
  billingDate?: string;
  tags?: Record<string, string>;
  anomalyFlag: boolean;
  anomalyScore: number;
  archived: boolean;
}

export interface CloudCostListResponse {
  data: CloudCostRecord[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface CloudBudget {
  id: string;
  name: string;
  scope: CloudBudgetScope;
  scopeValue?: string;
  period: CloudBudgetPeriod;
  amount: number;
  spent: number;
  thresholdPercent: number;
  status: CloudBudgetStatus;
  alertEmails?: string[];
  startDate?: string;
  endDate?: string;
  active: boolean;
}

export interface CloudRecommendation {
  id: string;
  type: OptimizationType;
  resourceId: string;
  service: string;
  region?: string;
  team?: string;
  currentMonthlyCost: number;
  estimatedMonthlySavings: number;
  confidence: string;
  effort: string;
  status: OptimizationStatus;
  rationale: string;
  owner?: string;
  implementedAt?: string;
}

export interface CloudCommitment {
  id: string;
  type: string;
  provider: CloudProvider;
  service: string;
  region?: string;
  term: string;
  upfrontCost: number;
  monthlyCost: number;
  coveragePercent: number;
  utilizationPercent: number;
  status: string;
  startDate?: string;
  endDate?: string;
}

export interface CloudFinopsSummary {
  totalRecords: number;
  totalSpend: number;
  currentPeriodSpend: number;
  previousPeriodSpend: number;
  trendPercent: number;
  activeBudgets: number;
  breachedBudgets: number;
  warningBudgets: number;
  openRecommendations: number;
  potentialMonthlySavings: number;
  implementedMonthlySavings: number;
  anomalies: number;
  totalCommitments: number;
  expiringCommitments: number;
  averageCommitmentUtilization: number;
}

export interface CostRecordInput {
  provider?: CloudProvider;
  accountId?: string;
  service: string;
  region?: string;
  costCenter?: string;
  team?: string;
  environment?: CloudEnvironment;
  usageAmount?: number;
  usageUnit?: string;
  costAmount: number;
  currency?: string;
  billingDate?: string;
  tags?: Record<string, string>;
}

export const cloudFinopsApi = {
  listCosts(params?: {
    search?: string;
    provider?: string;
    service?: string;
    team?: string;
    costCenter?: string;
    environment?: string;
    fromDate?: string;
    toDate?: string;
    anomaliesOnly?: boolean;
    page?: number;
    limit?: number;
  }) {
    return api.get<CloudCostListResponse>('/private/cloud-finops/costs', { params });
  },
  createCost(body: CostRecordInput) {
    return api.post<CloudCostRecord>('/private/cloud-finops/costs', body);
  },
  ingestCosts(records: CostRecordInput[]) {
    return api.post<{ ingested: number; records: CloudCostRecord[] }>(
      '/private/cloud-finops/costs/ingest',
      { records },
    );
  },
  archiveCost(id: string) {
    return api.delete(`/private/cloud-finops/costs/${id}`);
  },
  detectAnomalies() {
    return api.post<{ scanned: number; anomalies: number; data: any[] }>(
      '/private/cloud-finops/costs/detect-anomalies',
      {},
    );
  },
  listAnomalies() {
    return api.get<{ data: CloudCostRecord[]; total: number }>('/private/cloud-finops/anomalies');
  },
  createBudget(body: {
    name: string;
    scope?: CloudBudgetScope;
    scopeValue?: string;
    period?: CloudBudgetPeriod;
    amount: number;
    thresholdPercent?: number;
    alertEmails?: string[];
  }) {
    return api.post<CloudBudget>('/private/cloud-finops/budgets', body);
  },
  listBudgets() {
    return api.get<{ data: CloudBudget[]; total: number }>('/private/cloud-finops/budgets');
  },
  updateBudget(id: string, body: { name?: string; amount?: number; thresholdPercent?: number; active?: boolean }) {
    return api.patch<CloudBudget>(`/private/cloud-finops/budgets/${id}`, body);
  },
  budgetAlerts() {
    return api.get<{ data: any[]; total: number }>('/private/cloud-finops/budget-alerts');
  },
  createRecommendation(body: {
    type: OptimizationType;
    resourceId: string;
    service: string;
    region?: string;
    team?: string;
    currentMonthlyCost: number;
    confidence?: string;
    effort?: string;
    rationale?: string;
    owner?: string;
  }) {
    return api.post<CloudRecommendation>('/private/cloud-finops/recommendations', body);
  },
  listRecommendations(status?: string, type?: string) {
    return api.get<{ data: CloudRecommendation[]; total: number }>(
      '/private/cloud-finops/recommendations',
      { params: { status, type } },
    );
  },
  updateRecommendation(id: string, body: Record<string, any>) {
    return api.patch<CloudRecommendation>(`/private/cloud-finops/recommendations/${id}`, body);
  },
  implementRecommendation(id: string) {
    return api.post<CloudRecommendation>(`/private/cloud-finops/recommendations/${id}/implement`, {});
  },
  dismissRecommendation(id: string) {
    return api.post<CloudRecommendation>(`/private/cloud-finops/recommendations/${id}/dismiss`, {});
  },
  createCommitment(body: {
    type: string;
    provider?: CloudProvider;
    service: string;
    region?: string;
    term?: string;
    upfrontCost?: number;
    monthlyCost?: number;
    coveragePercent?: number;
  }) {
    return api.post<CloudCommitment>('/private/cloud-finops/commitments', body);
  },
  listCommitments() {
    return api.get<{ data: CloudCommitment[]; total: number }>('/private/cloud-finops/commitments');
  },
  updateCommitment(id: string, body: Record<string, any>) {
    return api.patch<CloudCommitment>(`/private/cloud-finops/commitments/${id}`, body);
  },
  allocation(dimension: 'team' | 'costCenter' | 'service' | 'environment' = 'team') {
    return api.get<{
      dimension: string;
      data: Array<{ key: string; spend: number; usage: number; records: number; share: number }>;
      total: number;
      totalSpend: number;
    }>('/private/cloud-finops/allocation', { params: { dimension } });
  },
  forecast(params?: { days?: number; service?: string }) {
    return api.get<{
      points: Array<{ date: string; forecast: number }>;
      trendPerDay: number;
      projectedTotal: number;
      historicalDays: number;
      confidence: string;
    }>('/private/cloud-finops/forecast', { params });
  },
  getSummary() {
    return api.get<CloudFinopsSummary>('/private/cloud-finops/summary');
  },
};
