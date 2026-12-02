/**
 * Inventory Analytics API Client
 * Comprehensive API for inventory valuation, ABC analysis, stock aging, turnover, and alerts
 * Built as part of the Massive Ecosystem Expansion Cycle 2026-12
 */

import { apiGet, apiPost, apiQuery } from '../api';
import {
  ValuationReport,
  InventoryValuationParams,
  ABCAnalysisResult,
  StockAgingReport,
  InventoryTurnoverReport,
  TransferOrder,
  CreateTransferOrderParams,
  LotInfo,
  ExpiringLotsParams,
  StockAlert,
  StockAlertsResponse,
  WarehouseAnalytics,
  ZoneReplenishmentNeed,
  EquipmentUtilization,
  LaborProductivity,
  ValuationMethod,
  PutawayOptimizationRequest,
  PutawayOptimizationResult,
  SafetyStockInput,
  SafetyStockResult,
  Wave,
  WaveExecutionResult,
  EquipmentMaintenance,
  WarehouseSimulationInput,
  WarehouseSimulationResult,
} from './types';

export const inventoryAnalyticsApi = {
  // ==================== INVENTORY VALUATION ====================

  getValuationReport: (params: InventoryValuationParams): Promise<ValuationReport> =>
    apiPost<ValuationReport>('/private/warehouse-management/warehouses/' + params.warehouseId + '/inventory/valuation', {
      method: params.method,
      fromDate: params.fromDate,
      toDate: params.toDate,
      includeAdjustments: params.includeAdjustments,
      topN: params.topN,
    }),

  getValuation: (warehouseId: string, method?: 'FIFO' | 'LIFO' | 'WAC' | 'standard'): Promise<ValuationReport> =>
    apiGet<ValuationReport>(`/private/warehouse-management/warehouses/${warehouseId}/inventory/valuation`, { method }),

  // ==================== ABC ANALYSIS ====================

  getABCAnalysis: (warehouseId: string, params?: {
    period?: 'annual' | 'semiannual' | 'quarterly' | 'monthly';
    methodology?: 'pareto' | 'value_based' | 'usage_based';
  }): Promise<ABCAnalysisResult> =>
    apiGet<ABCAnalysisResult>(`/private/warehouse-management/warehouses/${warehouseId}/analytics/abc-analysis`, params),

  performABCAnalysis: (warehouseId: string, params?: { fromDate?: string; toDate?: string }): Promise<ABCAnalysisResult> =>
    apiPost<ABCAnalysisResult>(`/private/warehouse-management/warehouses/${warehouseId}/abc-analysis`, params),

  // ==================== STOCK AGING ====================

  getStockAgingReport: (warehouseId: string, params?: ExpiringLotsParams): Promise<StockAgingReport> =>
    apiGet<StockAgingReport>(`/private/warehouse-management/warehouses/${warehouseId}/analytics/stock-aging`, {
      daysThreshold: params?.daysThreshold,
      status: params?.status,
      limit: params?.limit,
    }),

  getStockAging: (warehouseId: string): Promise<StockAgingReport> =>
    apiGet<StockAgingReport>(`/private/warehouse-management/warehouses/${warehouseId}/stock-aging`),

  // ==================== INVENTORY TURNOVER ====================

  getInventoryTurnover: (warehouseId: string, params?: {
    fromDate?: string;
    toDate?: string;
    category?: string;
  }): Promise<InventoryTurnoverReport> =>
    apiGet<InventoryTurnoverReport>(`/private/warehouse-management/warehouses/${warehouseId}/analytics/turnover`, params),

  getTurnoverAnalysis: (warehouseId: string): Promise<InventoryTurnoverReport> =>
    apiGet<InventoryTurnoverReport>(`/private/warehouse-management/warehouses/${warehouseId}/inventory-turnover`),

  // ==================== TRANSFER ORDERS ====================

  listTransferOrders: (warehouseId: string, filters?: {
    status?: string;
    fromDate?: string;
    toDate?: string;
  }): Promise<TransferOrder[]> =>
    apiGet<TransferOrder[]>(`/private/warehouse-management/warehouses/${warehouseId}/transfers`, filters),

  createTransferOrder: (params: CreateTransferOrderParams): Promise<TransferOrder> =>
    apiPost<TransferOrder>('/private/warehouse-management/inventory/transfer-orders', params),

  receiveTransferOrder: (transferId: string, data?: { receivedDate?: string; notes?: string; items?: Array<{
    id: string;
    receivedQuantity: number;
    qualityIssues?: string;
  }>}): Promise<TransferOrder> =>
    apiPost<TransferOrder>(`/private/warehouse-management/inventory/transfer-orders/${transferId}/receive`, data || {}),

  cancelTransferOrder: (transferId: string, reason?: string): Promise<TransferOrder> =>
    apiPost<TransferOrder>(`/private/warehouse-management/inventory/transfer-orders/${transferId}/cancel`, { reason }),

  // ==================== LOT TRACKING ====================

  listAllLots: (warehouseId: string, filters?: {
    productId?: string;
    lotNumber?: string;
    fromDate?: string;
    toDate?: string;
  }): Promise<LotInfo[]> =>
    apiGet<LotInfo[]>(`/private/warehouse-management/warehouses/${warehouseId}/lots`, filters),

  getExpiringLots: (params: ExpiringLotsParams): Promise<LotInfo[]> =>
    apiGet<LotInfo[]>(`/private/warehouse-management/warehouses/${params.warehouseId}/lots/expiring`, {
      daysThreshold: params.daysThreshold,
      limit: params.limit,
    }),

  // ==================== STOCK ALERTS ====================

  getStockAlerts: (warehouseId: string, filters?: {
    alertType?: string;
    priority?: string;
    productId?: string;
    unresolvedOnly?: boolean;
  }): Promise<StockAlertsResponse> =>
    apiGet<StockAlertsResponse>(`/private/warehouse-management/warehouses/${warehouseId}/alerts`, filters),

  resolveStockAlert: (alertId: string, resolutionNotes: string): Promise<StockAlert> =>
    apiPost<StockAlert>(`/private/warehouse-management/alerts/${alertId}/resolve`, { resolutionNotes }),

  dismissStockAlert: (alertId: string, reason?: string): Promise<StockAlert> =>
    apiPost<StockAlert>(`/private/warehouse-management/alerts/${alertId}/dismiss`, { reason }),

  // ==================== BULK OPERATIONS ====================

  bulkUpdateOnHand: (data: {
    updates: Array<{
      inventoryId: string;
      quantity: number;
      reason: string;
      referenceId?: string;
    }>;
  }): Promise<{ success: number; failures: number }> =>
    apiPost<{ success: number; failures: number }>('/private/warehouse-management/inventory/bulk-update', data),

  bulkInventoryAdjustment: (data: {
    warehouseId: string;
    adjustments: Array<{
      productId: string;
      adjustmentType: 'increase' | 'decrease';
      quantity: number;
      reason: string;
      locationId?: string;
    }>;
  }): Promise<{ adjusted: number; errors: string[] }> =>
    apiPost<{ adjusted: number; errors: string[] }>('/private/warehouse-management/inventory/bulk-adjust', data),

  // ==================== ADVANCED WALKTHROUGH ANALYTICS ====================

  getWarehouseAnalytics: (warehouseId: string, filters?: { fromDate?: string; toDate?: string }): Promise<WarehouseAnalytics> =>
    apiGet<WarehouseAnalytics>(`/private/warehouse-management/warehouses/${warehouseId}/analytics`, filters),

  getZoneReplenishmentNeeds: (warehouseId: string, filters?: { minStockThreshold?: number; sortBy?: string }): Promise<ZoneReplenishmentNeed[]> =>
    apiGet<ZoneReplenishmentNeed[]>(`/private/warehouse-management/warehouses/${warehouseId}/replenishment-needs`, filters),

  // ==================== EQUIPMENT UTILIZATION ====================

  getEquipmentUtilization: (warehouseId: string): Promise<EquipmentUtilization> =>
    apiGet<EquipmentUtilization>(`/private/warehouse-management/warehouses/${warehouseId}/equipment/utilization`),

  // ==================== LABOR PRODUCTIVITY ====================

  getLaborProductivity: (warehouseId: string, filters?: { fromDate?: string; toDate?: string }): Promise<LaborProductivity> =>
    apiGet<LaborProductivity>(`/private/warehouse-management/warehouses/${warehouseId}/labor/productivity`, filters),

  analyzeLaborProductivity: (warehouseId: string, filters?: { fromDate?: string; toDate?: string }): Promise<LaborProductivity> =>
    apiGet<LaborProductivity>(`/private/warehouse-management/warehouses/${warehouseId}/labor/productivity`, filters),

  // ==================== INVENTORY VALUATION ====================

  getValuationByMethod: (warehouseId: string, method: 'FIFO' | 'LIFO' | 'WAC' | 'standard'): Promise<ValuationMethod> =>
    apiGet<ValuationMethod>(`/private/warehouse-management/warehouses/${warehouseId}/inventory/valuation`, { method }),

  // ==================== PUTAWAY OPTIMIZATION ====================

  optimizePutaway: (data: PutawayOptimizationRequest): Promise<PutawayOptimizationResult> =>
    apiPost<PutawayOptimizationResult>('/private/warehouse-management/putaway/optimize', data),

  // ==================== SAFETY STOCK CALCULATION ====================

  calculateSafetyStock: (data: SafetyStockInput): Promise<SafetyStockResult> =>
    apiPost<SafetyStockResult>('/private/warehouse-management/inventory/safety-stock', data),

  // ==================== WAVE MANAGEMENT ====================

  autoScheduleWave: (data: { warehouseId: string; priority?: string[]; timeWindow?: string }): Promise<Wave> =>
    apiPost<Wave>('/private/warehouse-management/waves/auto-schedule', data),

  executeWave: (waveId: string): Promise<WaveExecutionResult> =>
    apiPost<WaveExecutionResult>(`/private/warehouse-management/waves/${waveId}/execute`, {}),

  cancelWave: (waveId: string, reason?: string): Promise<Wave> =>
    apiPost<Wave>('/private/warehouse-management/waves/cancel', { id: waveId, reason }),

  // ==================== EQUIPMENT MAINTENANCE ====================

  scheduleEquipmentMaintenance: (data: { warehouseId: string; equipmentId: string; maintenanceType: 'preventive' | 'corrective' | 'predictive' }): Promise<EquipmentMaintenance> =>
    apiPost<EquipmentMaintenance>(`/private/warehouse-management/warehouses/${data.warehouseId}/equipment/${data.equipmentId}/maintenance`, { maintenanceType: data.maintenanceType }),

  getEquipmentMaintenanceAlerts: (warehouseId: string): Promise<EquipmentMaintenance[]> =>
    apiGet<EquipmentMaintenance[]>(`/private/warehouse-management/warehouses/${warehouseId}/equipment/maintenance-alerts`),

  // ==================== DIGITAL TWIN SIMULATION ====================

  simulateWarehouseChanges: (data: WarehouseSimulationInput): Promise<WarehouseSimulationResult> =>
    apiPost<WarehouseSimulationResult>(`/private/warehouse-management/warehouses/${data.warehouse_id}/digital-twin/simulate`, { changes: data.changes }),

  // ==================== WAVE DASHBOARD ====================

  getWaveDashboard: (warehouseId: string): Promise<Wave[]> =>
    apiGet<Wave[]>(`/private/warehouse-management/warehouses/${warehouseId}/waves`),
};

// Export all types
export * from './types';