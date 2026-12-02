/**
 * Supplier Intelligence API Client
 * Comprehensive API for supplier risk assessment, performance tracking, and intelligence
 * Built as part of the Massive Ecosystem Expansion Cycle 2026-12
 */

import { apiGet, apiPost, apiPut, apiPatch, apiDelete } from './api';

// ==================== TYPE DEFINITIONS ====================

export interface SupplierIntelligence {
  supplier_id: string;
  supplier_name: string;
  overall_score: number;
  risk_level: 'low' | 'medium' | 'high' | 'critical';
  risk_factors: string[];
  recommendations: string[];
  categories: string[];
  primary_market?: string;
  geographic_coverage?: string[];
  certifications?: string[];
  last_updated: string;
}

export interface SupplierPerformanceMetrics {
  supplier_id: string;
  period: string;
  metrics: {
    on_time_delivery_rate: number;
    quality_rate: number;
    price_competitiveness: number;
    responsiveness: number;
    total_shipments: number;
    total_value: number;
    issues_count: number;
    issues_severity: number;
    first_pass_yield: number;
    defect_rate: number;
    return_rate: number;
  };
  grade: 'A' | 'B' | 'C' | 'D' | 'F';
  trend: Array<{
    metric: string;
    trend: 'improving' | 'declining' | 'stable';
    velocity: number;
  }>;
}

export interface SupplierRiskAssessment {
  supplier_id: string;
  supplier_name: string;
  assessment_date: string;
  overall_risk_score: number;
  risk_level: 'low' | 'mid' | 'high' | 'critical';
  risk_factors: string[];
  sub_scores: {
    delivery: number;
    quality: number;
    financial: number;
    operational: number;
    compliance: number;
  };
  mitigations: Array<{
    category: string;
    action: string;
    owner: string;
    due_date?: string;
    status: 'not_started' | 'in_progress' | 'completed' | 'mitigated';
  }>;
  financial_stability: {
    credit_score?: number;
    financial_trend: 'improving' | 'declining' | 'stable';
    days_sales_outstanding: number;
    current_ratio: number;
  };
  capacity_utilization: number;
  sustainability_score?: number;
  digital_readiness?: number;
  last_assessed: string;
  next_assessment_due: string;
}

export interface SupplierScorecard {
  supplier_id: string;
  name: string;
  industry: string;
  location: string;
  establishment_year?: number;
  employee_count?: number;
  annual_revenue?: number;
  financial_health?: {
    credit_rating?: string;
    debt_to_equity?: number;
    cash_flow?: number;
  };
  operational_metrics?: {
    facilities: number;
    certifications: string[];
    languages_spoken: string[];
  };
  performance_history: {
    start_date: string;
    end_date: string;
    on_time_delivery: number;
    quality_index: number;
    price_competitiveness: number;
    total_contracts: number;
    total_value: number;
  };
  risk_profile?: {
    geopolitical: number;
    supply_chain: number;
    operational: number;
    financial: number;
    composite_score: number;
  };
  risk_level: 'low' | 'medium' | 'high' | 'critical';
}

export interface CategoryAnalysis {
  category_id: string;
  category_name: string;
  supplier_count: number;
  spend_analysis: {
    total_spend: number;
    spend_by_supplier: Array<{
      supplier_id: string;
      supplier_name: string;
      spend: number;
      percentage: number;
    }>;
    price_variance: number;
    cost_savings_potential: number;
  };
  performance_metrics: {
    avg_on_time_delivery: number;
    avg_quality_score: number;
    avg_price_competitiveness: number;
  };
  risk_assessment: {
    avg_risk_score: number;
    concentration_risk: 'low' | 'medium' | 'high';
    recommended_actions: string[];
  };
  maverick_spending_ratio: number;
  preferred_supplier_penetration: number;
}

