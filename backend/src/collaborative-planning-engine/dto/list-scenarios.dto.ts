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
import { PlanningScenarioType, PlanningScenarioStatus } from '../entities';

export class ListScenariosDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: PlanningScenarioType })
  @IsOptional()
  @IsEnum(PlanningScenarioType)
  scenario_type?: PlanningScenarioType;

  @ApiPropertyOptional({ enum: PlanningScenarioStatus })
  @IsOptional()
  @IsEnum(PlanningScenarioStatus)
  status?: PlanningScenarioStatus;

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
