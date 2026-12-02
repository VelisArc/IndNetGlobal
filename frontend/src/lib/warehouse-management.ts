/**
 * Warehouse Management API Client
 * Comprehensive API for warehouse operations, inventory, movements, waves, tasks, and analytics
 * Built as part of the Massive Ecosystem Expansion Cycle 2026-12
 */

import { apiGet, apiPost, apiPut, apiPatch, apiDelete } from './api';

// ==================== TYPE DEFINITIONS ====================

export interface Warehouse {
  id: string;
  code: string;
  name: string;
  description?: string;
  type: 'distribution_center' | 'fulfillment_center' | 'cold_storage' | 'hazmat' | 'bonded' | 'cross_dock' | 'retail' | 'manufacturing' | 'consolidation' | 'virtual';
  status: 'active' | 'inactive' | 'maintenance' | 'decommissioned';
  address: {
    line1: string;
    line2?: string;
    city: string;
    state: string;
    postal_code: string;
    country: string;
    latitude?: number;
    longitude?: number;
  };
  contact?: {
    name: string;
    phone: string;
    email: string;
    after_hours_phone?: string;
  };
  capacity?: {
    total_sqft: number;
    usable_sqft: number;
    max_pallet_positions: number;
    max_weight_lbs: number;
    clear_height_ft: number;
    dock_doors: number;
    drive_in_doors: number;
  };
  features?: {
    climate_controlled: boolean;
    temperature_range?: { min: number; max: number };
    hazmat_certified: boolean;
    automation_level: 'manual' | 'semi_automated' | 'highly_automated' | 'fully_automated';
  };
  manager_id?: string;
  created_at: string;
  updated_at: string;
}

export interface WarehouseZone {
  id: string;
  warehouse_id: string;
  code: string;
  name: string;
  description?: string;
  type: 'receiving' | 'putaway' | 'storage' | 'picking' | 'packing' | 'shipping' | 'quarantine' | 'returns' | 'value_added' | 'cold' | 'hazmat' | 'high_value' | 'bulk' | 'mezzanine';
  capacity?: {
    max_pallet_positions: number;
    max_weight_lbs: number;
    cubic_feet: number;
  };
  is_active: boolean;
  priority: number;
  created_at: string;
  updated_at: string;
}

export interface WarehouseLocation {
  id: string;
  warehouse_id: string;
  zone_id?: string;
  code: string;
  name?: string;
  type: 'floor' | 'rack' | 'shelf' | 'bin' | 'pallet' | 'case_flow' | 'push_back' | 'drive_in' | 'cantilever' | 'mezzanine' | 'automated' | 'virtual';
  is_active: boolean;
  is_pickable: boolean;
  is_replenishable: boolean;
  current_contents?: {
    product_id: string;
    quantity: number;
    uom: string;
    lot_number?: string;
    serial_numbers?: string[];
    status: string;
  };
  created_at: string;
  updated_at: string;
}

export interface WarehouseInventory {
  id: string;
  warehouse_id: string;
  location_id?: string;
  product_id: string;
  lot_number?: string;
  serial_number?: string;
  quantity_on_hand: number;
  quantity_allocated: number;
  quantity_reserved: number;
  quantity_in_transit: number;
  quantity_quarantine: number;
  quantity_damaged: number;
  uom: string;
  status: 'available' | 'allocated' | 'reserved' | 'quarantine' | 'damaged' | 'expired' | 'on_hold' | 'in_transit';
  received_date?: string;
  expiry_date?: string;
  cost?: {
    unit_cost: number;
    currency: string;
    landed_cost?: number;
    valuation_method: 'FIFO' | 'LIFO' | 'WAC' | 'standard';
  };
  created_at: string;
  updated_at: string;
}

export type MovementType = 'receipt' | 'putaway' | 'pick' | 'pack' | 'ship' | 'transfer_in' | 'transfer_out' | 'adjustment' | 'cycle_count' | 'replenishment' | 'return' | 'disposal' | 'kitting' | 'dekittting' | 'consumption' | 'production';

