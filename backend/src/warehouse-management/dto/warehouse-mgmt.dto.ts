/**
 * DTOS for Warehouse Management Module
 * Comprehensive DTOs for all warehouse operations
 */

import {
  IsString,
  IsOptional,
  IsEnum,
  IsArray,
  IsNumber,
  IsBoolean,
  IsUUID,
  IsDate,
  ValidateNested,
  IsObject,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  WarehouseType,
  WarehouseStatus,
  ZoneType,
  LocationType,
  InventoryStatus,
  MovementType,
  WaveStatus,
  TaskType,
  TaskStatus,
  EquipmentType,
} from '../entities/warehouse-management.entity';

// ==================== WAREHOUSE DTOs ====================

export class CreateWarehouseDto {
  @IsString()
  code: string;

  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(WarehouseType)
  type: WarehouseType;

  @IsObject()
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

  @IsOptional()
  @IsObject()
  contact?: {
    name: string;
    phone: string;
    email: string;
    after_hours_phone?: string;
  };

  @IsOptional()
  @IsObject()
  operatingHours?: {
    timezone: string;
    schedule: Array<{
      day: number;
      open: string;
      close: string;
      is_closed: boolean;
    }>;
    holidays?: Array<{
      date: string;
      name: string;
    }>;
  };

  @IsOptional()
  @IsObject()
  capacity?: {
    total_sqft: number;
    usable_sqft: number;
    max_pallet_positions: number;
    max_weight_lbs: number;
    clear_height_ft: number;
    dock_doors: number;
    drive_in_doors: number;
  };

  @IsOptional()
  @IsObject()
  features?: {
    climate_controlled: boolean;
    temperature_range?: { min: number; max: number };
    humidity_controlled: boolean;
    hazmat_certified: boolean;
    food_grade: boolean;
    bonded: boolean;
    foreign_trade_zone: boolean;
    rail_access: boolean;
    cross_dock: boolean;
    automation_level: 'manual' | 'semi_automated' | 'highly_automated' | 'fully_automated';
    wms_integrated: boolean;
    conveyor_system: boolean;
    asrs: boolean;
    agv_agv: boolean;
  };

  @IsOptional()
  @IsObject()
  sla?: {
    receiving_cutoff_time: string;
    shipping_cutoff_time: string;
    same_day_ship_cutoff: string;
    next_day_ship_cutoff: string;
    putaway_sla_hours: number;
    pick_pack_sla_hours: number;
    cycle_count_frequency_days: number;
  };

  @IsOptional()
  @IsObject()
  integrations?: {
    erp?: { system: string; connection_id: string };
    tms?: { system: string; connection_id: string };
    wcs?: { system: string; connection_id: string };
    iot_platform?: { system: string; connection_id: string };
  };

  @IsOptional()
  @IsUUID()
  managerId?: string;
}

export class UpdateWarehouseDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(WarehouseStatus)
  status?: WarehouseStatus;

  @IsOptional()
  @IsObject()
  address?: any;

  @IsOptional()
  @IsObject()
  contact?: any;

  @IsOptional()
  @IsObject()
  operatingHours?: any;

  @IsOptional()
  @IsObject()
  capacity?: any;

  @IsOptional()
  @IsObject()
  features?: any;

  @IsOptional()
  @IsObject()
  sla?: any;

  @IsOptional()
  @IsObject()
  integrations?: any;

  @IsOptional()
  @IsUUID()
  managerId?: string;
}

// ==================== ZONE DTOs ====================

export class CreateZoneDto {
  @IsString()
  code: string;

  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(ZoneType)
  type: ZoneType;

  @IsOptional()
  @IsObject()
  boundaries?: any;

  @IsOptional()
  @IsObject()
  capacity?: any;

  @IsOptional()
  @IsObject()
  environment?: any;

  @IsOptional()
  @IsObject()
  allowed_products?: any;

  @IsOptional()
  @IsObject()
  equipment?: any;

  @IsOptional()
  @IsNumber()
  @Min(0)
  priority?: number;
}

// ==================== LOCATION DTOs ====================

export class CreateLocationDto {
  @IsUUID()
  warehouseId: string;

  @IsOptional()
  @IsUUID()
  zoneId?: string;

  @IsString()
  code: string;

  @IsOptional()
  @IsString()
  name?: string;

  @IsEnum(LocationType)
  type: LocationType;

