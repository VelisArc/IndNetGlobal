/**
 * Spend Analytics API Client
 * Comprehensive API for procurement spend analysis, savings identification, and cost optimization
 * Built as part of the Massive Ecosystem Expansion Cycle 2026-12
 */

import { apiGet, apiPost, apiPut, apiPatch } from './api';

// ==================== TYPE DEFINITIONS ====================

export interface SpendData {
  period: string;
  period_type: 'monthly' | 'quarterly' | 'yearly';
  total_spend: number;
  currency: string;
  supplier_count: number;
  item_count: number;
  orders_count: number;
  avg_order_value: number;
  category_spend: CategorySpend[];
  supplier_spend: SupplierSpend[];
  trending_up: Array<{
    category: string;
    change_pct: number;
  }>;
  trending_down: Array<{
    category: string;
    change_pct: number;
  }>;
}

export interface CategorySpend {
  category_id: string;
  category_name: string;
  total_spend: number;
  percentage: number;
  budget?: number;
  variance?: number;
  items: Array<{
    item_id: string;
    sku: string;
    name: string;
    spend: number;
    quantity: number;
    avg_unit_price: number;
  }>;
}

export interface SupplierSpend {
  supplier_id: string;
  supplier_name: string;
  total_spend: number;
  percentage: number;
  categories: string[];
  orders: number;
  avg_order_value: number;
  on_time_delivery: number;
  quality_score: number;
  contract_status: 'active' | 'pending' | 'expired' | 'renewed';
}

export interface SavingsOpportunity {
  item_id: string;
  sku: string;
  name: string;
  category: string;
  current_spend: number;
  potential_savings: number;
  savings_percentage: number;
  reason: string;
  recommended_action: string;
  affected_suppliers: Array<{
    supplier_id: string;
    supplier_name: string;
    current_spend: number;
    potential_savings: number;
  }>;
  urgency: 'low' | 'medium' | 'high' | 'critical';
  roi?: number;
  implementation_timeline?: string;
  estimated_effort: 'low' | 'medium' | 'high';
}

export interface MaverickSpending {
  category: string;
  total_category_spend: number;
  maverick_spend: number;
  maverick_percentage: number;
  compliant_spend: number;
  non_preferred_supplier_spend: number;
  maverick_suppliers: Array<{
    supplier_id: string;
    supplier_name: string;
    spend: number;
    percentage: number;
    categories: string[];
  }>;
  root_causes: string[];
  recommendations: string[];
}

export interface ProcurementDashboard {
  kpis: {
    total_spend: number;
    year_over_year_change: number;
    cost_savings: number;
    maverick_spending_ratio: number;
    on_time_delivery: number;
    quality_score: number;
  };
  top_categories: CategorySpend[];
  top_suppliers: SupplierSpend[];
  savings_opportunities: SavingsOpportunity[];
  forecasts: Array<{
    period: string;
    forecasted_spend: number;
    confidence_interval: { lower: number; upper: number };
  }>;
  recent_trends: Array<{
    category: string;
    trend: 'up' | 'down' | 'stable';
    change_pct: number;
  }>;
}

export interface ContractAnalysis {
  contract_id: string;
  supplier_id: string;
  supplier_name: string;
  category: string;
  total_value: number;
  committed_spend: number;
  utilization_percentage: number;
  remaining_term_days: number;
  renewal_date?: string;
  renewal_status: 'automatic' | 'manual' | 'not_renewing';
  spend_breakdown: Array<{
    period: string;
    actual_spend: number;
    committed_spend: number;
  }>;
  compliance_issues: Array<{
    issue: string;
    severity: 'low' | 'medium' | 'high';
    discovered_date: string;
    resolution_status: 'open' | 'resolved' | 'escalated';
  }>;
  savings_from_contract: number;
  potential_savings_if_cancelled: number;
}

export interface BenchmarkData {
  category: string;
  peer_group: 'industry' | 'region' | 'competitor';
  benchmarks: Array<{
    metric: string;
    your_value: number;
    benchmark_value: number;
    performance: 'above' | 'below' | 'at_par' | 'unknown';
  }>;
  comparison_period: string;
  data_sources: string[];
}

export interface CostAnalysis {
  item_id: string;
  sku: string;
  name: string;
  category: string;
  unit_cost_history: Array<{
    date: string;
    cost: number;
    supplier: string;
    source: 'contract' | 'market' | 'auction' | 'negotiation';
  }>;
  total_cost_of_ownership: {
    purchase_price: number;
    shipping: number;
    duties: number;
    handling: number;
    storage: number;
    insurance: number;
    obsolescence: number;
    total: number;
  };
  cost_drivers: Array<{
    driver: string;
    impact: number;
    potential_savings: number;
    action: string;
  }>;
  alternatives_analysis?: Array<{
    option: string;
    unit_cost: number;
    savings: number;
    risk: number;
  }>;
}

// ==================== SPEND ANALYTICS API ====================

