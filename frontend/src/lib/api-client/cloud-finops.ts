/**
 * Cloud FinOps API client.
 *
 * Mirrors the backend controller at `api/v1/private/cloud-finops`
 * (backend/src/cloud-finops/controllers/cloud-finops.controller.ts) and the
 * response shapes returned by
 * backend/src/cloud-finops/services/cloud-finops.service.ts.
 *
 * Paths are relative to the shared axios instance from `@/lib/api`, whose
 * baseURL already ends in `/api/v1`, so no `/api/v1` prefix is used here.
 */

import { AxiosInstance } from 'axios';
import { apiClient } from '@/lib/api';

const BASE_PATH = '/private/cloud-finops';

/** HTTP surface the Cloud FinOps client needs (satisfied by the shared axios instance). */
export type CloudFinopsHttpClient = AxiosInstance;

/* ------------------------------------------------------------------ *
 * Enums (backend enum values, mirrored as string unions)
 * ------------------------------------------------------------------ */

export type CloudProvider = 'aws' | 'azure' | 'gcp' | 'oracle' | 'other';

export type CloudEnvironment = 'prod' | 'staging' | 'dev' | 'sandbox';

export type CloudBudgetScope = 'account' | 'team' | 'cost_center' | 'service' | 'provider';

export type CloudBudgetPeriod = 'monthly' | 'quarterly' | 'annual';

export type CloudBudgetStatus = 'on_track' | 'warning' | 'breached';

export type OptimizationType =
  | 'rightsizing'
  | 'idle_resource'
  | 'reserved_instance'
  | 'spot'
  | 'storage_tiering'
  | 'orphaned_volume'
  | 'autoscaling'
  | 'committed_use';

export type OptimizationConfidence = 'high' | 'medium' | 'low';

export type OptimizationEffort = 'low' | 'medium' | 'high';

export type OptimizationStatus = 'open' | 'in_progress' | 'implemented' | 'dismissed' | 'expired';

export type CommitmentType = 'reserved_instance' | 'savings_plan' | 'committed_use';

export type CommitmentTerm = '1_year' | '3_year';

export type CommitmentStatus = 'active' | 'expiring' | 'expired';

export type AllocationDimension = 'team' | 'costCenter' | 'service' | 'environment';

export const ALLOCATION_DIMENSIONS: AllocationDimension[] = ['team', 'costCenter', 'service', 'environment'];

/* ------------------------------------------------------------------ *
 * Entities
 * ------------------------------------------------------------------ */