export interface WarehouseMovement {
  id: string;
  warehouse_id: string;
  movement_type: MovementType;
  product_id: string;
  from_location_id?: string;
  to_location_id?: string;
  lot_number?: string;
  serial_number?: string;
  quantity: number;
  uom: string;
  reference_id?: string;
  reference_type?: string;
  reference_number?: string;
  performed_by_id?: string;
  started_at?: string;
  completed_at?: string;
  duration_seconds?: number;
  created_at: string;
  updated_at: string;
}

export type WaveStatus = 'planned' | 'released' | 'in_progress' | 'completed' | 'cancelled';

export interface WarehouseWave {
  id: string;
  warehouse_id: string;
  wave_number: string;
  name?: string;
  criteria: {
    order_types?: string[];
    priority?: string[];
  };
  status: WaveStatus;
  planned_start?: string;
  planned_end?: string;
  released_at?: string;
  started_at?: string;
  completed_at?: string;
  statistics?: {
    total_orders: number;
    total_lines: number;
    total_quantity: number;
    orders_completed: number;
    lines_picked: number;
    short_picks: number;
  };
  created_by_id?: string;
  created_at: string;
  updated_at: string;
}

export type TaskType = 'receive' | 'putaway' | 'pick' | 'pack' | 'ship' | 'replenish' | 'cycle_count' | 'transfer' | 'kit' | 'inspect';
export type TaskStatus = 'pending' | 'assigned' | 'in_progress' | 'completed' | 'cancelled' | 'failed';

export interface WarehouseTask {
  id: string;
  warehouse_id: string;
  wave_id?: string;
  task_type: TaskType;
  task_number: string;
  order_id?: string;
  product_id: string;
  from_location_id?: string;
  to_location_id?: string;
  quantity: number;
  uom: string;
  priority: number;
  assigned_to_id?: string;
  status: TaskStatus;
  assigned_at?: string;
  started_at?: string;
  completed_at?: string;
  actual_duration_seconds?: number;
  created_at: string;
  updated_at: string;
}

export type EquipmentType = 'forklift' | 'reach_truck' | 'order_picker' | 'pallet_jack' | 'conveyor' | 'agv' | 'asrs' | 'scanner' | 'printer' | 'scale' | 'dimensioner';

export interface WarehouseEquipment {
  id: string;
  warehouse_id: string;
  code: string;
  name: string;
  type: EquipmentType;
  model?: string;
  serial_number?: string;
  purchase_date?: string;
  warranty_expiry?: string;
  status: 'available' | 'in_use' | 'maintenance' | 'charging' | 'offline' | 'retired';
  created_at: string;
  updated_at: string;
}

export interface WarehouseKPIs {
  id: string;
  warehouse_id: string;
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
    picks_per_hour: number;
    pick_accuracy_pct: number;
    travel_per_pick_meters: number;
  };
  inventory: {
    cycle_counts_completed: number;
    cycle_count_accuracy_pct: number;
    adjustments_count: number;
    shrinkage_rate_pct: number;
  };
  overall: {
    order_accuracy_pct: number;
    on_time_shipping_pct: number;
    perfect_order_pct: number;
  };
  created_at: string;
  updated_at: string;
}

export interface InventorySummary {
  totalItems: number;
  totalQuantity: number;
  totalValue: number;
  byStatus: Record<string, number>;
  byCategory: Record<string, number>;
  expiredItems: number;
  damagedItems: number;
}

export interface MovementSummary {
  totalMovements: number;
  inboundCount: number;
  outboundCount: number;
  inboundQty: number;
  outboundQty: number;
  byType: Record<string, number>;
  averageDwellHours: number;
}

export interface WarehouseAnalytics {
  warehouse: {
    id: string;
    code: string;
    name: string;
    type: string;
    status: string;
  };
  inventory: InventorySummary;
  movements: MovementSummary;
  kpis: WarehouseKPIs[];
  lastUpdated: string;
}

export interface SafetyStockResult {
  safetyStock: number;
  reorderPoint: number;
  demandStdDev: number;
  leadTimeDemand: number;
}

