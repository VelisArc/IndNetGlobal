import {
  ApiPropertyOptional,
} from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsEnum,
  IsInt,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import { FinancialPlanType, FinancialPlanStatus } from '../entities';

export class ListPlansDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: FinancialPlanType })
  @IsOptional()
  @IsEnum(FinancialPlanType)
  plan_type?: FinancialPlanType;

  @ApiPropertyOptional({ enum: FinancialPlanStatus })
  @IsOptional()
  @IsEnum(FinancialPlanStatus)
  status?: FinancialPlanStatus;

  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  page?: number;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  limit?: number;
}
