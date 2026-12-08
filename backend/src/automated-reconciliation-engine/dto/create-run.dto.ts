import {
  ApiProperty,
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
  ReconciliationType,
  ReconciliationStatus,
} from '../entities';

export class CreateRunDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: ReconciliationType })
  @IsEnum(ReconciliationType)
  reconciliation_type: ReconciliationType;

  @ApiPropertyOptional({ enum: ReconciliationStatus })
  @IsOptional()
  @IsEnum(ReconciliationStatus)
  status?: ReconciliationStatus;

  @ApiProperty()
  @IsDate()
  @Type(() => Date)
  period_start: Date;

  @ApiProperty()
  @IsDate()
  @Type(() => Date)
  period_end: Date;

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

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsInt()
  @Type(() => Number)
  total_records_a?: number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsInt()
  @Type(() => Number)
  total_records_b?: number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsDecimal()
  @Type(() => Number)
  total_amount_a?: number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsDecimal()
  @Type(() => Number)
  total_amount_b?: number;
}
