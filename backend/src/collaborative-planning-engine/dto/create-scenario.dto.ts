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
  IsArray,
  IsDecimal,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  PlanningScenarioType,
  PlanningScenarioStatus,
} from '../entities';

export class CreateScenarioDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: PlanningScenarioType })
  @IsEnum(PlanningScenarioType)
  scenario_type: PlanningScenarioType;

  @ApiPropertyOptional({ enum: PlanningScenarioStatus })
  @IsOptional()
  @IsEnum(PlanningScenarioStatus)
  status?: PlanningScenarioStatus;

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
  @IsObject()
  assumptions?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  constraints?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  drivers?: any;

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  scenarios?: any[];

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  steps?: any[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  comparisons?: any;

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  stakeholders?: any[];
}
