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
  IsDecimal,
  IsInt,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  RiskType,
  RiskLevel,
  AssessmentStatus,
  RiskTrend,
} from '../entities';

export class CreateAssessmentDto {
  @ApiProperty()
  @IsString()
  assessment_name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: RiskType })
  @IsEnum(RiskType)
  risk_type: RiskType;

  @ApiPropertyOptional({ enum: RiskLevel })
  @IsOptional()
  @IsEnum(RiskLevel)
  risk_level?: RiskLevel;

  @ApiPropertyOptional({ enum: AssessmentStatus })
  @IsOptional()
  @IsEnum(AssessmentStatus)
  status?: AssessmentStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  entity_name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  entity_type?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  entity_location?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  risk_factors?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  risk_metrics?: any;

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  risk_indicators?: any[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  mitigation_strategies?: any;

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  action_items?: any[];

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsDecimal()
  @Min(0)
  @Max(100)
  @Type(() => Number)
  probability_score?: number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsDecimal()
  @Min(0)
  @Max(100)
  @Type(() => Number)
  impact_score?: number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsDecimal()
  @Min(0)
  @Max(100)
  @Type(() => Number)
  overall_risk_score?: number;

  @ApiPropertyOptional({ enum: RiskTrend })
  @IsOptional()
  @IsEnum(RiskTrend)
  risk_trend?: RiskTrend;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  owner_team?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reviewer_team?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  dependencies?: string[];

  @ApiPropertyOptional({ default: 30 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  review_frequency_days?: number;
}
