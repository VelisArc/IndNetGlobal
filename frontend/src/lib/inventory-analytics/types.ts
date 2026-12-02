/**
 * Inventory Analytics Type Definitions
 * Comprehensive types for inventory valuation, ABC analysis, stock aging, and more
 * Built as part of the Massive Ecosystem Expansion Cycle 2026-12
 */

// ==================== INVENTORY VALUATION ====================

export interface ValuationReport {
  warehouseId: string;
  period: string;
  totalValue: number;
  currency: string;
  method: 'FIFO' | 'LIFO' | 'WAC' | 'standard';
  byCategory: Array<{
    category: string;
    value: number;
    quantity: number;
    costPerUnit: number;
  }>;
  byStatus: Array<{
    status: string;
    value: number;
    quantity: number;
    percentage: number;
  }>;
  topValuableItems: Array<{
    itemId: string;
    sku: string;
    name: string;
    value: number;
    quantity: number;
    location?: string;
  }>;
  adjustments: Array<{
    id: string;
    date: string;
    type: string;
    quantity: number;
    cost: number;
    reason: string;
  }>;
  generatedAt: string;
}

export interface InventoryValuationParams {
  warehouseId: string;
  method?: 'FIFO' | 'LIFO' | 'WAC' | 'standard';
  fromDate?: string;
  toDate?: string;
  includeAdjustments?: boolean;
  topN?: number;
}

// ==================== ABC ANALYSIS ====================

export interface ABCAnalysisItem {
  itemId: string;
  sku: string;
  name: string;
  totalValue: number;
  annualUsageValue: number;
  annualUsageQuantity: number;
  abcClass: 'A' | 'B' | 'C';
  percentile: number;
  recommendedAction: 'review_tier_1' | 'review_tier_2' | 'review_tier_3' | 'monitor_monthly';
}

export interface ABCAnalysisResult {
  warehouseId: string;
  analysisDate: string;
  period: 'annual' | 'semiannual' | 'quarterly' | 'monthly';
  methodology: 'pareto' | 'value_based' | 'usage_based';
  items: ABCAnalysisItem[];
  summary: {
    aClass: { itemCount: number; totalValue: number; percentage: number };
    bClass: { itemCount: number; totalValue: number; percentage: number };
    cClass: { itemCount: number; totalValue: number; percentage: number };
    totalItems: number;
    totalValue: number;
  };
  recommendations: Array<{
    priority: 'high' | 'medium' | 'low';
    action: string;
    items: string[];
  }>;
}

// ==================== STOCK AGING ====================

export interface StockAgingItem {
  itemId: string;
  sku: string;
  name: string;
  lotNumber?: string;
  serialNumber?: string;
  currentQuantity: number;
  unitCost: number;
  totalValue: number;
  oldestExpiryDate?: string;
  daysSinceReceived: number;
  agingBucket: '0-30' | '31-60' | '61-90' | '91-180' | '180+';
  ageInDays: number;
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  recommendedAction: 'continue_monitoring' | 'first_in_first_out' | 'promote' | 'write_off' | 'dispose';
}

export interface StockAgingReport {
  warehouseId: string;
  reportDate: string;
  buckets: {
    '0-30': { count: number; value: number; percentage: number };
    '31-60': { count: number; value: number; percentage: number };
    '61-90': { count: number; value: number; percentage: number };
    '91-180': { count: number; value: number; percentage: number };
    '180+': { count: number; value: number; percentage: number };
  };
  totalItems: number;
  totalValue: number;
  expiringSoon: StockAgingItem[];
  overStocked: StockAgingItem[];
  negativeCycles: number;
  recommendations: Array<{
    category: 'aging' | 'overstock' | 'stockout';
    priority: 'high' | 'medium' | 'low';
    count: number;
    suggestedAction: string;
  }>;
}

// ==================== INVENTORY TURNOVER ====================

export interface InventoryTurnoverItem {
  itemId: string;
  sku: string;
  name: string;
  category: string;
  averageInventory: number;
  costOfGoodsSold: number;
  inventoryTurnover: number;
  daysOfSupply: number;
  turnoverRating: 'excellent' | 'good' | 'average' | 'poor' | 'critical';
  trend: 'improving' | 'stable' | 'declining';
  benchmark: number;
}

export interface InventoryTurnoverReport {
  warehouseId: string;
  period: string;
  summary: {
    averageTurnover: number;
    itemsTurnedOver: number;
    itemsNotTurnedOver: number;
    averageDaysOfSupply: number;
    daysOnHand: number;
  };
  byCategory: Array<{
    category: string;
    items: number;
    averageTurnover: number;
    totalValue: number;
  }>;
  ranking: Array<{
    position: number;
    itemId: string;
    sku: string;
    name: string;
    turnover: number;
    daysOfSupply: number;
    performance: 'above_benchmark' | 'at_benchmark' | 'below_benchmark';
  }>;
  items: InventoryTurnoverItem[];
}

