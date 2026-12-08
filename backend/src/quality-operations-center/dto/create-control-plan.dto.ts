import { IsString, IsNotEmpty, IsOptional, IsObject, IsArray, IsNumber, IsBoolean, Length } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateControlPlanDto {
  @IsString()
  @IsNotEmpty()
  @Length(1, 120)
  sku: string;

  @IsString()
  @IsNotEmpty()
  @Length(1, 300)
  item_name: string;

  @IsOptional()
  @IsObject()
  inspection_criteria?: Record<string, unknown>;

  @IsOptional()
  @IsObject()
  sampling_plan?: Record<string, unknown>;

  @IsOptional()
  @IsArray()
  test_methods?: unknown[];

  @IsOptional()
  @IsObject()
  specification_limits?: Record<string, unknown>;

  @IsOptional()
  @IsNumber()
  acceptable_quality_level?: number;

  @IsOptional()
  @IsNumber()
  lot_size_acceptable_loss?: number;

  @IsOptional()
  @IsNumber()
  sample_size_code?: number;

  @IsOptional()
  @IsObject()
  defect_thresholds?: Record<string, unknown>;

  @IsOptional()
  @IsObject()
  action_flags?: Record<string, unknown>;

  @IsOptional()
  @IsObject()
  consumer_verification?: Record<string, unknown>;

  @IsOptional()
  @IsBoolean()
  requires_capa?: boolean;
}