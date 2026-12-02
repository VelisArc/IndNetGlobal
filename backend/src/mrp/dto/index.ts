import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

const LOT_RULES = ['l4l', 'foq', 'eoq'];
const DEMAND_SOURCES = ['sales_order', 'forecast', 'manual'];

export class UpsertItemDto {
  @IsString()
  item_code!: string;

  @IsString()
  description!: string;

  @IsInt()
  @Min(0)
  @Max(3650)
  @IsOptional()
  lead_time_days?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  safety_stock?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  on_hand_qty?: number;

  @IsIn(LOT_RULES)
  @IsOptional()
  lot_rule?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  fixed_order_qty?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  eoq_qty?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  moq?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  unit_cost?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  annual_demand?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  ordering_cost?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  holding_cost_per_unit_year?: number;

  @IsBoolean()
  @IsOptional()
  active?: boolean;
}

export class CreateBomDto {
  @IsString()
  parent_item_code!: string;

  @IsString()
  component_item_code!: string;

  @IsNumber()
  @Min(0.0001)
  qty_per!: number;

  @IsNumber()
  @Min(0)
  @Max(95)
  @IsOptional()
  scrap_pct?: number;

  @IsString()
  @IsOptional()
  revision?: string;

  @IsBoolean()
  @IsOptional()
  active?: boolean;
}

export class CreateDemandDto {
  @IsIn(DEMAND_SOURCES)
  source!: string;

  @IsString()
  ref_number!: string;

  @IsString()
  item_code!: string;

  @IsNumber()
  @Min(0.0001)
  qty!: number;

  @IsDateString()
  due_date!: string;

  @IsInt()
  @Min(1)
  @Max(10)
  @IsOptional()
  priority?: number;
}

export class RunMrpDto {
  @IsInt()
  @Min(7)
  @Max(730)
  @IsOptional()
  horizon_days?: number;
}

export class UpdateDemandStatusDto {
  @IsIn(['open', 'consumed', 'cancelled'])
  status!: string;
}
