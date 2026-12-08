import {
  ApiPropertyOptional,
} from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsEnum,
  IsObject,
  IsArray,
  IsInt,
  IsDecimal,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  IncidentSeverity,
  IncidentStatus,
} from '../entities';

export class UpdateIncidentDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  incident_title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: IncidentStatus })
  @IsOptional()
  @IsEnum(IncidentStatus)
  status?: IncidentStatus;

  @ApiPropertyOptional({ enum: IncidentSeverity })
  @IsOptional()
  @IsEnum(IncidentSeverity)
  severity?: IncidentSeverity;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  source?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  source_ip?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  destination_ip?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  affected_assets?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  indicators_of_compromise?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  attack_vector?: any;

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  response_actions?: any[];

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  evidence?: any[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  assigned_to?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  assigned_team?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDecimal()
  @Type(() => Number)
  risk_score?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Type(() => Number)
  impact_scope?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  root_cause?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  resolution_summary?: string;
}
