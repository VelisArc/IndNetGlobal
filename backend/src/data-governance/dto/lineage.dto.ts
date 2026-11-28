import { IsString, IsOptional, IsEnum, IsNumber, IsUUID, IsBoolean, IsArray, ValidateNested, IsObject, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';
import { LineageType, LineageDirection } from '../entities/data-lineage.entity';

export class CreateLineageDto {
  @IsString()
  lineageCode: string;

  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(LineageType)
  type: LineageType;

  @IsOptional()
  @IsEnum(LineageDirection)
  direction?: LineageDirection;

  @IsString()
  sourceSystem: string;

  @IsString()
  sourceEntity: string;

  @IsOptional()
  @IsString()
  sourceField?: string;

  @IsString()
  targetSystem: string;

  @IsString()
  targetEntity: string;

  @IsOptional()
  @IsString()
  targetField?: string;

  @IsOptional()
  @IsString()
  transformationLogic?: string;

  @IsOptional()
  @IsString()
  transformationType?: string;

  @IsOptional()
  @IsString()
  transformationCode?: string;

  @IsOptional()
  @IsString()
  businessRule?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  confidenceScore?: number;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ImpactAnalysisDto)
  impactAnalysis?: ImpactAnalysisDto;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => QualityMetricsDto)
  qualityMetrics?: QualityMetricsDto;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];
}

export class ImpactAnalysisDto {
  @IsArray()
  @IsString({ each: true })
  affectedDownstreamSystems: string[];

  @IsArray()
  @IsString({ each: true })
  affectedDownstreamEntities: string[];

  @IsArray()
  @IsString({ each: true })
  affectedReports: string[];

  @IsArray()
  @IsString({ each: true })
  affectedDashboards: string[];

  @IsEnum(['low', 'medium', 'high', 'critical'])
  riskLevel: 'low' | 'medium' | 'high' | 'critical';

  @IsEnum(['rare', 'occasional', 'frequent', 'continuous'])
  changeFrequency: 'rare' | 'occasional' | 'frequent' | 'continuous';
}

export class QualityMetricsDto {
  @IsNumber()
  @Min(0)
  @Max(100)
  completeness: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  accuracy: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  consistency: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  timeliness: number;
}

export class UpdateLineageDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(LineageType)
  type?: LineageType;

  @IsOptional()
  @IsEnum(LineageDirection)
  direction?: LineageDirection;

  @IsOptional()
  @IsString()
  sourceSystem?: string;

  @IsOptional()
  @IsString()
  sourceEntity?: string;

  @IsOptional()
  @IsString()
  sourceField?: string;

  @IsOptional()
  @IsString()
  targetSystem?: string;

  @IsOptional()
  @IsString()
  targetEntity?: string;

  @IsOptional()
  @IsString()
  targetField?: string;

  @IsOptional()
  @IsString()
  transformationLogic?: string;

  @IsOptional()
  @IsString()
  transformationType?: string;

  @IsOptional()
  @IsString()
  transformationCode?: string;

  @IsOptional()
  @IsString()
  businessRule?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  confidenceScore?: number;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ImpactAnalysisDto)
  impactAnalysis?: ImpactAnalysisDto;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => QualityMetricsDto)
  qualityMetrics?: QualityMetricsDto;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];
}

export class LineageQueryDto {
  @IsOptional()
  @IsString()
  sourceSystem?: string;

  @IsOptional()
  @IsString()
  targetSystem?: string;

  @IsOptional()
  @IsEnum(LineageType)
  type?: LineageType;

  @IsOptional()
  @IsEnum(LineageDirection)
  direction?: LineageDirection;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class LineageGraphDto {
  @IsString()
  system: string;

  @IsString()
  entity: string;

  @IsOptional()
  @IsString()
  field?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(10)
  depth?: number;

  @IsOptional()
  @IsEnum(LineageDirection)
  direction?: LineageDirection;
}

export class DiscoverLineageDto {
  @IsString()
  sourceSystem: string;

  @IsString()
  targetSystem: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SampleDataDto)
  sampleData: SampleDataDto[];
}

export class SampleDataDto {
  @IsObject()
  source: Record<string, any>;

  @IsObject()
  target: Record<string, any>;
}