export interface SpendAnalytics {
  period: string;
  total_procurement_value: number;
  total_orders: number;
  avg_order_value: number;
  top_suppliers: Array<{
    supplier_id: string;
    supplier_name: string;
    total_amount: number;
    percentage: number;
    categories: string[];
  }>;
  category_spend: Array<{
    category: string;
    amount: number;
    percentage: number;
    suppliers: number;
  }>;
  savings_opportunities: Array<{
    item_id: string;
    potential_savings: number;
    reason: string;
    recommended_action: string;
  }>;
  maverick_spending_ratio: number;
  preferred_supplier_penetration: number;
  consolidation_opportunities: Array<{
    category: string;
    current_suppliers: number;
    potential_suppliers: number;
    potential_savings: number;
  }>;
}

export interface SustainabilityScore {
  supplier_id: string;
  supplier_name: string;
  overall_score: number;
  carbon_footprint: {
    scope1_emissions: number;
    scope2_emissions: number;
    scope3_emissions?: number;
    total_emissions: number;
    reduction_target: number;
    year_over_year_reduction: number;
  };
  resource_efficiency: {
    water_usage: number;
    energy_usage: number;
    waste_generation: number;
    recycle_rate: number;
  };
  social_impact: {
    worker_safety_incidents: number;
    community_investment: number;
    diversity_score: number;
    fair_labor_practices: number;
  };
  governance: {
    transparency_score: number;
    ethical_sourcing: number;
    compliance_score: number;
  };
  certifications: string[];
  sustainability_tier: 'Platinum' | 'Gold' | 'Silver' | 'Bronze' | 'Not Rated';
  last_assessed: string;
}

// ==================== SUPPLIER INTELLIGENCE API ====================

