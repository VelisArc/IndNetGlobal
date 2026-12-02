/**
 * Types for Auto Replenishment Module
 * Enhanced with supply chain intelligence and advanced analytics
 */

export interface ReorderPoint {
  id: string;
  item_id: string;
  min_quantity: number;
  max_quantity: number;
  reorder_quantity: number;
  lead_time_days: number;
  preferred_supplier_id: string | null;
  is_active: boolean;
  seasonality_adjustment?: number;
  demand_forecast_months?: number;
  organization_id?: string;
  created_at: string;
  updated_at: string;
}

export interface AutoPurchaseOrder {
  id: string;
  po_number: string;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled' | 'completed' | 'partial';
  supplier_id: string | null;
  organization_id?: string;
  line_items: Array<{
    item_id: string;
    sku: string;
    name: string;
    quantity: number;
    unit_price: number;
    total_cost: number;
  }>;
  total_amount: number;
  currency: string;
  notes: string | null;
  created_by: string | null;
  expected_delivery_date?: Date;
  rejection_reason?: string;
  canceled_reason?: string;
  created_at: string;
  updated_at: string;
}

export interface SupplierRanking {
  id: string;
  organization_id?: string;
  supplier_id: string;
  ranking: string;
  quality_score: number;
  delivery_score: number;
  price_score: number;
  composite_score: number;
  last_updated?: string;
  created_at: string;
  updated_at: string;
}

export interface SupplierRiskAssessment {
  supplier_id: string;
  ranking: string;
  composite_score: number;
  risk_level: 'low' | 'medium' | 'high' | 'critical';
  risk_factors: string[];
  recommendations: string[];
}

export interface ReplenishmentSuggestion {
  reorder_point_id: string;
  item_id: string;
  min_quantity: number;
  max_quantity: number;
  reorder_quantity: number;
  lead_time_days: number;
  preferred_supplier_id: string | null;
  suggested_action: 'review' | 'auto_order' | 'skip';
  confidence_score?: number;
  seasonality_factor?: number;
  days_of_supply?: number;
  current_stock?: number;
}

export interface DemandForecastInput {
  item_id: string;
  lookback_months?: number;
  forecast_horizon_months?: number;
  include_seasonality?: boolean;
  include_trends?: boolean;
  external_factors?: Array<{
    factor: string;
    weight: number;
  }>;
}

export interface DemandForecastResult {
  item_id: string;
  forecast_dates: string[];
  forecast_quantities: number[];
  confidence_intervals: Array<{ lower: number; upper: number }>;
  seasonality_factors: number[];
  model_used: 'moving_average' | 'exponential_smoothing' | 'seasonal_decomposition' | 'arima';
  goodness_of_fit: number;
  mape?: number; // Mean Absolute Percentage Error
  bias?: number;
  external_factors?: any[];
}

export interface ReplenishmentDashboard {
  pending_reorders: number;
  pending_po_value: number;
  avg_lead_time: number;
  supply_disruptions: number;
  top_articles_missing: Array<{
    item_id: string;
    current_stock: number;
    safety_stock: number;
    days_of_supply: number;
  }>;
  forecast_accuracy?: number;
  last_replenishment_run?: string;
}

export interface ReplenishmentPolicy {
  auto_order_enabled: boolean;
  min_order_value_currency: string;
  min_order_value_amount: number;
  max_daily_orders: number;
  preferred_supplier_selection: 'highest_score' | 'lowest_price' | 'closest_delivery';
  seasonality_aware: boolean;
  forecast_horizon_months: number;
  last_managed_at?: string;
  safety_stock_enabled: boolean;
  safety_stock_factor?: number;
  min_stock_threshold?: number;
}

export interface BulkReorderPointUpdate {
  id: string;
  data: Partial<{
    min_quantity: number;
    max_quantity: number;
    reorder_quantity: number;
    lead_time_days: number;
    preferred_supplier_id: string;
    is_active: boolean;
    seasonality_adjustment: number;
    demand_forecast_months: number;
  }>;
}

export interface ProcurementIntelligence {
  period_days: number;
  total_procurement_value: number;
  total_orders: number;
  avg_order_value: number;
  top_suppliers: Array<{
    supplier_id: string;
    total_amount: number;
  }>;
  savings_opportunities: Array<{
    item_id: string;
    potential_savings: number;
    reason: string;
    recommended_action: string;
  }>;
  maverick_spending_ratio: number;
  preferred_supplier_penetration: number;
  forecast_accuracy?: number;
  category_spend?: Array<{
    category: string;
    amount: number;
    percentage: number;
  }>;
}

export interface DemandSupplyGap {
  item_id: string;
  current_stock: number;
  projected_demand: number;
  gap: number;
  gap_percentage: number;
  urgency: 'critical' | 'high' | 'normal' | 'low';
  recommended_action: string;
  safety_stock?: number;
  days_of_supply?: number;
}

export interface CreateReorderPointDto {
  item_id: string;
  min_quantity: number;
  max_quantity: number;
  reorder_quantity?: number;
  lead_time_days?: number;
  preferred_supplier_id?: string;
  is_active?: boolean;
  seasonality_adjustment?: number;
  demand_forecast_months?: number;
}

export interface CreateAutoPoDto {
  po_number: string;
  supplier_id: string;
  line_items: Array<{
    item_id: string;
    sku: string;
    name: string;
    quantity: number;
    unit_price: number;
  }>;
  currency?: string;
  notes?: string;
  expected_delivery_date?: Date;
}

export interface UpsertSupplierRankingDto {
  supplier_id: string;
  ranking?: string;
  quality_score?: number;
  delivery_score?: number;
  price_score?: number;
  composite_score?: number;
  last_quality_audit?: string;
  certifications?: string[];
  financial_score?: number;
  sustainability_score?: number;
}

// Advanced types for new functionality

export interface ZoneReplenishmentQuery {
  minStockThreshold?: number;
  sortBy?: 'proximity' | 'urgency';
  minDaysOfSupply?: number;
  excludeZones?: string[];
}

export interface ReplenishmentAnalysis {
  item_id: string;
  current_stock: number;
  forecasted_demand: number;
  safety_stock: number;
  reorder_point: number;
  suggested_order_qty: number;
  lead_time_variance: number;
  recommended_supplier: string;
  cost_impact: number;
}

export interface SupplierPerformanceMetrics {
  supplier_id: string;
  on_time_delivery_rate: number;
  quality_rate: number;
  price_competitiveness: number;
  responsiveness: number;
  total_shipments: number;
  total_value: number;
  issues_count: number;
}