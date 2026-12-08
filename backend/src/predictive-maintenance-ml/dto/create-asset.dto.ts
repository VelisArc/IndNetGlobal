import {
  ApiProperty,
  ApiPropertyOptional,
} from '@nestjs/swagger';
import { IsString, IsOptional, IsEnum, IsObject, IsArray, IsDate, IsDecimal, IsInt, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';
import {
  AssetType,
  AssetStatus,
  HealthStatus,
} from '../entities';

export class CreateAssetDto {
  @ApiProperty()
  @IsString()
  asset_name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: AssetType })
  @IsEnum(AssetType)
  asset_type: AssetType;

  @ApiPropertyOptional({ enum: AssetStatus })
  @IsOptional()
  @IsEnum(AssetStatus)
  status?: AssetStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  serial_number?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  model_number?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  manufacturer?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  installation_date?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  location?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  department?: string;

  @ApiPropertyOptional({ enum: HealthStatus })
  @IsOptional()
  @IsEnum(HealthStatus)
  health_status?: HealthStatus;

  @ApiPropertyOptional({ default: 100 })
  @IsOptional()
  @IsDecimal()
  @Min(0)
  @Max(100)
  @Type(() => Number)
  health_score?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  specifications?: any;

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  sensors?: any[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  maintenance_history?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  next_maintenance_due?: Date;
}