export const supplierIntelligenceApi = {
  // ==================== BASIC INTELLIGENCE ====================

  getSupplierIntelligence: (supplierId: string) =>
    apiGet<SupplierIntelligence>(`/private/supplier-intelligence/suppliers/${supplierId}`),

  listSuppliers: (filters?: { search?: string; industry?: string; risk_level?: string; region?: string }) =>
    apiGet<SupplierIntelligence[]>('/private/supplier-intelligence/suppliers', filters),

  // ==================== PERFORMANCE METRICS ====================

  getSupplierPerformance: (supplierId: string, period?: string) =>
    apiGet<SupplierPerformanceMetrics>(`/private/supplier-intelligence/suppliers/${supplierId}/performance`, { period }),

  getBulkSupplierPerformance: (supplierIds: string[], period?: string) =>
    apiPost<SupplierPerformanceMetrics[]>('/private/supplier-intelligence/bulk-performance', { supplier_ids: supplierIds, period }),

  // ==================== RISK ASSESSMENT ====================

  getSupplierRiskAssessment: (supplierId: string) =>
    apiGet<SupplierRiskAssessment>(`/private/supplier-intelligence/suppliers/${supplierId}/risk-assessment`),

  runSupplierRiskAssessment: (data: { supplier_id: string }): Promise<SupplierRiskAssessment> =>
    apiPost<SupplierRiskAssessment>('/private/supplier-intelligence/assess-risk', data),

  updateRiskAssessment: (supplierId: string, data: Partial<Omit<SupplierRiskAssessment, 'supplier_id' | 'supplier_name' | 'assessment_date' | 'last_assessed' | 'next_assessment_due'>>): Promise<SupplierRiskAssessment> =>
    apiPut<SupplierRiskAssessment>(`/private/supplier-intelligence/suppliers/${supplierId}/risk-assessment`, data),

  // ==================== SALES-INTELLIGENCE ====================

  getSupplierScorecard: (supplierId: string) =>
    apiGet<SupplierScorecard>(`/private/supplier-intelligence/suppliers/${supplierId}/scorecard`),

  listSupplierScorecards: (filters?: { industry?: string; region?: string; score_min?: number }) =>
    apiGet<SupplierScorecard[]>('/private/supplier-intelligence/scorecards', filters),

  // ==================== CATEGORY ANALYSIS ====================

  getCategoryAnalysis: (categoryId?: string, filters?: { period?: string }) =>
    apiGet<CategoryAnalysis>('/private/supplier-intelligence/categories/analysis', { category_id: categoryId, ...filters }),

  listCategories: () =>
    apiGet<Array<{ id: string; name: string; description?: string; category_type?: string }>>('/private/supplier-intelligence/categories'),

  // ==================== SPEND ANALYTICS ====================

  getSpendAnalytics: (period?: string) =>
    apiGet<SpendAnalytics>('/private/supplier-intelligence/spend-analytics', { period }),

  getSupplierSpend: (supplierId: string, period?: string) =>
    apiGet<{ supplier_id: string; supplier_name: string; total_spend: number; period: string }>('/private/supplier-intelligence/suppliers/' + supplierId + '/spend', { period }),

  getCategorySpend: (categoryId?: string, period?: string) =>
    apiGet<{ category_id: string; category_name: string; total_spend: number; suppliers: number; period: string }>('/private/supplier-intelligence/categories/spend', { category_id: categoryId, period }),

  identifySavingsOpportunities: (period?: string, min_savings?: number) =>
    apiGet<Array<{
      item_id: string;
      item_name: string;
      potential_savings: number;
      reason: string;
      recommended_action: string;
      affected_suppliers: string[];
    }>>('/private/supplier-intelligence/savings-opportunities', { period, min_savings }),

  // ==================== SUSTAINABILITY ====================

  getSustainabilityScore: (supplierId: string) =>
    apiGet<SustainabilityScore>(`/private/supplier-intelligence/suppliers/${supplierId}/sustainability`),

  // ==================== COMPARISON & INSIGHTS ====================

  compareSuppliers: (supplierIds: string[]) =>
    apiPost<Array<{ supplier_id: string; name: string; score: number; rank: number; comparison: Record<string, number> }>>('/private/supplier-intelligence/compare', { supplier_ids: supplierIds }),

  getSupplierRecommendations: (filters?: { category?: string; region?: string; risk_tolerance?: 'low' | 'medium' | 'high' }) =>
    apiGet<Array<{
      supplier_id: string;
      name: string;
      match_score: number;
      reasons: string[];
      risk_level: string;
    }>>('/private/supplier-intelligence/recommendations', filters),

  predictSupplierRisk: (supplierId: string) =>
    apiGet<{
      predicted_risk_level: 'low' | 'medium' | 'high' | 'critical';
      confidence: number;
      contributing_factors: string[];
      recommended_actions: string[];
    }>('/private/supplier-intelligence/suppliers/' + supplierId + '/predict-risks'),

  // ==================== ALERTS & MONITORING ====================

  getSupplierAlerts: (filters?: { supplier_id?: string; alert_type?: string; is_acknowledged?: boolean }) =>
    apiGet<Array<{
      id: string;
      supplier_id: string;
      supplier_name: string;
      alert_type: string;
      severity: 'low' | 'medium' | 'high' | 'critical';
      message: string;
      created_at: string;
      acknowledged?: boolean;
    }>>('/private/supplier-intelligence/alerts', filters),

  acknowledgeAlert: (alertId: string) =>
    apiPatch<{ status: string; acknowledged_at: string }>(`/private/supplier-intelligence/alerts/${alertId}`, {}),

  // ==================== INTEGRATION ====================

  getSupplierIntegrationStatus: (supplierId: string) =>
    apiGet<{
      integrated: boolean;
      systems: Array<{ system: string; status: 'connected' | 'disconnected' | 'error' }>;
      last_sync: string;
      next_sync: string;
    }>('/private/supplier-intelligence/suppliers/' + supplierId + '/integration'),

  syncSupplierData: (supplierId: string) =>
    apiPost<{ success: boolean; synced_at: string; records_synced: number }>('/private/supplier-intelligence/suppliers/' + supplierId + '/sync', {}),
};