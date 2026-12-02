/**
 * Auto Replenishment API Client
 * Comprehensive API for auto replenishment, demand forecasting, and supplier management
 * Enhanced with supply chain intelligence and advanced analytics
 */

import { apiGet, apiPost, apiPut, apiPatch, apiDelete } from '../api';
import {
  ReorderPoint,
  AutoPurchaseOrder,
  SupplierRanking,
  SupplierRiskAssessment,
  ReplenishmentSuggestion,
  DemandForecastInput,
  DemandForecastResult,
  ReplenishmentDashboard,
  ReplenishmentPolicy,
  BulkReorderPointUpdate,
  ProcurementIntelligence,
  DemandSupplyGap,
  CreateReorderPointDto,
  CreateAutoPoDto,
  UpsertSupplierRankingDto,
  ZoneReplenishmentQuery,
  ReplenishmentAnalysis,
  SupplierPerformanceMetrics,
} from './types';

export const autoReplenishmentApi = {
  // ==================== REORDER POINTS ====================

  listReorderPoints: (filters?: {
    itemId?: string;
    isActive?: boolean;
  }): Promise<ReorderPoint[]> =>
    apiGet<ReorderPoint[]>('/private/auto-replenishment/reorder-points', filters),

  getReorderPoint: (id: string): Promise<ReorderPoint> =>
    apiGet<ReorderPoint>(`/private/auto-replenishment/reorder-points/${id}`),

  createReorderPoint: (data: CreateReorderPointDto): Promise<ReorderPoint> =>
    apiPost<ReorderPoint>('/private/auto-replenishment/reorder-points', data),

  updateReorderPoint: (id: string, data: Partial<ReorderPoint>): Promise<ReorderPoint> =>
    apiPatch<ReorderPoint>(`/private/auto-replenishment/reorder-points/${id}`, data),

  deleteReorderPoint: (id: string): Promise<ReorderPoint> =>
    apiDelete<ReorderPoint>(`/private/auto-replenishment/reorder-points/${id}`),

  bulkCreateReorderPoints: (data: {
    items: Array<Omit<CreateReorderPointDto, 'is_active'> & { is_active?: boolean }>;
  }): Promise<ReorderPoint[]> =>
    apiPost<ReorderPoint[]>('/private/auto-replenishment/reorder-points/bulk', data),

  // ==================== BULK UPDATE REORDER POINTS ====================

  bulkUpdateReorderPoints: (updates: BulkReorderPointUpdate[]): Promise<{ updated: number; errors: string[] }> =>
    apiPost<{ updated: number; errors: string[] }>('/private/auto-replenishment/reorder-points/bulk-update', { updates }),

  // ==================== AUTO PURCHASE ORDERS ====================

  listAutoPos: (filters?: {
    status?: string;
    supplierId?: string;
  }): Promise<AutoPurchaseOrder[]> =>
    apiGet<AutoPurchaseOrder[]>('/private/auto-replenishment/auto-purchase-orders', filters),

  getAutoPo: (id: string): Promise<AutoPurchaseOrder> =>
    apiGet<AutoPurchaseOrder>(`/private/auto-replenishment/auto-purchase-orders/${id}`),

  createAutoPo: (data: CreateAutoPoDto): Promise<AutoPurchaseOrder> =>
    apiPost<AutoPurchaseOrder>('/private/auto-replenishment/auto-purchase-orders', data),

  approveAutoPo: (id: string, data: { approver_id: string; notes?: string }): Promise<AutoPurchaseOrder> =>
    apiPost<AutoPurchaseOrder>(`/private/auto-replenishment/auto-purchase-orders/${id}/approve`, data),

  rejectAutoPo: (
    id: string,
    data: { reason: string; approver_id?: string },
  ): Promise<AutoPurchaseOrder> =>
    apiPost<AutoPurchaseOrder>(`/private/auto-replenishment/auto-purchase-orders/${id}/reject`, data),

  cancelAutoPo: (id: string): Promise<AutoPurchaseOrder> =>
    apiPost<AutoPurchaseOrder>(`/private/auto-replenishment/auto-purchase-orders/${id}/cancel`, {}),

  // ==================== SUPPLIER RANKINGS ====================

  listSupplierRankings: (filters?: {
    ranking?: string;
    minScore?: number;
    maxScore?: number;
  }): Promise<SupplierRanking[]> =>
    apiGet<SupplierRanking[]>('/private/auto-replenishment/supplier-rankings', filters),

  getSupplierRanking: (supplierId: string): Promise<SupplierRanking> =>
    apiGet<SupplierRanking>(`/private/auto-replenishment/supplier-rankings/${supplierId}`),

  upsertSupplierRanking: (data: UpsertSupplierRankingDto): Promise<SupplierRanking> =>
    apiPost<SupplierRanking>('/private/auto-replenishment/supplier-rankings', data),

  deleteSupplierRanking: (supplierId: string): Promise<SupplierRanking> =>
    apiDelete<SupplierRanking>(`/private/auto-replenishment/supplier-rankings/${supplierId}`),

  // ==================== SUPPLY CHAIN RISKS ====================

  getSupplierRisks: (filters?: {
    days?: number;
    supplierId?: string;
  }): Promise<SupplierRiskAssessment[]> =>
    apiGet<SupplierRiskAssessment[]>('/private/auto-replenishment/supplier-risks', filters),

  analyzeSupplierRisks: (days?: number): Promise<SupplierRiskAssessment[]> =>
    apiGet<SupplierRiskAssessment[]>('/private/auto-replenishment/supplier-risks', { days }),

  // ==================== DEMAND-SUPPLY GAP ANALYSIS ====================

  getDemandSupplyGap: (filters?: {
    fromDate?: string;
    toDate?: string;
    days?: number;
  }): Promise<DemandSupplyGap[]> =>
    apiGet<DemandSupplyGap[]>('/private/auto-replenishment/demand-supply-gap', filters),

  analyzeDemandSupplyGap: (): Promise<DemandSupplyGap[]> =>
    apiGet<DemandSupplyGap[]>('/private/auto-replenishment/demand-supply-gap'),

  // ==================== PROCUREMENT INTELLIGENCE ====================

  getProcurementIntelligence: (filters?: {
    days?: number;
  }): Promise<ProcurementIntelligence> =>
    apiGet<ProcurementIntelligence>('/private/auto-replenishment/procurement-intelligence', filters),

  getProcurementInsights: (): Promise<ProcurementIntelligence> =>
    apiGet<ProcurementIntelligence>('/private/auto-replenishment/procurement-intelligence', { days: 90 }),

  // ==================== REPLENISHMENT ANALYSIS ====================

  getReplenishmentAnalysis: (itemId: string): Promise<ReplenishmentAnalysis> =>
    apiGet<ReplenishmentAnalysis>(`/private/auto-replenishment/replenishment-analysis/${itemId}`),

  analyzeItem: (itemId: string): Promise<ReplenishmentAnalysis> =>
    apiGet<ReplenishmentAnalysis>(`/private/auto-replenishment/replenishment-analysis/${itemId}`),

  // ==================== REPLENISHMENT SUGGESTIONS ====================

  getReplenishmentSuggestions: (filters?: {
    urgency?: 'high' | 'medium' | 'low';
    minDaysOfSupply?: number;
    itemId?: string;
  }): Promise<ReplenishmentSuggestion[]> =>
    apiGet<ReplenishmentSuggestion[]>('/private/auto-replenishment/replenishment-suggestions', filters),

  // ==================== DEMAND FORECASTING ====================

  getDemandForecast: (data: DemandForecastInput): Promise<DemandForecastResult> =>
    apiPost<DemandForecastResult>('/private/auto-replenishment/demand-forecast', data),

  getBulkDemandForecasts: (data: {
    item_ids: string[];
    horizon_months?: number;
  }): Promise<DemandForecastResult[]> =>
    apiPost<DemandForecastResult[]>('/private/auto-replenishment/demand-forecasts/bulk', data),

  // ==================== DASHBOARD ====================

  getReplenishmentDashboard: (): Promise<ReplenishmentDashboard> =>
    apiGet<ReplenishmentDashboard>('/private/auto-replenishment/dashboard'),

  getDashboard: (): Promise<ReplenishmentDashboard> =>
    apiGet<ReplenishmentDashboard>('/private/auto-replenishment/dashboard'),

  // ==================== POLICY ====================

  getReplenishmentPolicy: (): Promise<ReplenishmentPolicy> =>
    apiGet<ReplenishmentPolicy>('/private/auto-replenishment/policy'),

  updateReplenishmentPolicy: (data: Partial<ReplenishmentPolicy>): Promise<ReplenishmentPolicy> =>
    apiPatch<ReplenishmentPolicy>('/private/auto-replenishment/policy', data),

  // ==================== AUTOMATION ====================

  runAutoReplenishment: (): Promise<{ success: boolean; processed: number }> =>
    apiPost<{ success: boolean; processed: number }>('/private/auto-replenishment/run', {}),

  startAutoReplenishment: (): Promise<{ success: boolean; processed: number }> =>
    apiPost<{ success: boolean; processed: number }>('/private/auto-replenishment/run', {}),

  getReplenishmentHistory: (filters?: {
    days?: number;
  }): Promise<any[]> =>
    apiGet<any[]>('/private/auto-replenishment/history', filters),

  // ==================== ZONE REPLenishment ====================

  getZoneReplenishmentNeeds: (warehouseId: string, filters?: ZoneReplenishmentQuery): Promise<any[]> =>
    apiGet(`/private/warehouse-management/warehouses/${warehouseId}/replenishment-needs`, filters),

  // ==================== SUPPLIER PERFORMANCE ====================

  getSupplierPerformance: (supplierId: string): Promise<SupplierPerformanceMetrics> =>
    apiGet<SupplierPerformanceMetrics>(`/private/suppliers/${supplierId}/performance`),

  listSupplierPerformance: (): Promise<SupplierPerformanceMetrics[]> =>
    apiGet<SupplierPerformanceMetrics[]>('/private/auto-replenishment/supplier-performance'),
};

// Export all types
export * from './types';
// Additional exports
export type {
  ReorderPoint as ReorderPointType,
  AutoPurchaseOrder as AutoPurchaseOrderType,
  SupplierRanking as SupplierRankingType,
  SupplierRiskAssessment as SupplierRiskAssessmentType,
  ReplenishmentSuggestion as ReplenishmentSuggestionType,
  DemandForecastResult as DemandForecastResultType,
  ReplenishmentDashboard as ReplenishmentDashboardType,
  ReplenishmentPolicy as ReplenishmentPolicyType,
  ProcurementIntelligence as ProcurementIntelligenceType,
  DemandSupplyGap as DemandSupplyGapType,
  ReplenishmentAnalysis as ReplenishmentAnalysisType,
};