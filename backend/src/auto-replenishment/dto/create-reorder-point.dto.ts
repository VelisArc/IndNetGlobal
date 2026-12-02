import {
  IsString,
  IsOptional,
  IsNumber,
  IsBoolean,
  IsUUID,
  Min,
  Max,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateReorderPointDto {
  @ApiProperty({ description: 'ID of the inventory item' })
  @IsUUID()
  item_id: string;

  @ApiProperty({ description: 'Minimum stock level before reorder', example: 100 })
  @IsNumber()
  @Min(0)
  min_quantity: number;

  @ApiProperty({ description: 'Maximum stock level', example: 500 })
  @IsNumber()
  @Min(0)
  max_quantity: number;

  @ApiPropertyOptional({ description: 'Suggested reorder quantity', example: 200 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  reorder_quantity?: number;

  @ApiPropertyOptional({ description: 'Lead time in days', default: 7 })
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(365)
  lead_time_days?: number;

  @ApiPropertyOptional({ description: 'Preferred supplier ID' })
  @IsOptional()
  @IsUUID()
  preferred_supplier_id?: string;

  @ApiPropertyOptional({ description: 'Whether this reorder point is active', default: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  @ApiPropertyOptional({ description: 'Seasonality adjustment factor (0-1)', example: 0.1 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  seasonality_adjustment?: number;

  @ApiPropertyOptional({ description: 'Number of months of demand forecast to consider', default: 3 })
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(24)
  demand_forecast_months?: number;
}

export class UpdateReorderPointDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  min_quantity?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  max_quantity?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  reorder_quantity?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(365)
  lead_time_days?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  preferred_supplier_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class CreateAutoPoDto {
  @ApiProperty({ description: 'PO number', example: 'PO-2026-001' })
  @IsString()
  po_number: string;

  @ApiProperty({ description: 'Supplier ID' })
  @IsUUID()
  supplier_id: string;

  @ApiProperty({ description: 'PO line items', type: [Object] })
  @IsString({ each: true })
  line_items: Array<{
    item_id: string;
    sku: string;
    name: string;
    quantity: number;
    unit_price: number;
  }>;

  @ApiPropertyOptional({ description: 'Currency code', default: 'INR' })
  @IsOptional()
  @IsString()
  @Max(3)
  currency?: string;

  @ApiPropertyOptional({ description: 'PO notes' })
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional({ description: 'Expected delivery date' })
  @IsOptional()
  delivery_date?: Date;
}

export class ApproveAutoPoDto {
  @ApiProperty({ description: 'Approver user ID' })
  @IsUUID()
  approver_id: string;

  @ApiPropertyOptional({ description: 'Approval notes' })
  @IsOptional()
  @IsString()
  notes?: string;
}

export class RejectAutoPoDto {
  @ApiProperty({ description: 'Rejection reason' })
  @IsString()
  reason: string;

  @ApiPropertyOptional({ description: 'Approver user ID' })
  @IsOptional()
  @IsUUID()
  approver_id?: string;
}

export class UpsertSupplierRankingDto {
  @ApiProperty({ description: 'Supplier ID' })
  @IsUUID()
  supplier_id: string;

  @ApiPropertyOptional({ description: 'Supplier ranking', example: 'approved' })
  @IsOptional()
  @IsString()
  ranking?: string;

  @ApiPropertyOptional({ description: 'Quality score (0-100)', example: 85.5 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  quality_score?: number;

  @ApiPropertyOptional({ description: 'Delivery score (0-100)', example: 92.3 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  delivery_score?: number;

  @ApiPropertyOptional({ description: 'Price score (0-100)', example: 78.9 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  price_score?: number;

  @ApiPropertyOptional({ description: 'Composite score', example: 85.5 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  composite_score?: number;
}

export class DemandForecastInputDto {
  @ApiProperty({ description: 'Item ID to forecast demand for' })
  @IsUUID()
  item_id: string;

  @ApiPropertyOptional({ description: 'Number of months of historical data', default: 12 })
  @IsOptional()
  @IsNumber()
  @Min(3)
  @Max(60)
  lookback_months?: number;

  @ApiPropertyOptional({ description: 'Forecast horizon in months', default: 3 })
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(24)
  forecast_horizon_months?: number;
}

export class BulkReorderPointDto {
  @ApiProperty({ description: 'Array of reorder points to create', type: [CreateReorderPointDto] })
  items: CreateReorderPointDto[];
}