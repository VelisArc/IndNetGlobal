import {
  ApiPropertyOptional,
} from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsEnum,
  IsDate,
  IsDecimal,
  IsArray,
  IsObject,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  FinancialPlanStatus,
  FinancialPlanFrequency,
} from '../entities';

export class UpdatePlanDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: FinancialPlanStatus })
  @IsOptional()
  @IsEnum(FinancialPlanStatus)
  status?: FinancialPlanStatus;

  @ApiPropertyOptional({ enum: FinancialPlanFrequency })
  @IsOptional()
  @IsEnum(FinancialPlanFrequency)
  frequency?: FinancialPlanFrequency;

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
  @IsDecimal()
  @Type(() => Number)
  total_budget?: number;

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  line_items?: any[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  assumptions?: any;
}
