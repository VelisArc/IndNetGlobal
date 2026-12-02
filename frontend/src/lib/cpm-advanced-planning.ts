import { apiClient } from './api-client';

export interface CPMAdvancedPlanningClient {
  // MRP Planning
  createMRPPlan(params: {
    plan_type: 'material_requirements' | 'capacity_requirements' | 'sales_forecast';
    horizon_months?: number;
    constraints?: Record<string, any>;
  }): Promise<any>;

  runMRPPlan(planId: string): Promise<{ schedules: any[]; capacities: any[] }>;

  listMRPPlans(filters?: {
    status?: string;
    limit?: number;
  }): Promise<any[]>;

  getMRPPlan(planId: string): Promise<any>;

  // Production Scheduling
  createSchedule(params: {
    item_id: string;
    planned_quantity: number;
    scheduled_start: Date;
    scheduled_end: Date;
    priority?: 'low' | 'normal' | 'high' | 'critical';
    constraints?: Record<string, any>;
  }): Promise<any>;

  listSchedules(filters?: {
    status?: string;
    priority?: string;
    item_id?: string;
    machine_id?: string;
    from?: string;
    to?: string;
    limit?: number;
  }): Promise<any[]>;

  updateScheduleStatus(
    scheduleId: string,
    status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled' | 'delayed',
    updates?: {
      actual_start?: Date;
      actual_end?: Date;
      produced_quantity?: number;
      actual_cost?: number;
    },
  ): Promise<any>;

  // Capacity Planning
  listCapacities(filters?: {
    type?: 'machine' | 'labor' | 'floor_space' | 'energy' | 'raw_material';
    bottleneck?: boolean;
    from?: string;
    to?: string;
  }): Promise<any[]>;

  getCapacityUtilization(months?: number): Promise<any[]>;

  getBottlenecks(threshold?: number): Promise<any[]>;

  // Demand Planning
  createDemandPlan(params: {
    sku: string;
    promised_date: Date;
    quantity: number;
    source?: 'forecast' | 'sales_order' | 'rfq' | 'campaign' | 'promotion' | 'manual';
    source_reference_id?: string;
    confidence?: number;
    customer_id?: string;
  }): Promise<any>;

  listDemandPlans(filters?: {
    status?: 'planned' | 'buffered' | 'committed' | 'released' | 'expailed';
    sku?: string;
    from?: string;
    to?: string;
  }): Promise<any[]>;

  // Supply Chain Analysis
  getSupplyChainImpact(itemId: string): Promise<{
    impactedItems: Array<{
      item_id: string;
      sku: string;
      name: string;
      dependency_depth: number;
      lead_time_impact: number;
    }>;
    totalExposure: number;
  }>;

  validateSupplyChainCompleteness(itemId: string): Promise<{
    complete: boolean;
    missingItems: Array<{
      component_id: string;
      required: number;
      available: number;
      gap: number;
    }>;
  }>;

  // Analytics
  getPlanningAnalytics(months?: number): Promise<{
    schedules: { date: string; count: number }[];
    utilization: { machine_id: string; name: string; avg_utilization: number }[];
    bottlenecks: any[];
    forecastAccuracy: { mape: number; count: number } | null;
  }>;

  generateBOMFromForecasts(params: {
    item_id: string;
    sku: string;
    name: string;
    quantity: number;
  }): Promise<any[]>;
}

export const CPMAdvancedPlanningClient: CPMAdvancedPlanningClient = {
  async createMRPPlan(params) {
    return apiClient.post('/api/v1/private/cpm-advanced-planning/mrp-plans', params);
  },

  async runMRPPlan(planId) {
    return apiClient.post(`/api/v1/private/cpm-advanced-planning/mrp-plans/${planId}/run`);
  },

  async listMRPPlans(filters) {
    const params = new URLSearchParams();
    if (filters?.status) params.append('status', filters.status);
    if (filters?.limit) params.append('limit', String(filters.limit));
    return apiClient.get(`/api/v1/private/cpm-advanced-planning/mrp-plans?${params.toString()}`);
  },

  async getMRPPlan(planId) {
    return apiClient.get(`/api/v1/private/cpm-advanced-planning/mrp-plans/${planId}`);
  },

  async createSchedule(params) {
    return apiClient.post('/api/v1/private/cpm-advanced-planning/schedules', params);
  },

  async listSchedules(filters) {
    const params = new URLSearchParams();
    if (filters?.status) params.append('status', filters.status);
    if (filters?.priority) params.append('priority', filters.priority);
    if (filters?.item_id) params.append('item_id', filters.item_id);
    if (filters?.machine_id) params.append('machine_id', filters.machine_id);
    if (filters?.from) params.append('from', filters.from);
    if (filters?.to) params.append('to', filters.to);
    if (filters?.limit) params.append('limit', String(filters.limit));
    return apiClient.get(`/api/v1/private/cpm-advanced-planning/schedules?${params.toString()}`);
  },

  async updateScheduleStatus(scheduleId, status, updates) {
    return apiClient.put(`/api/v1/private/cpm-advanced-planning/schedules/${scheduleId}/status`, {
      status,
      ...updates,
    });
  },

  async listCapacities(filters) {
    const params = new URLSearchParams();
    if (filters?.type) params.append('type', filters.type);
    if (filters?.bottleneck) params.append('bottleneck', 'true');
    if (filters?.from) params.append('from', filters.from);
    if (filters?.to) params.append('to', filters.to);
    return apiClient.get(`/api/v1/private/cpm-advanced-planning/capacities?${params.toString()}`);
  },

  async getCapacityUtilization(months) {
    const params = months ? `months=${months}` : '';
    return apiClient.get(`/api/v1/private/cpm-advanced-planning/capacities/utilization?${params}`);
  },

  async getBottlenecks(threshold = 85) {
    return apiClient.get(`/api/v1/private/cpm-advanced-planning/capacities?bottleneck=true`);
  },

  async createDemandPlan(params) {
    return apiClient.post('/api/v1/private/cpm-advanced-planning/demands', params);
  },

  async listDemandPlans(filters) {
    const params = new URLSearchParams();
    if (filters?.status) params.append('status', filters.status);
    if (filters?.sku) params.append('sku', filters.sku);
    if (filters?.from) params.append('from', filters.from);
    if (filters?.to) params.append('to', filters.to);
    return apiClient.get(`/api/v1/private/cpm-advanced-planning/demands?${params.toString()}`);
  },

  async getSupplyChainImpact(itemId) {
    return apiClient.get(`/api/v1/private/cpm-advanced-planning/supply-chain-impact/${itemId}`);
  },

  async validateSupplyChainCompleteness(itemId) {
    return apiClient.get(`/api/v1/private/cpm-advanced-planning/supply-chain-validation/${itemId}`);
  },

  async getPlanningAnalytics(months) {
    const params = months ? `months=${months}` : '';
    return apiClient.get(`/api/v1/private/cpm-advanced-planning/analytics?${params}`);
  },

  async generateBOMFromForecasts(params) {
    return apiClient.post('/api/v1/private/cpm-advanced-planning/bom/generate', params);
  },
};