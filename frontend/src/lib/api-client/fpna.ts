/**
 * Financial Planning & Analysis (FP&A) API client.
 *
 * Mirrors the backend controller at `api/v1/private/fpna`
 * (backend/src/fpna/controllers/fpna.controller.ts). Every method below maps to
 * exactly one controller route, and every interface mirrors the entity/DTO it
 * returns or accepts:
 *   - FpnaPlan            -> backend/src/fpna/entities/fpna-plan.entity.ts
 *   - FpnaBudgetLine      -> backend/src/fpna/entities/fpna-budget-line.entity.ts
 *   - FpnaScenario        -> backend/src/fpna/entities/fpna-scenario.entity.ts
 *   - FpnaVarianceAlert   -> backend/src/fpna/entities/fpna-variance-alert.entity.ts
 *   - Create/Update DTOs  -> backend/src/fpna/dto/index.ts
 *
 * Paths are relative to the shared axios instance from `@/lib/api`, whose
 * baseURL already ends in `/api/v1`, so no `/api/v1` prefix is used here.
 */

import { AxiosInstance } from 'axios';
import { apiClient } from '@/lib/api';

const BASE_PATH = '/private/fpna';

/** HTTP surface the FP&A client needs (satisfied by the shared axios instance). */
export type FpnaHttpClient = AxiosInstance;

/* ------------------------------------------------------------------ *
 * Enums (backend enum values, mirrored as string unions)
 * ------------------------------------------------------------------ */

export type FpnaPlanType = 'operating' | 'capital' | 'revenue' | 'strategic' | 'zero_based';

export type FpnaPlanStatus = 'draft' | 'submitted' | 'under_review' | 'approved' | 'active' | 'locked';

export type FpnaCategory = 'revenue' | 'cogs' | 'opex' | 'capex' | 'payroll' | 'marketing' | 'other';

export type VarianceStatus = 'favorable' | 'unfavorable' | 'on_track';

export type FpnaScenarioType = 'base' | 'best_case' | 'worst_case' | 'stress_test' | 'custom';

export type VarianceAlertSeverity = 'info' | 'warning' | 'critical';

export type VarianceAlertStatus = 'open' | 'acknowledged' | 'resolved';

/** Allowed plan status transitions, copied from the backend PLAN_TRANSITIONS map. */
export const FPNA_PLAN_TRANSITIONS: Record<FpnaPlanStatus, FpnaPlanStatus[]> = {
  draft: ['submitted'],
  submitted: ['under_review', 'draft'],
  under_review: ['approved', 'draft'],
  approved: ['active', 'draft'],
  active: ['locked'],
  locked: [],
};

/* ------------------------------------------------------------------ *
 * Entities
 * ------------------------------------------------------------------ */

