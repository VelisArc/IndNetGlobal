import {
  IsString,
  IsOptional,
  IsNumber,
  IsInt,
  IsBoolean,
  IsIn,
  IsNotEmpty,
  Min,
  Max,
  IsArray,
  IsObject,
  ValidateNested,
  IsDateString,
} from 'class-validator';
import { Type } from 'class-transformer';

const BOM_STATUSES = ['draft', 'active', 'obsolete'];
const KIT_STATUSES = ['draft', 'active', 'retired'];
const ASSEMBLY_STATUSES = ['draft', 'released', 'in_progress', 'completed', 'scrapped', 'cancelled'];

export class BomLineDto {
  @IsString()
  @IsNotEmpty()
  component_sku!: string;

  @IsString()
  @IsNotEmpty()
  component_name!: string;

  @IsNumber()
  @Min(0.0001)
  quantity!: number;

  @IsString()
  @IsOptional()
  uom?: string;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  wastage_pct?: number;

  @IsBoolean()
  @IsOptional()
  is_critical?: boolean;

  @IsInt()
  @Min(0)
  @IsOptional()
  lead_time_days?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  unit_cost?: number;
}

export class CreateBomDto {
  @IsString()
  @IsNotEmpty()
  product_sku!: string;

  @IsString()
  @IsNotEmpty()
  product_name!: string;

  @IsString()
  @IsOptional()
  version?: string;

  @IsString()
  @IsOptional()
  uom?: string;

  @IsNumber()
  @Min(1)
  @Max(100)
  @IsOptional()
  yield_pct?: number;

  @IsDateString()
  @IsOptional()
  effective_from?: string;

  @IsDateString()
  @IsOptional()
  effective_to?: string;

  @IsString()
  @IsOptional()
  notes?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BomLineDto)
  lines!: BomLineDto[];
}

export class BomStatusDto {
  @IsString()
  @IsIn(BOM_STATUSES)
  status!: string;
}

export class CreateKitDto {
  @IsString()
  @IsNotEmpty()
  kit_code!: string;

  @IsString()
  @IsNotEmpty()
  kit_name!: string;

  @IsInt()
  @Min(1)
  pack_size!: number;

  @IsString()
  @IsOptional()
  bom_id?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class KitStatusDto {
  @IsString()
  @IsIn(KIT_STATUSES)
  status!: string;
}

export class CreateAssemblyOrderDto {
  @IsString()
  @IsNotEmpty()
  bom_id!: string;

  @IsString()
  @IsOptional()
  kit_id?: string;

  @IsNumber()
  @Min(0.0001)
  quantity_to_build!: number;

  @IsString()
  @IsOptional()
  unit?: string;

  @IsString()
  @IsOptional()
  warehouse_code?: string;

  @IsDateString()
  @IsOptional()
  scheduled_date?: string;

  @IsString()
  @IsOptional()
  notes?: string;

  @IsObject()
  @IsOptional()
  stock?: Record<string, number>;

  @IsObject()
  @IsOptional()
  reserved?: Record<string, number>;
}

export class ReplenishmentDto {
  @IsObject()
  stock!: Record<string, number>;

  @IsObject()
  @IsOptional()
  daily_usage?: Record<string, number>;

  @IsInt()
  @Min(0)
  @IsOptional()
  lead_time_days?: number;

  @IsInt()
  @Min(0)
  @IsOptional()
  safety_days?: number;
}

export class IssueLineDto {
  @IsString()
  @IsNotEmpty()
  consumption_id!: string;

  @IsNumber()
  @Min(0)
  consumed_quantity!: number;
}

export class IssueComponentsDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => IssueLineDto)
  lines!: IssueLineDto[];
}

export class CompleteAssemblyDto {
  @IsNumber()
  @Min(0)
  produced_quantity!: number;

  @IsNumber()
  @Min(0)
  scrapped_quantity!: number;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class AssemblyStatusDto {
  @IsString()
  @IsIn(ASSEMBLY_STATUSES)
  status!: string;
}

export { BOM_STATUSES, KIT_STATUSES, ASSEMBLY_STATUSES };