export interface CloudCostRecord {
  id: string;
  organizationId: string;
  provider: CloudProvider;
  accountId: string | null;
  service: string;
  region: string | null;
  costCenter: string | null;
  team: string | null;
  environment: CloudEnvironment;
  usageAmount: number;
  usageUnit: string | null;
  costAmount: number;
  currency: string;
  billingDate: string | null;
  tags: Record<string, string>;
  anomalyFlag: boolean;
  anomalyScore: number;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CloudBudget {
  id: string;
  organizationId: string;
  name: string;
  scope: CloudBudgetScope;
  scopeValue: string | null;
  period: CloudBudgetPeriod;
  amount: number;
  spent: number;
  thresholdPercent: number;
  status: CloudBudgetStatus;
  alertEmails: string[];
  startDate: string | null;
  endDate: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Entity `cloud_optimization_recommendations`. */
export interface OptimizationRecommendation {
  id: string;
  organizationId: string;
  type: OptimizationType;
  resourceId: string;
  service: string;
  region: string | null;
  team: string | null;
  currentMonthlyCost: number;
  estimatedMonthlySavings: number;
  confidence: OptimizationConfidence;
  effort: OptimizationEffort;
  status: OptimizationStatus;
  rationale: string;
  action: Record<string, unknown>;
  owner: string | null;
  implementedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Entity `cloud_commitments`. */
export interface CloudCommitment {
  id: string;
  organizationId: string;
  type: CommitmentType;
  provider: CloudProvider;
  service: string;
  region: string | null;
  term: CommitmentTerm;
  upfrontCost: number;
  monthlyCost: number;
  coveragePercent: number;
  utilizationPercent: number;
  status: CommitmentStatus;
  startDate: string | null;
  endDate: string | null;
  createdAt: string;
  updatedAt: string;
}

/* ------------------------------------------------------------------ *
 * Response payloads
 * ------------------------------------------------------------------ */

/** GET /summary */
export interface CostSummary {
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

/** GET /costs — paginated list of cost records. */
export interface CloudCostList {
  data: CloudCostRecord[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

/** POST /costs/ingest */
export interface IngestCostsResult {
  ingested: number;
  records: CloudCostRecord[];
}

/** POST /costs/detect-anomalies */
export interface DetectAnomaliesResult {
  scanned: number;
  anomalies: number;
  data: Array<{
    id: string;
    service: string;
    provider: CloudProvider;
    team: string | null;
    billingDate: string | null;
    costAmount: number;
    anomalyScore: number;
  }>;
}

/** GET /anomalies — cost records flagged as anomalies. */
export interface CostAnomalyList {
  data: CloudCostRecord[];
  total: number;
}

/** GET /budgets */
export interface CloudBudgetList {
  data: CloudBudget[];
  total: number;
}

/** GET /budget-alerts */
export interface BudgetAlert {
  id: string;
  name: string;
  scope: CloudBudgetScope;
  scopeValue: string | null;
  amount: number;
  spent: number;
  utilization: number;
  status: CloudBudgetStatus;
  alertEmails: string[];
}

export interface BudgetAlertList {
  data: BudgetAlert[];
  total: number;
}

/** GET /recommendations */
export interface RecommendationList {
  data: OptimizationRecommendation[];
  total: number;
}

/** GET /commitments */
export interface CommitmentList {
  data: CloudCommitment[];
  total: number;
}

/** GET /allocation?dimension= */
export interface AllocationEntry {
  key: string;
  spend: number;
  usage: number;
  records: number;
  share: number;
}

export interface CostAllocation {
  dimension: AllocationDimension;
  data: AllocationEntry[];
  total: number;
  totalSpend: number;
}

/** GET /forecast?days&service */
export interface ForecastPoint {
  date: string;
  forecast: number;
}

export interface CloudForecast {
  points: ForecastPoint[];
  trendPerDay: number;
  projectedTotal: number;
  historicalDays: number;
  confidence: 'low' | 'medium' | 'high';
}

/* ------------------------------------------------------------------ *
 * DTOs
 * ------------------------------------------------------------------ */

export interface CreateCostRecordDto {
  service: string;
  costAmount: number;
  provider?: CloudProvider;
  accountId?: string;
  region?: string;
  costCenter?: string;
  team?: string;
  environment?: CloudEnvironment;
  usageAmount?: number;
  usageUnit?: string;
  currency?: string;
  billingDate?: string;
  tags?: Record<string, string>;
}

/** POST /costs/ingest */
export interface BulkCreateCostRecordsDto {
  records: CreateCostRecordDto[];
}

/** GET /costs query filters (ListCostRecordsDto). */
export interface CostFilters {
  provider?: CloudProvider;
  service?: string;
  team?: string;
  costCenter?: string;
  environment?: CloudEnvironment;
  fromDate?: string;
  toDate?: string;
  anomaliesOnly?: boolean;
  page?: number;
  limit?: number;
}

export interface CreateBudgetDto {
  name: string;
  amount: number;
  scope?: CloudBudgetScope;
  scopeValue?: string;
  period?: CloudBudgetPeriod;
  thresholdPercent?: number;
  alertEmails?: string[];
  startDate?: string;
  endDate?: string;
}

export interface UpdateBudgetDto {
  name?: string;
  amount?: number;
  thresholdPercent?: number;
  alertEmails?: string[];
  active?: boolean;
}

export interface CreateRecommendationDto {
  type: OptimizationType;
  resourceId: string;
  service: string;
  currentMonthlyCost: number;
  region?: string;
  team?: string;
  confidence?: OptimizationConfidence;
  effort?: OptimizationEffort;
  rationale?: string;
  action?: Record<string, unknown>;
  owner?: string;
}

export interface UpdateRecommendationDto {
  confidence?: OptimizationConfidence;
  effort?: OptimizationEffort;
  owner?: string;
  rationale?: string;
}

export interface CreateCommitmentDto {
  type: CommitmentType;
  service: string;
  provider?: CloudProvider;
  region?: string;
  term?: CommitmentTerm;
  upfrontCost?: number;
  monthlyCost?: number;
  coveragePercent?: number;
  startDate?: string;
  endDate?: string;
}

export interface UpdateCommitmentDto {
  coveragePercent?: number;
  utilizationPercent?: number;
  endDate?: string;
}

export interface ListRecommendationsDto {
  status?: OptimizationStatus;
  type?: OptimizationType;
}

export interface ForecastQueryDto {
  days?: number;
  service?: string;
}

/* ------------------------------------------------------------------ *
 * API client
 * ------------------------------------------------------------------ */

export class CloudFinopsAPI {
  constructor(private readonly client: CloudFinopsHttpClient = apiClient) {}

  private query(params?: object): { params: Record<string, string | number | boolean> } {
    const cleaned: Record<string, string | number | boolean> = {};
    for (const [key, value] of Object.entries(params ?? {})) {
      if (value !== undefined && value !== null && value !== '') {
        cleaned[key] = value as string | number | boolean;
      }
    }
    return { params: cleaned };
  }

  /* ---------------- cost records ---------------- */

  /** POST /costs */
  async createCost(dto: CreateCostRecordDto): Promise<CloudCostRecord> {
    const res = await this.client.post<CloudCostRecord>(`${BASE_PATH}/costs`, dto);
    return res.data;
  }

  /** POST /costs/ingest */
  async ingestCosts(dto: BulkCreateCostRecordsDto): Promise<IngestCostsResult> {
    const res = await this.client.post<IngestCostsResult>(`${BASE_PATH}/costs/ingest`, dto);
    return res.data;
  }

  /** GET /costs */
  async listCosts(filters?: CostFilters): Promise<CloudCostList> {
    const res = await this.client.get<CloudCostList>(`${BASE_PATH}/costs`, this.query(filters));
    return res.data;
  }

  /** DELETE /costs/:id — soft archive of the record. */
  async archiveCost(costId: string): Promise<CloudCostRecord> {
    const res = await this.client.delete<CloudCostRecord>(`${BASE_PATH}/costs/${costId}`);
    return res.data;
  }

  /** POST /costs/detect-anomalies */
  async detectAnomalies(): Promise<DetectAnomaliesResult> {
    const res = await this.client.post<DetectAnomaliesResult>(`${BASE_PATH}/costs/detect-anomalies`);
    return res.data;
  }

  /** GET /anomalies */
  async listAnomalies(): Promise<CostAnomalyList> {
    const res = await this.client.get<CostAnomalyList>(`${BASE_PATH}/anomalies`);
    return res.data;
  }

  /* ---------------- budgets ---------------- */

  /** POST /budgets */
  async createBudget(dto: CreateBudgetDto): Promise<CloudBudget> {
    const res = await this.client.post<CloudBudget>(`${BASE_PATH}/budgets`, dto);
    return res.data;
  }

  /** GET /budgets */
  async listBudgets(): Promise<CloudBudgetList> {
    const res = await this.client.get<CloudBudgetList>(`${BASE_PATH}/budgets`);
    return res.data;
  }

  /** PATCH /budgets/:id */
  async updateBudget(budgetId: string, dto: UpdateBudgetDto): Promise<CloudBudget> {
    const res = await this.client.patch<CloudBudget>(`${BASE_PATH}/budgets/${budgetId}`, dto);
    return res.data;
  }

  /** GET /budget-alerts */
  async listBudgetAlerts(): Promise<BudgetAlertList> {
    const res = await this.client.get<BudgetAlertList>(`${BASE_PATH}/budget-alerts`);
    return res.data;
  }

  /* ---------------- recommendations ---------------- */

  /** POST /recommendations */
  async createRecommendation(dto: CreateRecommendationDto): Promise<OptimizationRecommendation> {
    const res = await this.client.post<OptimizationRecommendation>(`${BASE_PATH}/recommendations`, dto);
    return res.data;
  }

  /** GET /recommendations?status&type */
  async listRecommendations(params?: ListRecommendationsDto): Promise<RecommendationList> {
    const res = await this.client.get<RecommendationList>(`${BASE_PATH}/recommendations`, this.query(params));
    return res.data;
  }

  /** PATCH /recommendations/:id */
  async updateRecommendation(recommendationId: string, dto: UpdateRecommendationDto): Promise<OptimizationRecommendation> {
    const res = await this.client.patch<OptimizationRecommendation>(
      `${BASE_PATH}/recommendations/${recommendationId}`,
      dto,
    );
    return res.data;
  }

  /** POST /recommendations/:id/implement */
  async implementRecommendation(recommendationId: string): Promise<OptimizationRecommendation> {
    const res = await this.client.post<OptimizationRecommendation>(
      `${BASE_PATH}/recommendations/${recommendationId}/implement`,
    );
    return res.data;
  }

  /** POST /recommendations/:id/dismiss */
  async dismissRecommendation(recommendationId: string): Promise<OptimizationRecommendation> {
    const res = await this.client.post<OptimizationRecommendation>(
      `${BASE_PATH}/recommendations/${recommendationId}/dismiss`,
    );
    return res.data;
  }

  /* ---------------- commitments ---------------- */

  /** POST /commitments */
  async createCommitment(dto: CreateCommitmentDto): Promise<CloudCommitment> {
    const res = await this.client.post<CloudCommitment>(`${BASE_PATH}/commitments`, dto);
    return res.data;
  }

  /** GET /commitments */
  async listCommitments(): Promise<CommitmentList> {
    const res = await this.client.get<CommitmentList>(`${BASE_PATH}/commitments`);
    return res.data;
  }

  /** PATCH /commitments/:id */
  async updateCommitment(commitmentId: string, dto: UpdateCommitmentDto): Promise<CloudCommitment> {
    const res = await this.client.patch<CloudCommitment>(`${BASE_PATH}/commitments/${commitmentId}`, dto);
    return res.data;
  }

  /* ---------------- analytics ---------------- */

  /** GET /allocation?dimension=team|costCenter|service|environment */
  async getAllocation(dimension: AllocationDimension = 'team'): Promise<CostAllocation> {
    const res = await this.client.get<CostAllocation>(`${BASE_PATH}/allocation`, this.query({ dimension }));
    return res.data;
  }

  /** GET /forecast?days&service */
  async getForecast(params?: ForecastQueryDto): Promise<CloudForecast> {
    const res = await this.client.get<CloudForecast>(`${BASE_PATH}/forecast`, this.query(params));
    return res.data;
  }

  /** GET /summary */
  async getSummary(): Promise<CostSummary> {
    const res = await this.client.get<CostSummary>(`${BASE_PATH}/summary`);
    return res.data;
  }
}

let cloudFinopsAPIInstance: CloudFinopsAPI | null = null;

/** Returns the shared Cloud FinOps client (optionally backed by a custom HTTP client). */
export function getCloudFinopsAPI(client?: CloudFinopsHttpClient): CloudFinopsAPI {
  if (!cloudFinopsAPIInstance) {
    cloudFinopsAPIInstance = new CloudFinopsAPI(client ?? apiClient);
  }
  return cloudFinopsAPIInstance;
}

export const cloudFinopsAPI = getCloudFinopsAPI();