import type { AxiosInstance } from 'axios';
import { apiClient } from '@/lib/api';

export const SLO_TYPES = [
  'availability',
  'latency',
  'throughput',
  'error_rate',
  'durability',
  'coverage',
] as const;
export type SloType = (typeof SLO_TYPES)[number];

export const SLO_STATUSES = ['active', 'inactive', 'draft', 'archived'] as const;
export type SloStatus = (typeof SLO_STATUSES)[number];

export const ERROR_BUDGET_POLICIES = [
  'alert_only',
  'slow_down',
  'stop_deployments',
] as const;
export type ErrorBudgetPolicyType = (typeof ERROR_BUDGET_POLICIES)[number];

export type SloComplianceStatus = 'compliant' | 'non_compliant' | 'at_risk';

export interface ServiceLevelObjective {
  id: string;
  organization_id: string;
  created_by_id: string | null;
  slo_name: string;
  description: string | null;
  slo_type: SloType;
  status: SloStatus;
  service_name: string | null;
  service_version: string | null;
  target_value: number;
  target_unit: string;
  error_budget_policy_type: ErrorBudgetPolicyType;
  error_budget_percent: number;
  error_budget_remaining_percent: number;
  current_value: number;
  compliance_score: number;
  compliance_status: SloComplianceStatus;
  total_measurements: number;
  compliant_measurements: number;
  non_compliant_measurements: number;
  last_measurement_at: string | null;
  owner_team: string | null;
  stakeholder_team: string | null;
  created_at: string;
  updated_at: string;
}

export interface SloMeasurement {
  id: string;
  organization_id: string;
  slo_id: string;
  measured_value: number;
  is_compliant: boolean;
  metadata: Record<string, unknown>;
  measured_at: string;
  created_at: string;
}

export interface SloStats {
  total_slos: number;
  active_slos: number;
  compliant_slos: number;
  at_risk_slos: number;
  non_compliant_slos: number;
  total_measurements: number;
  avg_compliance_score: number;
  error_budget_remaining_avg: number;
  by_status: Record<string, number>;
  by_type: Record<string, number>;
  by_compliance: Record<string, number>;
}

export interface CreateSloDto {
  slo_name: string;
  description?: string;
  slo_type: SloType;
  status?: SloStatus;
  service_name?: string;
  service_version?: string;
  target_value?: number;
  target_unit?: string;
  error_budget_policy_type?: ErrorBudgetPolicyType;
  error_budget_percent?: number;
  owner_team?: string;
  stakeholder_team?: string;
}

export interface RecordSloMeasurementDto {
  measured_value: number;
  measured_at?: string;
  metadata?: Record<string, unknown>;
}

export class SloReliabilityPlatformAPI {
  private base = '/private/slo-reliability-platform';

  constructor(private readonly client: AxiosInstance = apiClient) {}

  async getStats() {
    const res = await this.client.get<SloStats>(`${this.base}/stats`);
    return res.data;
  }

  async evaluateBudgets() {
    const res = await this.client.post<{
      evaluated: number;
      at_risk: number;
      exhausted: number;
    }>(`${this.base}/evaluate-budgets`, {});
    return res.data;
  }

  async listSlos(params?: {
    search?: string;
    slo_type?: SloType;
    status?: SloStatus;
    page?: number;
    limit?: number;
  }) {
    const res = await this.client.get<{
      data: ServiceLevelObjective[];
      total: number;
      page?: number;
      limit?: number;
    }>(`${this.base}/slos`, { params });
    return res.data;
  }

  async createSlo(dto: CreateSloDto) {
    const res = await this.client.post<ServiceLevelObjective>(`${this.base}/slos`, dto);
    return res.data;
  }

  async deleteSlo(id: string) {
    const res = await this.client.delete<void>(`${this.base}/slos/${id}`);
    return res.data;
  }

  async listMeasurements(sloId: string, limit = 50) {
    const res = await this.client.get<SloMeasurement[]>(
      `${this.base}/slos/${sloId}/measurements`,
      { params: { limit } },
    );
    return res.data;
  }

  async recordMeasurement(sloId: string, dto: RecordSloMeasurementDto) {
    const res = await this.client.post<{
      measurementId: string;
      sloId: string;
      measured_value: number;
      is_compliant: boolean;
      compliance_score: number;
      compliance_status: SloComplianceStatus;
      error_budget_remaining_percent: number;
    }>(`${this.base}/slos/${sloId}/measurements`, dto);
    return res.data;
  }
}

export const sloReliabilityPlatformAPI = new SloReliabilityPlatformAPI();
export function getSloReliabilityPlatformAPI(client?: AxiosInstance) {
  return client ? new SloReliabilityPlatformAPI(client) : sloReliabilityPlatformAPI;
}
