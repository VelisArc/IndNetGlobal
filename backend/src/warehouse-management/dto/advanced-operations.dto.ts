/**
 * Advanced Operation DTOs for Warehouse Management
 * Additional DTOs for cycle count, optimization, and advanced analytics
 */

import {
  IsString,
  IsOptional,
  IsArray,
  IsNumber,
  IsBoolean,
  IsUUID,
  Min,
  Max,
  IsEnum,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  MovementType,
  TaskType,
  TaskStatus,
} from '../entities/warehouse-management.entity';

// ==================== CYCLE COUNT DTO ====================

export class CycleCountDto {
  @ApiProperty({ description: 'Warehouse ID' })
  @IsUUID()
  warehouseId: string;

  @ApiPropertyOptional({ description: 'Product ID to cycle count' })
  @IsOptional()
  @IsUUID()
  productId?: string;

  @ApiPropertyOptional({ description: 'Location ID to cycle count' })
  @IsOptional()
  @IsUUID()
  locationId?: string;

  @ApiProperty({ description: 'Counted quantity', example: 100 })
  @IsNumber()
  @Min(0)
  countedQuantity: number;

  @ApiProperty({ description: 'Unit of measure', example: 'EA' })
  @IsString()
  uom: string;

  @ApiPropertyOptional({ description: 'Lot number' })
  @IsOptional()
  @IsString()
  lotNumber?: string;

