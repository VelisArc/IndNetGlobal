import {
  ApiPropertyOptional,
} from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsEnum,
  IsDate,
  IsObject,
  IsDecimal,
  IsInt,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  ReconciliationStatus,
} from '../entities';

export class UpdateRunDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: ReconciliationStatus })
  @IsOptional()
  @IsEnum(ReconciliationStatus)
  status?: ReconciliationStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  period_start?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  period_end?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  source_system_a?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  source_system_b?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  match_rules?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  tolerance_config?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Type(() => Number)
  total_records_a?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Type(() => Number)
  total_records_b?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDecimal()
  @Type(() => Number)
  total_amount_a?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDecimal()
  @Type(() => Number)
  total_amount_b?: number;
}
