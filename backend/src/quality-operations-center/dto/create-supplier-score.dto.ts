import { IsUUID, IsString, IsNotEmpty, IsOptional, IsObject, IsArray, IsNumber, MaxLength } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateSupplierScoreDto {
  @IsUUID()
  supplier_id: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  supplier_name: string;

  @IsOptional()
  @IsNumber()
  quality_score?: number;

  @IsOptional()
  @IsNumber()
  delivery_score?: number;

  @IsOptional()
  @IsNumber()
  compliance_score?: number;

  @IsOptional()
  @IsNumber()
  certification_score?: number;

  @IsOptional()
  @IsObject()
  component_scores?: Record<string, unknown>;

  @IsOptional()
  @IsArray()
  recent_incidents?: unknown[];

  @IsOptional()
  @IsNumber()
  consecutive_good_periods?: number;

  @IsOptional()
  @IsNumber()
  total_inspections?: number;

  @IsOptional()
  @IsNumber()
  failed_inspections?: number;
}