  @IsOptional()
  @IsObject()
  coordinates?: any;

  @IsOptional()
  @IsObject()
  dimensions?: any;

  @IsOptional()
  @IsObject()
  constraints?: any;

  @IsOptional()
  @IsBoolean()
  isPickable?: boolean;

  @IsOptional()
  @IsBoolean()
  isReplenishable?: boolean;
}

// ==================== INVENTORY DTOs ====================

export class ReceiveInventoryDto {
  @IsUUID()
  warehouseId: string;

  @IsOptional()
  @IsUUID()
  locationId?: string;

  @IsUUID()
  productId: string;

  @IsNumber()
  @Min(0)
  quantity: number;

  @IsString()
  uom: string;

  @IsOptional()
  @IsString()
  lotNumber?: string;

  @IsOptional()
  @IsString()
  serialNumber?: string;

  @IsOptional()
  @IsEnum(InventoryStatus)
  status?: InventoryStatus;

  @IsOptional()
  @IsDate()
  receivedDate?: Date;

  @IsOptional()
  @IsDate()
  expiryDate?: Date;

  @IsOptional()
  @IsDate()
  manufactureDate?: Date;

  @IsOptional()
  @IsObject()
  supplierInfo?: any;

  @IsOptional()
  @IsObject()
  quality?: any;

  @IsOptional()
  @IsObject()
  cost?: any;

  @IsOptional()
  @IsUUID()
  referenceId?: string;

  @IsOptional()
  @IsString()
  referenceType?: string;

  @IsOptional()
  @IsString()
  referenceNumber?: string;
}

export class PutawayInventoryDto {
  @IsUUID()
  inventoryId: string;

  @IsUUID()
  toLocationId: string;

  @IsNumber()
  @Min(0)
  quantity: number;
}

export class PickInventoryDto {
  @IsUUID()
  warehouseId: string;

  @IsUUID()
  productId: string;

  @IsNumber()
  @Min(0)
  quantity: number;

  @IsString()
  uom: string;

  @IsOptional()
  @IsUUID()
  fromLocationId?: string;

  @IsOptional()
  @IsString()
  lotNumber?: string;

  @IsOptional()
  @IsString()
  serialNumber?: string;

  @IsOptional()
  @IsUUID()
  orderId?: string;

  @IsOptional()
  @IsUUID()
  orderLineId?: string;

  @IsOptional()
  @IsUUID()
  taskId?: string;
}

export class ShipInventoryDto {
  @IsUUID()
  warehouseId: string;

  @IsUUID()
  movementId: string;

  @IsOptional()
  @IsString()
  carrier?: string;

  @IsOptional()
  @IsString()
  trackingNumber?: string;
}

export class AdjustInventoryDto {
  @IsUUID()
  warehouseId: string;

  @IsUUID()
  productId: string;

  @IsOptional()
  @IsUUID()
  locationId?: string;

  @IsOptional()
  @IsString()
  lotNumber?: string;

  @IsOptional()
  @IsString()
  serialNumber?: string;

  @IsEnum(['increase', 'decrease'])
  adjustmentType: 'increase' | 'decrease';

  @IsNumber()
  @Min(0)
  quantity: number;

  @IsString()
  uom: string;

  @IsString()
  reason: string;

  @IsOptional()
  @IsUUID()
  referenceId?: string;

  @IsOptional()
  @IsString()
  referenceType?: string;

  @IsOptional()
  @IsString()
  referenceNumber?: string;
}

export class TransferInventoryDto {
  @IsUUID()
  fromWarehouseId: string;

  @IsUUID()
  toWarehouseId: string;

  @IsUUID()
  productId: string;

  @IsNumber()
  @Min(0)
  quantity: number;

  @IsString()
  uom: string;

  @IsOptional()
  @IsUUID()
  fromLocationId?: string;

  @IsOptional()
  @IsUUID()
  toLocationId?: string;

  @IsOptional()
  @IsString()
  lotNumber?: string;

  @IsOptional()
  @IsString()
  serialNumber?: string;

  @IsOptional()
  @IsUUID()
  referenceId?: string;

  @IsOptional()
  @IsString()
  referenceType?: string;

  @IsOptional()
  @IsString()
  referenceNumber?: string;
}

// ==================== MOVEMENT DTOs ====================

export class CreateMovementDto {
  @IsUUID()
  warehouseId: string;

  @IsEnum(MovementType)
  movement_type: MovementType;

