import {
  ApiProperty,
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
  FinancialPlanType,
  FinancialPlanStatus,
  FinancialPlanFrequency,
} from '../entities';

export class CreatePlanDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: FinancialPlanType })
  @IsEnum(FinancialPlanType)
  plan_type: FinancialPlanType;

  @ApiPropertyOptional({ enum: FinancialPlanStatus })
  @IsOptional()
  @IsEnum(FinancialPlanStatus)
  status?: FinancialPlanStatus;

  @ApiProperty({ enum: FinancialPlanFrequency })
  @IsEnum(FinancialPlanFrequency)
  frequency: FinancialPlanFrequency;

  @ApiProperty()
  @IsDate()
  @Type(() => Date)
  period_start: Date;

  @ApiProperty()
  @IsDate()
  @Type(() => Date)
  period_end: Date;

  @ApiPropertyOptional({ default: 0 })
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
