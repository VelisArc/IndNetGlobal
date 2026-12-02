/**
 * Auto Replenishment API Client
 * Comprehensive API for auto replenishment, demand forecasting, and supplier management
 * Enhanced with supply chain intelligence and advanced analytics
 */

import { apiGet, apiPost, apiPatch, apiDelete } from './api';
import {
  ReorderPoint,
  AutoPurchaseOrder,
  SupplierRanking,
  ReplenishmentSuggestion,
  CreateReorderPointDto,
  CreateAutoPoDto,
  UpsertSupplierRankingDto,
  DemandForecastInput,
  DemandForecastResult,
  ReplenishmentDashboard,
  ReplenishmentPolicy,
  BulkReorderPointUpdate,
  ProcurementIntelligence,
  DemandSupplyGap,
  SupplierRiskAssessment,
  ReplenishmentAnalysis,
  ZoneReplenishmentQuery,
} from './auto-replenishment/types';

export const autoReplenishmentApi = {
  // ==================== REORDER POINTS ====================

  listReorderPoints: (filters?: { itemId?: string; isActive?: boolean }) => 
    apiGet<ReorderPoint[]>('/private/auto-replenishment/reorder-points', filters),

  createReorderPoint: (data: CreateReorderPointDto) => 
    apiPost<ReorderPoint>('/private/auto-replenishment/reorder-points', data),

  updateReorderPoint: (id: string, data: Partial<ReorderPoint>) => 
    apiPatch<ReorderPoint>(`/private/auto-replenishment/reorder-points/${id}`, data),

  deleteReorderPoint: (id: string) => 
    apiDelete<ReorderPoint>(`/private/auto-replenishment/reorder-points/${id}`),

  getReorderPoint: (id: string) => 
    apiGet<ReorderPoint>(`/private/auto-replenishment/reorder-points/${id}`),

  bulkCreateReorderPoints: (items: CreateReorderPointDto[]) => 
    apiPost<ReorderPoint[]>('/private/auto-replenishment/reorder-points/bulk', { items }),

  bulkUpdateReorderPoints: (updates: BulkReorderPointUpdate[]) => 
    apiPost<{ updated: number; errors: string[] }>('/private/auto-replenishment/reorder-points/bulk-update', { updates }),

  // ==================== AUTO PURCHASE ORDERS ====================

  listAutoPos: (filters?: { status?: string; supplierId?: string }) => 
    apiGet<AutoPurchaseOrder[]>('/private/auto-replenishment/auto-purchase-orders', filters),

  createAutoPo: (data: CreateAutoPoDto) => 
    apiPost<AutoPurchaseOrder>('/private/auto-replenishment/auto-purchase-orders', data),

  approveAutoPo: (id: string, approverId: string, notes?: string) => 
    apiPost<AutoPurchaseOrder>(`/private/auto-replenishment/auto-purchase-orders/${id}/approve`, { approverId, notes }),

  rejectAutoPo: (id: string, reason: string) => 
    apiPost<AutoPurchaseOrder>(`/private/auto-replenishment/auto-purchase-orders/${id}/reject`, { reason }),

  cancelAutoPo: (id: string, reason?: string) => 
    apiPost<AutoPurchaseOrder>(`/private/auto-replenishment/auto-purchase-orders/${id}/cancel`, { reason }),

  getAutoPo: (id: string) => 
    apiGet<AutoPurchaseOrder>(`/private/auto-replenishment/auto-purchase-orders/${id}`),

  // ==================== SUPPLIER RANKINGS ====================

  listSupplierRankings: (filters?: { ranking?: string; minScore?: number; maxScore?: number }) => 
    apiGet<SupplierRanking[]>('/private/auto-replenishment/supplier-rankings', filters),

  upsertSupplierRanking: (data: UpsertSupplierRankingDto) => 
    apiPost<SupplierRanking>('/private/auto-replenishment/supplier-rankings', data),

  deleteSupplierRanking: (supplierId: string) => 
    apiDelete<SupplierRanking>(`/private/auto-replenishment/supplier-rankings/${supplierId}`),

  getSupplierRanking: (supplierId: string) => 
    apiGet<SupplierRanking>(`/private/auto-replenishment/supplier-rankings/${supplierId}`),

  // ==================== REPLENISHMENT SUGGESTIONS ====================

  replenishmentSuggestions: (filters?: { 
    urgency?: 'high' | 'medium' | 'low'; 
    minDaysOfSupply?: number;
    itemId?: string;
  }) => apiGet<ReplenishmentSuggestion[]>('/private/auto-replenishment/replenishment-suggestions', filters),

  // ==================== DEMAND FORECASTING ====================

  getDemandForecast: (data: DemandForecastInput) => 
    apiPost<DemandForecastResult>('/private/auto-replenishment/demand-forecast', data),

  getBulkDemandForecasts: (itemIds: string[], horizonMonths?: number) => 
    apiPost<Array<DemandForecastResult>>('/private/auto-replenishment/demand-forecasts/bulk', { 
      item_ids: itemIds, 
      horizon_months: horizonMonths 
    }),

  getReplenishmentAnalysis: (itemId: string) => 
    apiGet<ReplenishmentAnalysis>(`/private/auto-replenishment/replenishment-analysis/${itemId}`),

  // ==================== DASHBOARD ====================

  getReplenishmentDashboard: () => 
    apiGet<ReplenishmentDashboard>('/private/auto-replenishment/dashboard'),

  // ==================== POLICY ====================

  getReplenishmentPolicy: () => 
    apiGet<ReplenishmentPolicy>('/private/auto-replenishment/policy'),

  updateReplenishmentPolicy: (data: Partial<ReplenishmentPolicy>) => 
    apiPatch<ReplenishmentPolicy>('/private/auto-replenishment/policy', data),

  // ==================== SUPPLY CHAIN RISKS ====================

  getSupplierRisks: (days?: number, supplierId?: string) => 
    apiGet<SupplierRiskAssessment[]>('/private/auto-replenishment/supplier-risks', { 
      days: days || 30, 
      supplierId 
    }),

  getDemandSupplyGap: (fromDate?: string, toDate?: string) => 
    apiGet<DemandSupplyGap[]>('/private/auto-replenishment/demand-supply-gap', {
      fromDate: fromDate || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(),
      toDate: toDate || new Date().toISOString(),
    }),

  // ==================== PROCUREMENT INTELLIGENCE ====================

  getProcurementIntelligence: (days?: number) => 
    apiGet<ProcurementIntelligence>('/private/auto-replenishment/procurement-intelligence', {
      days: days || 90
    }),

  // ==================== AUTOMATION ====================

  runAutoReplenishment: () => 
    apiPost<{ success: boolean; processed: number }>('/private/auto-replenishment/run', {}),

  getReplenishmentHistory: (days?: number) => 
    apiGet<any[]>('/private/auto-replenishment/history', { days: days || 30 }),
};