export interface EquipmentUtilization {
  total: number;
  inUse: number;
  available: number;
  maintenance: number;
  utilizationRate: number;
  byType: Record<string, { total: number; utilization: number }>;
}

// ==================== WAREHOUSE API CLIENT ====================

export const warehouseManagementApiClient = {
  // ==================== WAREHOUSE MANAGEMENT ====================

  createWarehouse: (data: Omit<Warehouse, 'id' | 'created_at' | 'updated_at'> & { managerId?: string }): Promise<Warehouse> =>
    apiPost<Warehouse>('/private/warehouse-management/warehouses', data),

  getWarehouses: (filters?: { status?: string; type?: string; managerId?: string }): Promise<Warehouse[]> =>
    apiGet<Warehouse[]>('/private/warehouse-management/warehouses', filters),

  getWarehouseById: (warehouseId: string): Promise<Warehouse> =>
    apiGet<Warehouse>(`/private/warehouse-management/warehouses/${warehouseId}`),

  updateWarehouse: (warehouseId: string, data: Partial<Warehouse>): Promise<Warehouse> =>
    apiPut<Warehouse>(`/private/warehouse-management/warehouses/${warehouseId}`, data),

  deleteWarehouse: (warehouseId: string): Promise<Warehouse> =>
    apiDelete<Warehouse>(`/private/warehouse-management/warehouses/${warehouseId}`),

  // ==================== ZONE MANAGEMENT ====================

  createZone: (warehouseId: string, data: Partial<WarehouseZone>): Promise<WarehouseZone> =>
    apiPost<WarehouseZone>(`/private/warehouse-management/warehouses/${warehouseId}/zones`, data),

  getZones: (warehouseId: string, filters?: { type?: string; isActive?: boolean }): Promise<WarehouseZone[]> =>
    apiGet<WarehouseZone[]>(`/private/warehouse-management/warehouses/${warehouseId}/zones`, filters),

  updateZone: (warehouseId: string, zoneId: string, data: Partial<WarehouseZone>): Promise<WarehouseZone> =>
    apiPut<WarehouseZone>(`/private/warehouse-management/zones/${zoneId}`, data),

  // ==================== LOCATION MANAGEMENT ====================

  createLocation: (data: {
    warehouseId: string;
    zoneId?: string;
    code: string;
    name?: string;
    type: 'floor' | 'rack' | 'shelf' | 'bin' | 'pallet' | 'automated' | 'virtual';
    coordinates?: { x: number; y: number; z: number };
    dimensions?: { length: number; width: number; height: number };
    isPickable?: boolean;
    isReplenishable?: boolean;
  }): Promise<WarehouseLocation> =>
    apiPost<WarehouseLocation>('/private/warehouse-management/locations', data),

  getLocations: (warehouseId: string, filters?: { zoneId?: string; type?: string; isActive?: boolean; isPickable?: boolean }): Promise<WarehouseLocation[]> =>
    apiGet<WarehouseLocation[]>(`/private/warehouse-management/warehouses/${warehouseId}/locations`, filters),

  getLocationById: (warehouseId: string, locationId: string): Promise<WarehouseLocation> =>
    apiGet<WarehouseLocation>(`/private/warehouse-management/warehouses/${warehouseId}/locations/${locationId}`),

  // ==================== INVENTORY MANAGEMENT ====================

  receiveInventory: (data: {
    warehouseId: string;
    locationId?: string;
    productId: string;
    quantity: number;
    uom: string;
    lotNumber?: string;
    serialNumber?: string;
    status?: 'available' | 'allocated' | 'reserved' | 'quarantine' | 'damaged';
    expiryDate?: string;
    manufactureDate?: string;
    cost?: { unit_cost: number; currency?: string };
    referenceId?: string;
  }): Promise<WarehouseInventory> =>
    apiPost<WarehouseInventory>('/private/warehouse-management/inventory/receive', data),

  putawayInventory: (data: {
    inventoryId: string;
    toLocationId: string;
    quantity: number;
  }): Promise<WarehouseMovement> =>
    apiPost<WarehouseMovement>('/private/warehouse-management/inventory/putaway', data),

  pickInventory: (data: {
    warehouseId: string;
    productId: string;
    quantity: number;
    uom: string;
    fromLocationId?: string;
    orderId?: string;
  }): Promise<WarehouseMovement> =>
    apiPost<WarehouseMovement>('/private/warehouse-management/inventory/pick', data),

  shipInventory: (data: {
    warehouseId: string;
    movementId: string;
    carrier?: string;
    trackingNumber?: string;
  }): Promise<WarehouseMovement> =>
    apiPost<WarehouseMovement>('/private/warehouse-management/inventory/ship', data),

  adjustInventory: (data: {
    warehouseId: string;
    productId: string;
    locationId?: string;
    adjustmentType: 'increase' | 'decrease';
    quantity: number;
    uom: string;
    reason: string;
  }): Promise<WarehouseMovement> =>
    apiPost<WarehouseMovement>('/private/warehouse-management/inventory/adjust', data),

  transferInventory: (data: {
    fromWarehouseId: string;
    toWarehouseId: string;
    productId: string;
    quantity: number;
    uom: string;
    fromLocationId?: string;
    toLocationId?: string;
  }): Promise<{ transferOut: WarehouseMovement; transferIn: WarehouseMovement }> =>
    apiPost<{ transferOut: WarehouseMovement; transferIn: WarehouseMovement }>('/private/warehouse-management/inventory/transfer', data),

  getInventory: (warehouseId: string, filters?: { productId?: string; locationId?: string; status?: string; lotNumber?: string }): Promise<WarehouseInventory[]> =>
    apiGet<WarehouseInventory[]>(`/private/warehouse-management/warehouses/${warehouseId}/inventory`, filters),

  // ==================== ADVANCED WAREHOUSE FUNCTIONS ====================

  getWarehouseAnalytics: (warehouseId: string): Promise<WarehouseAnalytics> =>
    apiGet<WarehouseAnalytics>(`/private/warehouse-management/warehouses/${warehouseId}/analytics`),

  getInventorySummary: (warehouseId: string): Promise<InventorySummary> =>
    apiGet<InventorySummary>(`/private/warehouse-management/warehouses/${warehouseId}/inventory/summary`),

  getMovementSummary: (warehouseId: string): Promise<MovementSummary> =>
    apiGet<MovementSummary>(`/private/warehouse-management/warehouses/${warehouseId}/movements/summary`),

  cycleCount: (data: {
    warehouseId: string;
    productId?: string;
    locationId?: string;
    countedQuantity: number;
    uom: string;
    lotNumber?: string;
    notes?: string;
  }): Promise<WarehouseMovement> =>
    apiPost<WarehouseMovement>('/private/warehouse-management/inventory/cycle-count', data),

  calibratePicking: (data: {
    productId: string;
    orderId: string;
    preferredZones?: string[];
    avoidZones?: string[];
  }): Promise<{ recommendedLocationId: string; path: string[] }> =>
    apiPost<{ recommendedLocationId: string; path: string[] }>('/private/warehouse-management/inventory/pick-optimize', data),

  getZoneReplenishmentNeeds: (warehouseId: string, filters?: { minStockThreshold?: number; sortBy?: 'proximity' | 'urgency' }): Promise<Array<{
    locationId: string;
    productId: string;
    currentQty: number;
    recommendedQty: number;
    urgency: 'high' | 'medium' | 'low';
  }>> =>
    apiGet(`/private/warehouse-management/warehouses/${warehouseId}/replenishment-needs`, filters),

  autoScheduleWave: (data: {
    warehouseId: string;
    priority?: 'order_count' | 'high_value' | 'urgent';
    timeWindow?: { start: string; end: string };
  }): Promise<WarehouseWave> =>
    apiPost<WarehouseWave>('/private/warehouse-management/waves/auto-schedule', data),

  exportDigitalTwinState: (warehouseId: string): Promise<any> =>
    apiGet(`/private/warehouse-management/warehouses/${warehouseId}/digital-twin`),

  calculateSafetyStock: (data: {
    productId: string;
    leadTimeDays?: number;
    serviceLevel?: number;
    lookbackPeriods?: number;
  }): Promise<SafetyStockResult> =>
    apiPost<SafetyStockResult>('/private/warehouse-management/inventory/safety-stock', data),

  getEquipmentUtilization: (warehouseId: string): Promise<EquipmentUtilization> =>
    apiGet<EquipmentUtilization>(`/private/warehouse-management/warehouses/${warehouseId}/equipment/utilization`),

  processBarcodeScan: (data: {
    barcode: string;
    action: 'locate' | 'adjust' | 'transfer';
    locationId?: string;
    quantity?: number;
  }): Promise<any> =>
    apiPost('/private/warehouse-management/inventory/barcode-scan', data),

  // ==================== PUTAWAY OPTIMIZATION ====================

  optimizePutaway: (data: {
    warehouseId: string;
    items: Array<{
      inventoryId: string;
      quantity: number;
      priority?: 'high' | 'medium' | 'low';
      requiresCold?: boolean;
      hazmatAllowed?: boolean;
    }>;
    algorithm?: 'nearest' | 'cluster' | 'zone' | 'hybrid';
  }): Promise<{
    assignments: Array<{ inventoryId: string; locationId: string; distanceFromDock: number }>;
    totalDistance: number;
    zonesUsed: number;
  }> =>
    apiPost('/private/warehouse-management/putaway/optimize', data),

  // ==================== INVENTORY VALUATION ====================

  getInventoryValuation: (warehouseId: string, method?: 'FIFO' | 'LIFO' | 'WAC' | 'standard'): Promise<{
    totalValue: number;
    byCategory: Array<{ category: string; value: number; quantity: number }>;
    byStatus: Array<{ status: string; value: number; quantity: number }>;
    method: string;
  }> =>
    apiGet(`/private/warehouse-management/warehouses/${warehouseId}/inventory/valuation`, { method }),

  // ==================== WAVE MANAGEMENT ====================

  createWave: (warehouseId: string, data: { name?: string; criteria?: any }): Promise<WarehouseWave> =>
    apiPost<WarehouseWave>(`/private/warehouse-management/warehouses/${warehouseId}/waves`, data),

  releaseWave: (waveId: string): Promise<WarehouseWave> =>
    apiPost<WarehouseWave>(`/private/warehouse-management/waves/${waveId}/release`, {}),

  getWaves: (warehouseId: string, filters?: { status?: WaveStatus; fromDate?: string; toDate?: string }): Promise<WarehouseWave[]> =>
    apiGet<WarehouseWave[]>(`/private/warehouse-management/warehouses/${warehouseId}/waves`, filters),

  executeWave: (waveId: string): Promise<WarehouseWave> =>
    apiPost<WarehouseWave>(`/private/warehouse-management/waves/${waveId}/execute`, {}),

  completeWave: (waveId: string): Promise<WarehouseWave> =>
    apiPost<WarehouseWave>(`/private/warehouse-management/waves/${waveId}/complete`, {}),

  cancelWave: (waveId: string, reason?: string): Promise<WarehouseWave> =>
    apiPost<WarehouseWave>(`/private/warehouse-management/waves/${waveId}/cancel`, { reason }),

  // ==================== TASK MANAGEMENT ====================

  createTask: (data: {
    warehouseId: string;
    waveId?: string;
    taskType: TaskType;
    productId: string;
    quantity: number;
    uom: string;
    priority?: number;
    assignedToId?: string;
    orderId?: string;
  }): Promise<WarehouseTask> =>
    apiPost<WarehouseTask>('/private/warehouse-management/tasks', data),

  assignTask: (taskId: string, assignedToId: string): Promise<WarehouseTask> =>
    apiPost<WarehouseTask>(`/private/warehouse-management/tasks/${taskId}/assign`, { assignedToId }),

  startTask: (taskId: string): Promise<WarehouseTask> =>
    apiPost<WarehouseTask>(`/private/warehouse-management/tasks/${taskId}/start`, {}),

  completeTask: (taskId: string, data: { actualQuantity?: number; verification?: any; exceptions?: any }): Promise<WarehouseTask> =>
    apiPost<WarehouseTask>(`/private/warehouse-management/tasks/${taskId}/complete`, data),

  getTasks: (warehouseId: string, filters?: { waveId?: string; assignedToId?: string; taskType?: TaskType; status?: TaskStatus }): Promise<WarehouseTask[]> =>
    apiGet<WarehouseTask[]>(`/private/warehouse-management/warehouses/${warehouseId}/tasks`, filters),

  // ==================== EQUIPMENT MANAGEMENT ====================

  createEquipment: (warehouseId: string, data: Partial<WarehouseEquipment>): Promise<WarehouseEquipment> =>
    apiPost<WarehouseEquipment>(`/private/warehouse-management/warehouses/${warehouseId}/equipment`, data),

  getEquipment: (warehouseId: string, filters?: { type?: EquipmentType; status?: string }): Promise<WarehouseEquipment[]> =>
    apiGet<WarehouseEquipment[]>(`/private/warehouse-management/warehouses/${warehouseId}/equipment`, filters),

  // ==================== LABOR TRACKING ====================

  recordLabor: (data: {
    warehouseId: string;
    userId: string;
    date: string;
    shifts: Array<{ start_time: string; end_time: string; break_minutes: number; role: string }>;
    productivity: { tasks_completed: number; units_handled: number };
    overtimeMinutes?: number;
  }): Promise<any> =>
    apiPost('/private/warehouse-management/warehouses/' + data.warehouseId + '/labor', data),

  getLaborRecords: (warehouseId: string, filters?: { userId?: string; fromDate?: string; toDate?: string }): Promise<any[]> =>
    apiGet(`/private/warehouse-management/warehouses/${warehouseId}/labor`, filters),

  // ==================== KPI TRACKING ====================

  recordDailyKPIs: (warehouseId: string, date?: string): Promise<WarehouseKPIs> =>
    apiPost<WarehouseKPIs>(`/private/warehouse-management/warehouses/${warehouseId}/kpis/record`, { date }),

  getKPIs: (warehouseId: string, filters?: { fromDate?: string; toDate?: string }): Promise<WarehouseKPIs[]> =>
    apiGet<WarehouseKPIs[]>(`/private/warehouse-management/warehouses/${warehouseId}/kpis`, filters),

  // ==================== EQUIPMENT MAINTENANCE ====================

  scheduleEquipmentMaintenance: (warehouseId: string, equipmentId: string, maintenanceType: 'preventive' | 'corrective' | 'predictive'): Promise<any> =>
    apiPost(`/private/warehouse-management/warehouses/${warehouseId}/equipment/${equipmentId}/maintenance`, { maintenanceType }),

  getEquipmentMaintenanceAlerts: (warehouseId: string): Promise<Array<{
    equipmentId: string;
    equipmentName: string;
    alertType: 'overdue' | 'due_soon' | 'completed';
    daysUntilDue: number;
    maintenanceType: string;
  }>> =>
    apiGet(`/private/warehouse-management/warehouses/${warehouseId}/equipment/maintenance-alerts`),

  // ==================== DIGITAL TWIN SIMULATION ====================

  simulateWarehouseChanges: (warehouseId: string, changes: Array<{
    type: 'add_location' | 'remove_location' | 'move_inventory' | 'change_capacity';
    data: any;
  }>): Promise<{
    impactScore: number;
    affectedZones: string[];
    recommendations: string[];
    simulationResults: any;
  }> =>
    apiPost(`/private/warehouse-management/warehouses/${warehouseId}/digital-twin/simulate`, { changes }),

  // ==================== BULK OPERATIONS ====================

  bulkTransfer: (data: {
    fromWarehouseId: string;
    items: Array<{
      productId: string;
      quantity: number;
      uom: string;
    }>;
  }): Promise<{
    transfers: Array<{
      productId: string;
      movementId: string;
      status: string;
    }>;
  }> =>
    apiPost<{ transfers: Array<{ productId: string; movementId: string; status: string }> }>('/private/warehouse-management/inventory/bulk-transfer', data),
};