  @IsUUID()
  product_id: string;

  @IsOptional()
  @IsUUID()
  from_location_id?: string;

  @IsOptional()
  @IsUUID()
  to_location_id?: string;

  @IsOptional()
  @IsString()
  lot_number?: string;

  @IsOptional()
  @IsString()
  serial_number?: string;

  @IsNumber()
  @Min(0)
  quantity: number;

  @IsString()
  uom: string;

  @IsOptional()
  @IsUUID()
  reference_id?: string;

  @IsOptional()
  @IsString()
  reference_type?: string;

  @IsOptional()
  @IsString()
  reference_number?: string;

  @IsOptional()
  @IsUUID()
  performed_by_id?: string;

  @IsOptional()
  @IsObject()
  quality_check?: any;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

// ==================== WAVE DTOs ====================

export class CreateWaveDto {
  @IsUUID()
  warehouseId: string;

  @IsOptional()
  @IsString()
  name?: string;

  @IsObject()
  criteria: {
    order_types?: string[];
    shipping_methods?: string[];
    carriers?: string[];
    regions?: string[];
    priority?: string[];
    date_range?: { start: string; end: string };
    customer_types?: string[];
  };
}

// ==================== TASK DTOs ====================

export class CreateTaskDto {
  @IsUUID()
  warehouseId: string;

  @IsOptional()
  @IsUUID()
  waveId?: string;

  @IsEnum(TaskType)
  taskType: TaskType;

  @IsOptional()
  @IsUUID()
  orderId?: string;

  @IsOptional()
  @IsUUID()
  orderLineId?: string;

  @IsUUID()
  productId: string;

  @IsOptional()
  @IsUUID()
  fromLocationId?: string;

  @IsOptional()
  @IsUUID()
  toLocationId?: string;

  @IsOptional()
  @IsString()
  lotNumber?: string;

  @IsNumber()
  @Min(0)
  quantity: number;

  @IsString()
  uom: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  priority?: number;

  @IsOptional()
  @IsUUID()
  assignedToId?: string;

  @IsOptional()
  @IsObject()
  verification?: any;
}

export class UpdateTaskDto {
  @IsOptional()
  @IsUUID()
  assignedToId?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

// ==================== EQUIPMENT DTOs ====================

export class CreateEquipmentDto {
  @IsUUID()
  warehouseId: string;

  @IsString()
  code: string;

  @IsString()
  name: string;

  @IsEnum(EquipmentType)
  type: EquipmentType;

  @IsOptional()
  @IsString()
  model?: string;

  @IsOptional()
  @IsString()
  serialNumber?: string;

  @IsOptional()
  @IsDate()
  purchaseDate?: Date;

  @IsOptional()
  @IsDate()
  warrantyExpiry?: Date;

  @IsOptional()
  @IsObject()
  specifications?: Record<string, any>;

  @IsOptional()
  @IsObject()
  maintenanceSchedule?: any;
}

// ==================== LABOR DTOs ====================

export class RecordLaborDto {
  @IsUUID()
  warehouseId: string;

  @IsDate()
  date: Date;

  @IsArray()
  shifts: Array<{
    start_time: string;
    end_time: string;
    break_minutes: number;
    zone_id?: string;
    role: string;
  }>;

  @IsObject()
  productivity: {
    tasks_completed: number;
    units_handled: number;
    lines_picked: number;
    distance_traveled_meters: number;
    active_minutes: number;
    idle_minutes: number;
  };

  @IsOptional()
  @IsObject()
  quality?: {
    accuracy_rate: number;
    damage_rate: number;
    return_rate: number;
    exceptions: number;
  };

  @IsOptional()
  @IsObject()
  safety?: {
    incidents: number;
    near_misses: number;
    ppe_compliance: boolean;
  };

  @IsOptional()
  @IsNumber()
  overtimeMinutes?: number;
}

// ==================== KPI DTOs ====================

export class RecordKPIDto {
  @IsUUID()
  warehouseId: string;

  @IsDate()
  date: Date;

  @IsObject()
  receiving: any;

  @IsObject()
  putaway: any;

  @IsObject()
  storage: any;

  @IsObject()
  picking: any;

  @IsObject()
  packing: any;

  @IsObject()
  shipping: any;

  @IsObject()
  returns: any;

  @IsObject()
  inventory: any;

  @IsObject()
  labor: any;

  @IsObject()
  overall: any;
}