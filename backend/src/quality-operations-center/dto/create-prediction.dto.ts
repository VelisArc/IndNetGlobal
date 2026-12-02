import { IsString, IsNotEmpty, IsOptional, IsUUID, IsNumber, IsEnum, IsObject, IsDate, MaxLength } from 'class-validator';
import { Type } from 'class-transformer';

export class CreatePredictionDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  sku: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  item_name: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  lot_number?: string;

  @IsOptional()
  @IsUUID()
  supplier_id?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  supplier_name: string;

  @IsOptional()
  @IsObject()
  factors?: Record<string, unknown>;

  @IsOptional()
  @IsString()
  model_version?: string;

  @IsOptional()
  @Type(() => Date)
  expires_at?: Date;

  @IsOptional()
  @IsString()
  recommendations?: string;
}