  @ApiPropertyOptional({ description: 'Serial numbers for serialized items' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  serialNumbers?: string[];

  @ApiPropertyOptional({ description: 'Notes for the cycle count' })
  @IsOptional()
  @IsString()
  notes?: string;
}

// ==================== PICKING OPTIMIZATION DTO ====================

export class OptimizePickingDto {
  @ApiProperty({ description: 'Product ID to pick' })
  @IsUUID()
  productId: string;

  @ApiPropertyOptional({ description: 'Order ID for the pick' })
  @IsOptional()
  @IsUUID()
  orderId?: string;

  @ApiPropertyOptional({ description: 'Preferred zones for picking' })
  @IsOptional()
  @IsArray()
  @IsUUID(undefined, { each: true })
  preferredZones?: string[];

  @ApiPropertyOptional({ description: 'Zones to avoid' })
  @IsOptional()
  @IsArray()
  @IsUUID(undefined, { each: true })
  avoidZones?: string[];

  @ApiPropertyOptional({ description: 'Optimize for multiple items' })
  @IsOptional()
  @IsArray()
  items?: Array<{
    productId: string;
    quantity: number;
    priority?: number;
  }>;
}

// ==================== SAFETY STOCK CALCULATION DTO ====================

export class CalculateSafetyStockDto {
  @ApiProperty({ description: 'Product ID' })
  @IsUUID()
  productId: string;

  @ApiPropertyOptional({ description: 'Lead time in days', default: 7 })
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(365)
  leadTimeDays?: number;

  @ApiPropertyOptional({ description: 'Service level (0.5-0.999)', default: 0.95 })
  @IsOptional()
  @IsNumber()
  @Min(0.5)
  @Max(0.999)
  serviceLevel?: number;

  @ApiPropertyOptional({ description: 'Lookback period in days', default: 90 })
  @IsOptional()
  @IsNumber()
  @Min(7)
  @Max(365)
  lookbackPeriods?: number;

  @ApiPropertyOptional({ description: 'Include seasonal factors' })
  @IsOptional()
  @IsBoolean()
  includeSeasonality?: boolean;

  @ApiPropertyOptional({ description: 'Consider stockout costs' })
  @IsOptional()
  @IsNumber()
  stockoutCost?: number;
}

// ==================== BARCODE SCAN DTO ====================

export class ProcessBarcodeScanDto {
  @ApiProperty({ description: 'Barcode string' })
  @IsString()
  barcode: string;

  @ApiProperty({ description: 'Action to perform', enum: ['locate', 'adjust', 'transfer'] })
  @IsEnum(['locate', 'adjust', 'transfer'])
  action: 'locate' | 'adjust' | 'transfer';

  @ApiPropertyOptional({ description: 'Target location for transfer' })
  @IsOptional()
  @IsUUID()
  locationId?: string;

  @ApiPropertyOptional({ description: 'Quantity for adjustment' })
  @IsOptional()
  @IsNumber()
  @Min(1)
  quantity?: number;

  @ApiPropertyOptional({ description: 'Reason for adjustment' })
  @IsOptional()
  @IsString()
  reason?: string;
}

export class TimeWindowDto {
  @ApiProperty({ description: 'Start time (HH:mm)' })
  @IsString()
  start: string;

  @ApiProperty({ description: 'End time (HH:mm)' })
  @IsString()
  end: string;
}

// ==================== AUTO SCHEDULE WAVE DTO ====================

export class AutoScheduleWaveDto {
  @ApiProperty({ description: 'Warehouse ID' })
  @IsUUID()
  warehouseId: string;

  @ApiPropertyOptional({ description: 'Priority criteria', enum: ['order_count', 'high_value', 'urgent'] })
  @IsOptional()
  @IsArray()
  @IsEnum(['order_count', 'high_value', 'urgent'], { each: true })
  priority?: ('order_count' | 'high_value' | 'urgent')[];

  @ApiPropertyOptional({ description: 'Time window for wave execution' })
  @IsOptional()
  @ValidateNested()
  @Type(() => TimeWindowDto)
  timeWindow?: TimeWindowDto;
}

// ==================== DIGITAL TWIN EXPORT DTO ====================

export class ExportDigitalTwinDto {
  @ApiPropertyOptional({ description: 'Include detailed inventory data' })
  @IsOptional()
  @IsBoolean()
  includeInventory?: boolean;

  @ApiPropertyOptional({ description: 'Include movement history in days' })
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(365)
  movementHistoryDays?: number;

  @ApiPropertyOptional({ description: 'Specific zone IDs to include' })
  @IsOptional()
  @IsArray()
  @IsUUID(undefined, { each: true })
  zoneIds?: string[];

  @ApiPropertyOptional({ description: 'Include equipment data' })
  @IsOptional()
  @IsBoolean()
  includeEquipment?: boolean;

  @ApiPropertyOptional({ description: 'Export format' })
  @IsOptional()
  @IsEnum(['json', 'graphml', 'csv'])
  format?: 'json' | 'graphml' | 'csv';
}

// ==================== BULK REORDER POINT UPDATE DTO ====================

export class BulkReorderPointUpdateDto {
  @ApiProperty({ description: 'Array of reorder point updates', type: [Object] })
  @IsArray()
  updates: Array<{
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
  }>;
}

// ==================== ZONE REPLENISHMENT QUERY DTO ====================

export class ZoneReplenishmentQueryDto {
  @ApiPropertyOptional({ description: 'Minimum stock threshold', default: 10 })
  @IsOptional()
  @IsNumber()
  @Min(1)
  minStockThreshold?: number;

  @ApiPropertyOptional({ description: 'Sort by proximity or urgency' })
  @IsOptional()
  @IsEnum(['proximity', 'urgency'])
  sortBy?: 'proximity' | 'urgency';

  @ApiPropertyOptional({ description: 'Minimum days of supply' })
  @IsOptional()
  @IsNumber()
  minDaysOfSupply?: number;

  @ApiPropertyOptional({ description: 'Exclude specific zones' })
  @IsOptional()
  @IsArray()
  excludeZones?: string[];
}

// ==================== EQUIPMENT USAGE DTO ====================

export class EquipmentUsageDto {
  @ApiProperty({ description: 'Equipment ID' })
  @IsUUID()
  equipmentId: string;

  @ApiProperty({ description: 'Usage start time' })
  @IsString()
  startTime: string;

  @ApiProperty({ description: 'Usage duration in seconds' })
  @IsNumber()
  @Min(1)
  durationSeconds: number;

  @ApiPropertyOptional({ description: 'Operator ID' })
  @IsOptional()
  @IsUUID()
  operatorId?: number;

  @ApiPropertyOptional({ description: 'Location where used' })
  @IsOptional()
  @IsUUID()
  locationId?: string;
}

// ==================== PUTAWAY OPTIMIZATION DTO ====================

export class PutawayOptimizationRequestDto {
  @ApiProperty({ description: 'Warehouse ID' })
  @IsUUID()
  warehouseId: string;

  @ApiProperty({ description: 'Items to putaway', type: [Object] })
  @IsArray()
  items: Array<{
    inventoryId: string;
    quantity: number;
    priority?: 'high' | 'medium' | 'low';
    requiresCold?: boolean;
    hazmatAllowed?: boolean;
  }>;

  @ApiPropertyOptional({ description: 'Target zones' })
  @IsOptional()
  @IsArray()
  targetZones?: string[];

  @ApiPropertyOptional({ description: 'Algorithm to use' })
  @IsOptional()
  @IsEnum(['nearest', 'cluster', 'zone', 'hybrid'])
  algorithm?: 'nearest' | 'cluster' | 'zone' | 'hybrid';
}
