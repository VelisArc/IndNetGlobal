/* ========================================================================
   Advanced Planning & Scheduling API Client
   CPM MRP, Production Scheduling, Capacity Planning, Demand Planning
========================================================================= */

import { apiPost, apiGet, apiPut, apiDelete } from '../api';

// ============================================================
// Types
// ============================================================

export interface MRPPlan {
  id: string;
  org_id: string;
  plan_type: 'material_requirements' | 'capacity_requirements' | 'sales_forecast';
  status: 'pending' | 'in_progress' | 'completed' | 'failed';
  horizon_months?: number;
  constraints?: Record<string, any>;
  created_by: string;
  total_material_cost: number;
  total_capacity_hours: number;
  total_labor_hours: number;
  results?: {
    schedules_count: number;
    capacities_count: number;
  };
  error_details?: Record<string, any>;
  started_at?: string;
  completed_at?: string;
  created_at: string;
  updated_at: string;
}

export interface ProductionSchedule {
  id: string;
  org_id: string;
  item_id: string;
  sku: string;
  item_name?: string;
  status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled' | 'delayed';
  scheduled_start: string;
  scheduled_end: string;
  planned_quantity: number;
  produced_quantity?: number;
  yield_target: number;
  setup_time: number;
  run_time: number;
  teardown_time: number;
  total_time: number;
  machine_id: string;
  workcenter_id: string;
  priority: 'low' | 'normal' | 'high' | 'critical';
  progress?: number;
  actual_cost?: number;
  constraints?: Record<string, any>;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface CapacityPlan {
  id: string;
  org_id: string;
  resource_id: string;
  resource_type: 'machine' | 'labor' | 'floor_space' | 'energy' | 'raw_material';
  resource_name: string;
  status: 'available' | 'overloaded' | 'bottleneck';
  period_start: string;
  period_end: string;
  capacity_hours: number;
  used_hours: number;
  available_hours: number;
  utilization_rate: number;
  efficiency_percent: number;
  total_cost?: number;
  bottleneck_score?: number;
  created_by?: string;
  created_at: string;
  updated_at: string;
}

export interface DemandPlan {
  id: string;
  org_id: string;
  item_id: string;
  sku: string;
  item_name?: string;
  status: 'planned' | 'buffered' | 'committed' | 'released' | 'expired';
  source: 'forecast' | 'sales_order' | 'rfq' | 'campaign' | 'promotion' | 'manual';
  source_reference_id?: string;
  promised_date: string;
  quantity: number;
  unit_price?: number;
  extended_price?: number;
  confidence: number;
  fill_rate_target: number;
  customer_id?: string;
  customer_name?: string;
  sales_order_id?: string;
  po_id?: string;
  rfq_id?: string;
  attributes?: Record<string, any>;
  notes?: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface SBOMLine {
  id: string;
  org_id: string;
  parent_item_id: string;
  parent_sku: string;
  parent_name: string;
  component_item_id: string;
  component_sku: string;
  component_name: string;
  quantity: number;
  uom_code: string;
  lead_time: number;
  sort_order: number;
  created_by: string;
  created_at: string;
  updated_at: string;
}

// ============================================================
// Planning Metrics
// ============================================================

export interface PlanningAnalytics {
  schedules: { date: string; count: number }[];
  utilization: { machine_id: string; name: string; avg_utilization: number }[];
  bottlenecks: CapacityPlan[];
  forecastAccuracy: { mape: number; count: number } | null;
}

// ============================================================
// MRP Planning API
// ============================================================

export interface CreateMRPPlanRequest {
  plan_type: 'material_requirements' | 'capacity_requirements' | 'sales_forecast';
  horizon_months?: number;
  constraints?: Record<string, any>;
}

export const advancedPlanningAPI = {
  // MRP Plans
  createMRPPlan: (orgId: string, request: CreateMRPPlanRequest): Promise<MRPPlan> =>
    apiPost(`/api/v1/private/cpm-advanced-planning/mrp-plans`, {
      ...request,
      orgId,
    }),

  runMRPPlan: (orgId: string, planId: string): Promise<{ schedules: ProductionSchedule[]; capacities: CapacityPlan[] }> =>
    apiPost(`/api/v1/private/cpm-advanced-planning/mrp-plans/${planId}/run`, { orgId }),

  listMRPPlans: (orgId: string, status?: string, limit?: number): Promise<MRPPlan[]> =>
    apiGet(`/api/v1/private/cpm-advanced-planning/mrp-plans`, {
      orgId,
      ...(status && { status }),
      ...(limit && { limit }),
    }),

  getMRPPlan: (orgId: string, planId: string): Promise<MRPPlan> =>
    apiGet(`/api/v1/private/cpm-advanced-planning/mrp-plans/${planId}`, { orgId }),

  // Production Schedules
  createSchedule: (
    orgId: string,
    schedule: {
      item_id: string;
      planned_quantity: number;
      scheduled_start: string;
      scheduled_end: string;
      priority?: 'low' | 'normal' | 'high' | 'critical';
      constraints?: Record<string, any>;
    }
  ): Promise<ProductionSchedule> =>
    apiPost('/api/v1/private/cpm-advanced-planning/schedules', {
      ...schedule,
      orgId,
    }),

  listSchedules: (orgId: string, filters?: {
    status?: string;
    priority?: string;
    item_id?: string;
    machine_id?: string;
    from?: string;
    to?: string;
    limit?: number;
  }): Promise<ProductionSchedule[]> =>
    apiGet('/api/v1/private/cpm-advanced-planning/schedules', {
      orgId,
      ...filters,
    }),

  updateScheduleStatus: (
    orgId: string,
    scheduleId: string,
    status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled' | 'delayed',
    updates?: {
      actual_start?: string;
      actual_end?: string;
      produced_quantity?: number;
      actual_cost?: number;
    }
  ): Promise<ProductionSchedule> =>
    apiPut(`/api/v1/private/cpm-advanced-planning/schedules/${scheduleId}/status`, {
      orgId,
      status,
      ...updates,
    }),

  // Capacity Plans
  listCapacities: (
    orgId: string,
    filters?: {
      type?: string;
      bottleneck?: boolean;
      from?: string;
      to?: string;
    }
  ): Promise<CapacityPlan[]> =>
    apiGet('/api/v1/private/cpm-advanced-planning/capacities', {
      orgId,
      ...filters,
    }),

  getCapacityUtilization: (orgId: string, months?: number): Promise<{
    machine_id: string;
    name: string;
    avg_utilization: number;
    capacity: CapacityPlan[];
  }[]> =>
    apiGet(`/api/v1/private/cpm-advanced-planning/capacities/utilization`, {
      orgId,
      ...(months && { months }),
    }),

  // Demand Plans
  createDemandPlan: (orgId: string, demand: {
    sku: string;
    promised_date: string;
    quantity: number;
    source?: 'forecast' | 'sales_order' | 'rfq' | 'campaign' | 'promotion' | 'manual';
    source_reference_id?: string;
    confidence?: number;
    customer_id?: string;
  }): Promise<DemandPlan> =>
    apiPost('/api/v1/private/cpm-advanced-planning/demands', {
      ...demand,
      orgId,
    }),

  listDemandPlans: (orgId: string, filters?: {
    status?: string;
    sku?: string;
    from?: string;
    to?: string;
  }): Promise<DemandPlan[]> =>
    apiGet('/api/v1/private/cpm-advanced-planning/demands', {
      orgId,
      ...filters,
    }),

  // BOM Generation
  generateBOMFromForecasts: (orgId: string, item: {
    item_id: string;
    sku: string;
    name: string;
    quantity: number;
  }): Promise<SBOMLine[]> =>
    apiPost('/api/v1/private/cpm-advanced-planning/bom/generate', {
      orgId,
      ...item,
    }),

  // Supply Chain Analysis
  getSupplyChainImpact: (orgId: string, itemId: string): Promise<{
    impactedItems: Array<{
      item_id: string;
      sku: string;
      name: string;
      dependency_depth: number;
      lead_time_impact: number;
    }>;
    totalExposure: number;
  }> =>
    apiGet(`/api/v1/private/cpm-advanced-planning/supply-chain-impact/${itemId}`, { orgId }),

  validateSupplyChainCompleteness: (orgId: string, itemId: string): Promise<{
    complete: boolean;
    missingItems: Array<{
      component_id: string;
      required: number;
      available: number;
      gap: number;
    }>;
  }> =>
    apiGet(`/api/v1/private/cpm-advanced-planning/supply-chain-validation/${itemId}`, { orgId }),

  // Analytics
  getPlanningAnalytics: (orgId: string, months?: number): Promise<PlanningAnalytics> =>
    apiGet('/api/v1/private/cpm-advanced-planning/analytics', {
      orgId,
      ...(months && { months }),
    }),
};