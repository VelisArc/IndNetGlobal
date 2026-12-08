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
import { OrchestrationPlanType, OrchestrationPlanStatus } from '../entities';

export class ListPlansDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: OrchestrationPlanType })
  @IsOptional()
  @IsEnum(OrchestrationPlanType)
  plan_type?: OrchestrationPlanType;

  @ApiPropertyOptional({ enum: OrchestrationPlanStatus })
  @IsOptional()
  @IsEnum(OrchestrationPlanStatus)
  status?: OrchestrationPlanStatus;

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