export const spendAnalyticsApi = {
  // ==================== BASIC SPEND DATA ====================

  getSpendData: (filters: {
    period?: string;
    period_type?: 'monthly' | 'quarterly' | 'yearly';
    category_id?: string;
    supplier_id?: string;
  }) =>
    apiGet<SpendData>('/private/supplier-intelligence/spend-analytics', filters),

  getCategorySpend: (filters?: { category_id?: string; period?: string }) =>
    apiGet<CategorySpend[]>('/private/supplier-intelligence/categories/spend', filters),

  getSupplierSpend: (filters?: { supplier_id?: string; period?: string }) =>
    apiGet<SupplierSpend[]>('/private/supplier-intelligence/suppliers/spend', filters),

  // ==================== KPIs & DASHBOARD ====================

  getProcurementDashboard: (period?: string) =>
    apiGet<ProcurementDashboard>('/private/supplier-intelligence/procurement-dashboard', { period }),

  getKPIs: (period?: string) =>
    apiGet<{
      total_spend: number;
      year_over_year_change: number;
      cost_savings: number;
      maverick_spending_ratio: number;
      on_time_delivery: number;
      quality_score: number;
      procurement_efficiency: number;
    }>('/private/supplier-intelligence/kpis', { period }),

  // ==================== SAVINGS OPPORTUNITIES ====================

  identifySavingsOpportunities: (params: {
    period?: string;
    min_savings?: number;
    category_id?: string;
    supplier_id?: string;
    limit?: number;
  }) =>
    apiGet<SavingsOpportunity[]>('/private/supplier-intelligence/savings-opportunities', params),

  getSavingsByCategory: (period?: string) =>
    apiGet<Array<{
      category: string;
      total_savings: number;
      opportunities_count: number;
      implementation_rate: number;
    }>>('/private/supplier-intelligence/savings/category-breakdown', { period }),

  trackSavings: (params: {
    start_date?: string;
    end_date?: string;
    implemented?: boolean;
  }) =>
    apiGet<Array<{
      id: string;
      description: string;
      potential_savings: number;
      realized_savings: number;
      implementation_date?: string;
      status: 'identified' | 'approved' | 'in_progress' | 'implemented' | 'verified';
    }>>('/private/supplier-intelligence/savings/track', params),

  // ==================== MAVERICK SPENDING ====================

  analyzeMaverickSpending: (period?: string) =>
    apiGet<MaverickSpending>('/private/supplier-intelligence/maverick-analysis', { period }),

  getMaverickSuppliers: (period?: string) =>
    apiGet<MaverickSpending['maverick_suppliers']>('/private/supplier-intelligence/maverick-suppliers', { period }),

  // ==================== CONTRACT ANALYSIS ====================

  analyzeContracts: (period?: string) =>
    apiGet<ContractAnalysis[]>('/private/supplier-intelligence/contracts/analysis', { period }),

  getContractUtilization: (contractId?: string) =>
    apiGet<ContractAnalysis>(`/private/supplier-intelligence/contracts/${contractId}/utilization`),

  predictContractRenewal: (contractId: string) =>
    apiGet<{
      contract_id: string;
      renewal_likelihood: number;
      risks: string[];
      recommendations: string[];
      savings_if_renewed: number;
      savings_if_cancelled: number;
    }>('/private/supplier-intelligence/contracts/' + contractId + '/renewal-prediction'),

  // ==================== BENCHMARKING ====================

  getBenchmark: (params: {
    category_id?: string;
    peer_type: 'industry' | 'region' | 'competitor';
    metric: string;
  }) =>
    apiGet<BenchmarkData>('/private/supplier-intelligence/benchmarks', params),

  runBenchmarkAnalysis: (category_id: string) =>
    apiPost<BenchmarkData>('/private/supplier-intelligence/benchmarks/analysis', { category_id }),

  // ==================== COST ANALYSIS ====================

  getCostAnalysis: (itemId: string) =>
    apiGet<CostAnalysis>(`/private/supplier-intelligence/costs/${itemId}`),

  compareSupplierPrices: (params: {
    item_id: string;
    supplier_ids?: string[];
  }) =>
    apiPost<Array<{ supplier_id: string; supplier_name: string; avg_unit_price: number; savings_rank: number }>>('/private/supplier-intelligence/supplier-price-comparison', params),

  // ==================== TRENDS & FORECASTS ====================

  getSpendForecast: (params: {
    category_id?: string;
    supplier_id?: string;
    horizon_months?: number;
  }) =>
    apiGet<Array<{
      period: string;
      forecasted_spend: number;
      confidence_interval: { lower: number; upper: number };
      confidence_score: number;
    }>>('/private/supplier-intelligence/forecast', params),

  getTrendAnalysis: (params: {
    category_id?: string;
    metric?: string;
    lookback_periods?: number;
  }) =>
    apiGet<{
      category: string;
      metric: string;
      trend_direction: 'up' | 'down' | 'stable';
      change_percentage: number;
      confidence: number;
      factors: Array<{ factor: string; impact: number }>;
    }>('/private/supplier-intelligence/trends', params),

  // ==================== EXPORT & REPORTING ====================

  exportSpendReport: (params: {
    period: string;
    format: 'csv' | 'xlsx' | 'pdf';
    include_categories?: boolean;
    include_suppliers?: boolean;
  }) =>
    apiGet<Blob>('/private/supplier-intelligence/export', params),

  // ==================== ALERTS ====================

  createSpendAlert: (data: {
    alert_type: 'overspend' | 'underspend' | 'maverick' | 'savings_opportunity';
    threshold?: number;
    category_id?: string;
    supplier_id?: string;
    notification_channels: ('email' | 'slack' | 'pagerduty')[];
  }) =>
    apiPost<{ alert_id: string; status: string }>('/private/supplier-intelligence/alerts', data),

  listSpendAlerts: () =>
    apiGet<Array<{
      id: string;
      alert_type: string;
      triggered_at: string;
      resolved_at?: string;
      status: 'active' | 'resolved' | 'acknowledged';
      details: Record<string, any>;
    }>>('/private/supplier-intelligence/alerts'),
};