import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class PoolTierDto {
  @IsInt()
  @Min(1)
  min_qty: number;

  @IsNumber()
  @Min(0)
  unit_price: number;
}

export class CreatePoolDto {
  @IsString()
  @MaxLength(240)
  title: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  product_id?: string;

  @IsString()
  @MaxLength(300)
  product_name: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  product_sku?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  category?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  unit?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  currency?: string;

  @IsNumber()
  @Min(0.01)
  base_unit_price: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PoolTierDto)
  tiers?: PoolTierDto[];

  @IsInt()
  @Min(1)
  target_quantity: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  min_commit_per_org?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10000)
  max_participants?: number;

  @IsOptional()
  @IsDateString()
  starts_at?: string;

  @IsOptional()
  @IsDateString()
  ends_at?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  delivery_location?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  incoterms?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  payment_terms?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class UpdatePoolDto {
  @IsOptional()
  @IsString()
  @MaxLength(240)
  title?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsNumber()
  @Min(0.01)
  base_unit_price?: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PoolTierDto)
  tiers?: PoolTierDto[];

  @IsOptional()
  @IsInt()
  @Min(1)
  target_quantity?: number;

  @IsOptional()
  @IsDateString()
  ends_at?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  delivery_location?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class JoinPoolDto {
  @IsInt()
  @Min(1)
  committed_quantity: number;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  participant_org_name?: string;
}
