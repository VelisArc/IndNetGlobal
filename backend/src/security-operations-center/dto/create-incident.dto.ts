import {
  ApiProperty,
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
  IncidentType,
} from '../entities';

export class CreateIncidentDto {
  @ApiProperty()
  @IsString()
  incident_title: string;

  @ApiProperty()
  @IsString()
  description: string;

  @ApiProperty({ enum: IncidentType })
  @IsEnum(IncidentType)
  incident_type: IncidentType;

  @ApiPropertyOptional({ enum: IncidentSeverity })
  @IsOptional()
  @IsEnum(IncidentSeverity)
  severity?: IncidentSeverity;

  @ApiPropertyOptional({ enum: IncidentStatus })
  @IsOptional()
  @IsEnum(IncidentStatus)
  status?: IncidentStatus;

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

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsDecimal()
  @Type(() => Number)
  risk_score?: number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Type(() => Number)
  impact_scope?: number;
}