export interface FpnaPlan {
  id: string;
  organizationId: string;
  createdById: string | null;
  planCode: string;
  name: string;
  fiscalYear: string;
  planType: FpnaPlanType;
  status: FpnaPlanStatus;
  owner: string | null;
  budgetTotal: number;
  actualTotal: number;
  varianceTotal: number;
  currency: string;
  periodStart: string | null;
  periodEnd: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

/** GET /plans/:id returns the plan with its lines, scenarios and alerts. */
export interface FpnaPlanDetail extends FpnaPlan {
  budgetLines: FpnaBudgetLine[];
  scenarios: FpnaScenario[];
  varianceAlerts: FpnaVarianceAlert[];
}

export interface FpnaBudgetLine {
  id: string;
  organizationId: string;
  planId: string;
  category: FpnaCategory;
  costCenter: string;
  accountCode: string | null;
  period: string;
  budgetAmount: number;
  actualAmount: number;
  varianceAmount: number;
  variancePercent: number;
  varianceStatus: VarianceStatus;
  forecastAmount: number;
  owner: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FpnaScenario {
  id: string;
  organizationId: string;
  planId: string;
  name: string;
  scenarioType: FpnaScenarioType;
  assumptions: Record<string, number>;
  projectedRevenue: number;
  projectedCost: number;
  projectedMargin: number;
  probabilityWeight: number;
  isPrimary: boolean;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface FpnaVarianceAlert {
  id: string;
  organizationId: string;
  planId: string;
  budgetLineId: string | null;
  thresholdPercent: number;
  severity: VarianceAlertSeverity;
  title: string;
  message: string;
  status: VarianceAlertStatus;
  resolvedBy: string | null;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/* ------------------------------------------------------------------ *
 * Response payloads
 * ------------------------------------------------------------------ */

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

export interface CostCenterStat {
  costCenter: string;
  budget: number;
  actual: number;
  variance: number;
  periods: number;
  utilization: number;
}

export interface ScenarioProjection {
  planId: string;
  scenarios: FpnaScenario[];
  best: FpnaScenario | null;
  spread: number;
  probabilityWeightedMargin: number;
}

export interface ForecastPoint {
  costCenter: string;
  period: string;
  forecastAmount: number;
  trendPerPeriod: number;
  budgetReference: number;
}

export interface RollingForecastResult {
  planId: string;
  periods: number;
  points: ForecastPoint[];
}

export interface PlanComparisonEntry {
  planId: string;
  name: string;
  fiscalYear: string;
  budgetTotal: number;
  actualTotal: number;
  varianceTotal: number;
  utilization: number;
}

export interface PlanComparison {
  data: PlanComparisonEntry[];
  total: number;
}

export interface FpnaList<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface BudgetLineList {
  data: FpnaBudgetLine[];
  total: number;
}

export interface ScenarioList {
  data: FpnaScenario[];
  total: number;
}

export interface VarianceAlertList {
  data: FpnaVarianceAlert[];
  total: number;
}

export interface RecalculateResult {
  recalculated: number;
}

/* ------------------------------------------------------------------ *
 * DTOs
 * ------------------------------------------------------------------ */

export interface CreatePlanDto {
  name: string;
  fiscalYear: string;
  planType?: FpnaPlanType;
  owner?: string;
  currency?: string;
  periodStart?: string;
  periodEnd?: string;
}

export interface UpdatePlanDto {
  name?: string;
  planType?: FpnaPlanType;
  owner?: string;
  periodStart?: string;
  periodEnd?: string;
}

export interface TransitionStatusDto {
  status: FpnaPlanStatus;
}

export interface CreateBudgetLineDto {
  category: FpnaCategory;
  costCenter: string;
  period: string;
  budgetAmount: number;
  actualAmount?: number;
  accountCode?: string;
  owner?: string;
  notes?: string;
}

/**
 * POST /plans/:id/budget-lines accepts a bare array of budget lines, so the
 * bulk payload is the array itself.
 */
export type BulkCreateBudgetLinesDto = CreateBudgetLineDto[];

export interface UpdateBudgetLineDto {
  category?: FpnaCategory;
  costCenter?: string;
  period?: string;
  budgetAmount?: number;
  actualAmount?: number;
  owner?: string;
  notes?: string;
}

export interface ActualsLineDto {
  costCenter: string;
  period: string;
  actualAmount: number;
  accountCode?: string;
}

/** POST /plans/:id/actuals replaces the actual amount of matching lines. */
export interface UpdateActualsDto {
  lines: ActualsLineDto[];
}

export interface CreateScenarioDto {
  name: string;
  scenarioType?: FpnaScenarioType;
  assumptions?: Record<string, number>;
  probabilityWeight?: number;
  isPrimary?: boolean;
}

export interface UpdateScenarioDto {
  name?: string;
  assumptions?: Record<string, number>;
  probabilityWeight?: number;
  isPrimary?: boolean;
}

export interface RollingForecastDto {
  periods?: number;
}

export interface ListPlansDto {
  search?: string;
  status?: FpnaPlanStatus;
  planType?: FpnaPlanType;
  fiscalYear?: string;
  page?: number;
  limit?: number;
}

export interface ListBudgetLinesDto {
  costCenter?: string;
  category?: FpnaCategory;
}

export interface ListAlertsDto {
  planId?: string;
}

/**
 * Query for GET /plan-comparison. The export name is retained because the
 * api-client barrel re-exports it.
 */
export interface CompareScenariosDto {
  planIds: string[];
}

/**
 * Shape of a variance alert as the backend raises it during recalculation.
 * Alerts are generated server-side (budget variance / recalculation), so the
 * UI only reads and updates them; this type documents the persisted fields.
 */
export interface CreateVarianceAlertDto {
  planId: string;
  budgetLineId: string;
  thresholdPercent: number;
  severity: VarianceAlertSeverity;
  title: string;
  message: string;
}

/* ------------------------------------------------------------------ *
 * API client
 * ------------------------------------------------------------------ */

export class FpnaAPI {
  constructor(private readonly client: FpnaHttpClient = apiClient) {}

  private query(params?: object): { params: Record<string, string | number | boolean> } {
    const cleaned: Record<string, string | number | boolean> = {};
    for (const [key, value] of Object.entries(params ?? {})) {
      if (value !== undefined && value !== null && value !== '') {
        cleaned[key] = value as string | number | boolean;
      }
    }
    return { params: cleaned };
  }

  /* ---------------- plans ---------------- */

  /** POST /plans */
  async createPlan(dto: CreatePlanDto): Promise<FpnaPlan> {
    const res = await this.client.post<FpnaPlan>(`${BASE_PATH}/plans`, dto);
    return res.data;
  }

  /** GET /plans?search&status&planType&fiscalYear&page&limit */
  async listPlans(params?: ListPlansDto): Promise<FpnaList<FpnaPlan>> {
    const res = await this.client.get<FpnaList<FpnaPlan>>(`${BASE_PATH}/plans`, this.query(params));
    return res.data;
  }

  /** GET /plans/:id (plan + budget lines + scenarios + variance alerts) */
  async getPlan(planId: string): Promise<FpnaPlanDetail> {
    const res = await this.client.get<FpnaPlanDetail>(`${BASE_PATH}/plans/${planId}`);
    return res.data;
  }

  /** PATCH /plans/:id */
  async updatePlan(planId: string, dto: UpdatePlanDto): Promise<FpnaPlan> {
    const res = await this.client.patch<FpnaPlan>(`${BASE_PATH}/plans/${planId}`, dto);
    return res.data;
  }

  /** DELETE /plans/:id — soft archive of the plan. */
  async archivePlan(planId: string): Promise<FpnaPlan> {
    const res = await this.client.delete<FpnaPlan>(`${BASE_PATH}/plans/${planId}`);
    return res.data;
  }

  /** POST /plans/:id/status — body `{ status }`. */
  async transitionPlanStatus(planId: string, dto: TransitionStatusDto): Promise<FpnaPlan> {
    const res = await this.client.post<FpnaPlan>(`${BASE_PATH}/plans/${planId}/status`, dto);
    return res.data;
  }

  /* ---------------- budget lines ---------------- */

  /** POST /plans/:id/budget-lines — body is an array of lines. */
  async createBudgetLines(planId: string, dto: BulkCreateBudgetLinesDto): Promise<FpnaBudgetLine[]> {
    const res = await this.client.post<FpnaBudgetLine[]>(`${BASE_PATH}/plans/${planId}/budget-lines`, dto);
    return res.data;
  }

  /** GET /plans/:id/budget-lines?costCenter&category */
  async listBudgetLines(planId: string, params?: ListBudgetLinesDto): Promise<BudgetLineList> {
    const res = await this.client.get<BudgetLineList>(
      `${BASE_PATH}/plans/${planId}/budget-lines`,
      this.query(params),
    );
    return res.data;
  }

  /** PATCH /plans/:id/budget-lines/:lineId */
  async updateBudgetLine(planId: string, lineId: string, dto: UpdateBudgetLineDto): Promise<FpnaBudgetLine> {
    const res = await this.client.patch<FpnaBudgetLine>(
      `${BASE_PATH}/plans/${planId}/budget-lines/${lineId}`,
      dto,
    );
    return res.data;
  }

  /* ---------------- actuals & variance ---------------- */

  /** POST /plans/:id/actuals */
  async submitActuals(planId: string, dto: UpdateActualsDto): Promise<FpnaBudgetLine[]> {
    const res = await this.client.post<FpnaBudgetLine[]>(`${BASE_PATH}/plans/${planId}/actuals`, dto);
    return res.data;
  }

  /** POST /plans/:id/recalculate */
  async recalculateVariance(planId: string): Promise<RecalculateResult> {
    const res = await this.client.post<RecalculateResult>(`${BASE_PATH}/plans/${planId}/recalculate`);
    return res.data;
  }

  /* ---------------- forecast & scenarios ---------------- */

  /** POST /plans/:id/rolling-forecast */
  async rollingForecast(planId: string, dto?: RollingForecastDto): Promise<RollingForecastResult> {
    const res = await this.client.post<RollingForecastResult>(
      `${BASE_PATH}/plans/${planId}/rolling-forecast`,
      dto ?? {},
    );
    return res.data;
  }

  /** POST /plans/:id/scenarios */
  async createScenario(planId: string, dto: CreateScenarioDto): Promise<FpnaScenario> {
    const res = await this.client.post<FpnaScenario>(`${BASE_PATH}/plans/${planId}/scenarios`, dto);
    return res.data;
  }

  /** GET /plans/:id/scenarios */
  async listScenarios(planId: string): Promise<ScenarioList> {
    const res = await this.client.get<ScenarioList>(`${BASE_PATH}/plans/${planId}/scenarios`);
    return res.data;
  }

  /** PATCH /plans/:id/scenarios/:scenarioId */
  async updateScenario(planId: string, scenarioId: string, dto: UpdateScenarioDto): Promise<FpnaScenario> {
    const res = await this.client.patch<FpnaScenario>(
      `${BASE_PATH}/plans/${planId}/scenarios/${scenarioId}`,
      dto,
    );
    return res.data;
  }

  /** GET /plans/:id/scenario-comparison */
  async compareScenarios(planId: string): Promise<ScenarioProjection> {
    const res = await this.client.get<ScenarioProjection>(`${BASE_PATH}/plans/${planId}/scenario-comparison`);
    return res.data;
  }

  /* ---------------- analytics ---------------- */

  /** GET /plans/:id/cost-centers */
  async listCostCenters(planId: string): Promise<{ data: CostCenterStat[]; total: number }> {
    const res = await this.client.get<{ data: CostCenterStat[]; total: number }>(
      `${BASE_PATH}/plans/${planId}/cost-centers`,
    );
    return res.data;
  }

  /** GET /plan-comparison?planIds=a,b */
  async comparePlans(dto: CompareScenariosDto): Promise<PlanComparison> {
    const res = await this.client.get<PlanComparison>(
      `${BASE_PATH}/plan-comparison`,
      this.query({ planIds: dto.planIds.join(',') }),
    );
    return res.data;
  }

  /** GET /summary */
  async getSummary(): Promise<FpnaSummary> {
    const res = await this.client.get<FpnaSummary>(`${BASE_PATH}/summary`);
    return res.data;
  }

  /* ---------------- variance alerts ---------------- */

  /** GET /alerts?planId */
  async listAlerts(params?: ListAlertsDto): Promise<VarianceAlertList> {
    const res = await this.client.get<VarianceAlertList>(`${BASE_PATH}/alerts`, this.query(params));
    return res.data;
  }

  /** PATCH /alerts/:alertId — body `{ status }`. */
  async updateAlert(alertId: string, status: VarianceAlertStatus): Promise<FpnaVarianceAlert> {
    const res = await this.client.patch<FpnaVarianceAlert>(`${BASE_PATH}/alerts/${alertId}`, { status });
    return res.data;
  }
}

let fpnaAPIInstance: FpnaAPI | null = null;

/** Returns the shared FP&A client (optionally backed by a custom HTTP client). */
export function getFpnaAPI(client?: FpnaHttpClient): FpnaAPI {
  if (!fpnaAPIInstance) {
    fpnaAPIInstance = new FpnaAPI(client ?? apiClient);
  }
  return fpnaAPIInstance;
}

export const fpnaAPI = getFpnaAPI();