// ==================== TRANSFER ORDERS ====================

export interface TransferOrder {
  id: string;
  transferNumber: string;
  fromWarehouseId: string;
  toWarehouseId: string;
  status: 'draft' | 'approved' | 'in_transit' | 'received' | 'cancelled' | 'rejected';
  created_at: string;
  approved_at?: string;
  received_at?: string;
  created_by_id: string;
  items: Array<{
    itemId: string;
    sku: string;
    name: string;
    quantity: number;
    uom: string;
    unitCost: number;
    totalCost: number;
  }>;
  totalQuantity: number;
  totalValue: number;
  estimatedTransitDays: number;
  actualTransitDays?: number;
  notes?: string;
}

export interface CreateTransferOrderParams {
  fromWarehouseId: string;
  toWarehouseId: string;
  items: Array<{
    productId: string;
    quantity: number;
    uom: string;
    reason?: string;
  }>;
  notes?: string;
}

// ==================== LOT TRACKING ====================

export interface LotInfo {
  lotNumber: string;
  productId: string;
  sku: string;
  quantity: number;
  receivedDate: string;
  expiryDate?: string;
  manufactureDate?: string;
  supplier?: string;
  location?: string;
  status: 'available' | 'allocated' | 'reserved' | 'quarantine' | 'expired' | 'damaged';
  batch?: string;
  certification?: string;
  countryOfOrigin?: string;
}

export interface ExpiringLotsParams {
  warehouseId: string;
  daysThreshold?: number;
  status?: string;
  limit?: number;
}

// ==================== STOCK ALERTS ====================

export type StockAlertType = 'stockout' | 'low_stock' | 'overstock' | 'expiring_soon' | 'quality_issue' | 'long_term_location';

export interface StockAlert {
  id: string;
  itemId: string;
  sku: string;
  name: string;
  alertType: StockAlertType;
  currentStock: number;
  reorderPoint?: number;
  safetyStock?: number;
  location?: string;
  lotNumber?: string;
  expiryDate?: string;
  priority: 'critical' | 'high' | 'medium' | 'low';
  createdAt: string;
  resolvedAt?: string;
  resolutionNotes?: string;
  recommendedAction: string;
}

export interface StockAlertsResponse {
  warehouseId: string;
  alerts: StockAlert[];
  summary: {
    totalAlerts: number;
    byType: Record<StockAlertType, number>;
    byPriority: Record<'critical' | 'high' | 'medium' | 'low', number>;
    oldestAlert: string;
    newestAlert: string;
  };
  generatedAt: string;
}

// ==================== ADVANCED WALKTHROUGH ANALYTICS ====================

export interface WarehouseAnalytics {
  warehouse: {
    id: string;
    code: string;
    name: string;
    type: string;
    status: string;
  };
  inventory: {
    total_items: number;
    total_quantity: number;
    total_value: number;
    by_status: Record<string, number>;
    by_category: Record<string, number>;
    expired_items: number;
    damaged_items: number;
  };
  movements: {
    total_movements: number;
    inbound_count: number;
    outbound_count: number;
    inbound_qty: number;
    outbound_qty: number;
    by_type: Record<string, number>;
    average_dwell_hours: number;
  };
  kpis: Array<{
    date: string;
    receiving: {
      volume: number;
      lines: number;
      receipts_processed: number;
      avg_receiving_time_minutes: number;
      dock_utilization_pct: number;
      damage_rate_pct: number;
      accuracy_rate_pct: number;
    };
    picking: {
      orders_picked: number;
      lines_picked: number;
      units_picked: number;
      avg_lines_per_order: number;
      pick_accuracy_pct: number;
      travel_per_pick_meters: number;
      picks_per_hour: number;
    };
    shipping: {
      orders_shipped: number;
      on_time_shipments: number;
      late_shipments: number;
      avg_shipping_time_minutes: number;
      carrier_compliance_pct: number;
    };
    overall: {
      order_accuracy_pct: number;
      on_time_shipping_pct: number;
      perfect_order_pct: number;
      inventory_turns: number;
    };
  }>;
  lastUpdated: string;
}

export interface ZoneReplenishmentNeed {
  zone_id: string;
  zone_name: string;
  zone_type: string;
  items_needing_replenishment: Array<{
    item_id: string;
    sku: string;
    name: string;
    current_stock: number;
    safety_stock: number;
    min_threshold: number;
    suggested_quantity: number;
    urgency: 'critical' | 'high' | 'medium' | 'low';
  }>;
  total_items: number;
  total_gap: number;
  capacity_utilization: number;
}

// ==================== EQUIPMENT UTILIZATION ====================

