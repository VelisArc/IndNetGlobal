import { apiClient } from '@/lib/api';

const BASE_PATH = '/private/slo-reliability-platform';

export type SLOType =
  | 'availability'
  | 'latency'
  | 'throughput'
  | 'error_rate'
  | 'durability'
  | 'coverage';

export type SLOStatus = 'active' | 'inactive' | 'draft' | 'archived';

export type ErrorBudgetPolicy = 'alert_only' | 'slow_down' | 'stop_deployments';

export type ComplianceStatus = 'compliant' | 'non_compliant' | 'at_risk';

export interface SLORecord {
  id: string;
  organization_id: string;
  created_by_id: string | null;
  slo_name: string;
  description: string | null;
  slo_type: SLOType;
  status: SLOStatus;
  service_name: string | null;
  service_version: string | null;
  slo_definition: Record<string, any>;
  target_value: number;
  target_unit: string;
  measurement_window: Record<string, any>;
  error_budget_policy: Record<string, any>;
  indicators: any[];
  alerts: any[];
  error_budget_policy_type: ErrorBudgetPolicy;
  error_budget_percent: number;
  error_budget_remaining_percent: number;
  error_budget_consumed_percent: number;
  burn_rate: number;
  current_value: number;
  compliance_score: number;
  compliance_status: ComplianceStatus;
  total_measurements: number;
  compliant_measurements: number;
  non_compliant_measurements: number;
  breach_count: number;
  last_measurement_at: string | null;
  last_evaluated_at: string | null;
  owner_team: string | null;
  stakeholder_team: string | null;
  created_at: string;
  updated_at: string;
}

export interface SLOMeasurementRecord {
  id: string;
  organization_id: string;
  slo_id: string;
  measured_value: number;
  is_compliant: boolean;
  metadata: Record<string, any>;
  measured_at: string;
  created_at: string;
}

export interface SLOStats {
  total_slos: number;
  active_slos: number;
  by_status: Record<string, number>;
  by_type: Record<string, number>;
  by_compliance: Record<string, number>;
  compliant_slos: number;
  at_risk_slos: number;
  non_compliant_slos: number;
  total_measurements: number;
  avg_compliance_score: number;
  total_measurement_records: number;
  compliant_measurements: number;
  error_budget_remaining_avg: number;
  avg_burn_rate: number;
}

export interface CreateSLOPayload {
  slo_name: string;
  description?: string;
  slo_type: SLOType;
  status?: SLOStatus;
  service_name?: string;
  service_version?: string;
  target_value?: number;
  target_unit?: string;
  error_budget_policy_type?: ErrorBudgetPolicy;
  error_budget_percent?: number;
  owner_team?: string;
  stakeholder_team?: string;
}

export interface RecordMeasurementPayload {
  measured_value: number;
  measured_at?: string;
  metadata?: Record<string, any>;
}

export const sloReliabilityAPI = {
  async listSLOs(params: {
    search?: string;
    slo_type?: SLOType;
    status?: SLOStatus;
    page?: number;
    limit?: number;
  } = {}): Promise<{ data: SLORecord[]; total: number; page: number; limit: number }> {
    const res = await apiClient.get(`${BASE_PATH}/slos`, { params });
    return res.data;
  },

  async getSLO(id: string): Promise<SLORecord> {
    const res = await apiClient.get(`${BASE_PATH}/slos/${id}`);
    return res.data;
  },

  async createSLO(payload: CreateSLOPayload): Promise<SLORecord> {
    const res = await apiClient.post(`${BASE_PATH}/slos`, payload);
    return res.data;
  },

  async updateSLO(id: string, payload: Partial<CreateSLOPayload>): Promise<SLORecord> {
    const res = await apiClient.put(`${BASE_PATH}/slos/${id}`, payload);
    return res.data;
  },

  async deleteSLO(id: string): Promise<void> {
    await apiClient.delete(`${BASE_PATH}/slos/${id}`);
  },

  async getMeasurements(id: string, limit = 50): Promise<SLOMeasurementRecord[]> {
    const res = await apiClient.get(`${BASE_PATH}/slos/${id}/measurements`, {
      params: { limit },
    });
    return res.data;
  },

  async recordMeasurement(id: string, payload: RecordMeasurementPayload) {
    const res = await apiClient.post(`${BASE_PATH}/slos/${id}/measurements`, payload);
    return res.data;
  },

  async evaluateBudgets(): Promise<{ evaluated: number; at_risk: number; exhausted: number }> {
    const res = await apiClient.post(`${BASE_PATH}/evaluate-budgets`, {});
    return res.data;
  },

  async getStats(): Promise<SLOStats> {
    const res = await apiClient.get(`${BASE_PATH}/stats`);
    return res.data;
  },
};