export interface EquipmentUtilization {
  equipment: Array<{
    id: string;
    code: string;
    name: string;
    type: string;
    status: string;
    utilization_rate: number;
    hours_operated: number;
    distance_traveled: number;
    last_heartbeat: string;
    maintenance_due?: string;
  }>;
  summary: {
    total_equipment: number;
    avg_utilization: number;
    by_type: Record<string, { count: number; avg_utilization: number }>;
    maintenance_overdue: number;
  };
}

// ==================== LABOR PRODUCTIVITY ====================

export interface LaborProductivity {
  warehouse_id: string;
  date: string;
  shifts: Array<{
    start_time: string;
    end_time: string;
    break_duration: number;
    total_hours: number;
  }>;
  productivity: {
    tasks_per_hour: number;
    lines_per_hour: number;
    picks_per_hour: number;
    avg_task_time_minutes: number;
  };
  quality: {
    defect_rate: number;
    rework_rate: number;
    first_pass_yield: number;
  };
  safety: {
    incidents: number;
    near_misses: number;
  };
  overtime: number;
  productivity_trend: 'improving' | 'declining' | 'stable';
  recommendations: string[];
}

// ==================== INVENTORY VALUATION METHODS ====================

export interface ValuationMethod {
  method: 'FIFO' | 'LIFO' | 'WAC' | 'standard';
  total_value: number;
  items_count: number;
  avg_unit_cost: number;
  inventory_by_date: Array<{
    date: string;
    value: number;
  }>;
}

// ==================== PUTAWAY OPTIMIZATION ====================

export interface PutawayOptimizationRequest {
  warehouse_id: string;
  items: Array<{
    inventory_id: string;
    quantity: number;
    priority?: 'high' | 'medium' | 'low';
    requires_cold?: boolean;
    hazmat_allowed?: boolean;
  }>;
  algorithm: 'nearest' | 'cluster' | 'zone' | 'hybrid';
  constraints?: {
    max_putaway_distance?: number;
    batch_size?: number;
    zone_preferences?: string[];
  };
}

export interface PutawayOptimizationResult {
  assignments: Array<{
    inventory_id: string;
    location_id: string;
    location_name: string;
    algorithm_score: number;
    distance_from_dock: number;
  }>;
  total_items: number;
  total_distance: number;
  recommended_algorithm: string;
  estimated_time_saved: number;
}

// ==================== SAFETY STOCK CALCULATION ====================

export interface SafetyStockInput {
  item_id: string;
  lead_time_days: number;
  service_level: number;
  lookback_periods: number;
  seasonal_adjustment?: number;
}

export interface SafetyStockResult {
  item_id: string;
  statistical_safety_stock: number;
  minimum_safety_stock: number;
  recommended_safety_stock: number;
  z_score: number;
  lead_time_variance: number;
  demand_variability: number;
  fill_rate: number;
}

// ==================== WAVE MANAGEMENT ====================

export interface Wave {
  id: string;
  wave_number: string;
  warehouse_id: string;
  name?: string;
  criteria: Record<string, any>;
  status: 'planned' | 'released' | 'executing' | 'completed' | 'cancelled';
  created_by?: string;
  created_at?: string;
  released_at?: string;
  completed_at?: string;
  cancelled_at?: string;
  cancellation_reason?: string;
}

export interface WaveExecutionResult {
  wave_id: string;
  tasks_created: number;
  items_picked: number;
  estimated_completion_time: string;
  bottlenecks: Array<{
    location_id: string;
    reason: string;
    recommended_action: string;
  }>;
}

// ==================== EQUIPMENT MAINTENANCE ====================

export interface EquipmentMaintenance {
  equipment_id: string;
  maintenance_type: 'preventive' | 'corrective' | 'predictive';
  scheduled_date: string;
  technician?: string;
  status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled';
  notes?: string;
  parts_required?: Array<{
    part_number: string;
    quantity: number;
  }>;
  hours_since_last_maintenance: number;
  next_maintenance_due: string;
  alerts: Array<{
    type: 'overdue' | 'due_soon' | 'completed';
    message: string;
    created_at: string;
  }>;
}

// ==================== DIGITAL TWIN SIMULATION ====================

export interface WarehouseSimulationInput {
  warehouse_id: string;
  changes: Array<{
    type: 'add_location' | 'remove_location' | 'move_inventory' | 'change_capacity' | 'adjust_zone';
    data: Record<string, any>;
  }>;
  duration_hours?: number;
  iterations?: number;
}

export interface WarehouseSimulationResult {
  before: {
    capacity_utilization: number;
    avg_pick_distance: number;
    processing_time: number;
  };
  after: {
    capacity_utilization: number;
    avg_pick_distance: number;
    processing_time: number;
  };
  impact: {
    capacity_change: number;
    efficiency_improvement: number;
    cost_impact: number;
    risk_assessment: Array<{
      area: string;
      impact: 'low' | 'medium' | 'high';
      recommendation: string;
    }>;
  };
  simulation_id: string;
  generated_at: string;
}