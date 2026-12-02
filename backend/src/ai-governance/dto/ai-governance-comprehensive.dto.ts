// Re-export all DTOs from the comprehensive DTO file
export * from './ai-governance.dto';

// Additional DTOs for missing functionality
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsOptional, IsEnum, IsObject, IsArray, IsUUID, IsNumber, Min, Max, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

// ==================== COMPREHENSIVE DTOS ====================

export class ModelRecommendationDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsString()
  modelId: string;

  @ApiProperty()
  @IsString()
  type: string;

  @ApiProperty()
  @IsObject()
  config: Record<string, any>;

  @ApiProperty()
  @IsObject()
  evaluation: Record<string, any>;
}

export class ModelDeploymentDto {
  @ApiProperty()
  @IsString()
  modelId: string;

  @ApiProperty()
  @IsString()
  environment: string;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  @Max(10)
  replicas: number;

  @ApiProperty()
  @IsObject()
  resources: Record<string, any>;

  @ApiProperty()
  @IsObject()
  networking: Record<string, any>;

  @ApiProperty()
  @IsObject()
  security: Record<string, any>;

  @ApiProperty()
  @IsObject()
  autoscaling: Record<string, any>;
}

export class ModelMetricsDto {
  @ApiProperty()
  @IsUUID()
  modelId: string;

  @ApiProperty()
  @IsObject()
  metrics: Record<string, number>;

  @ApiProperty()
  @IsString()
  timestamp: string;
}

export class ModelBenchmarkDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  dataset: string;

  @ApiProperty()
  @IsObject()
  metrics: Record<string, number>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  comparison?: Record<string, number>;
}

export class ModelEvaluationConfigDto {
  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  benchmarks: string[];

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  customTests: string[];

  @ApiProperty()
  @IsObject()
  biasAssessment: Record<string, any>;

  @ApiProperty()
  @IsObject()
  fairnessTests: Record<string, any>[];

  @ApiProperty()
  @IsObject()
  explainability: Record<string, any>;

  @ApiProperty()
  @IsObject()
  robustness: Record<string, any>;

  @ApiProperty()
  @IsObject()
  privacy: Record<string, any>;
}

export class ModelEvaluationRunDto {
  @ApiProperty()
  @IsUUID()
  modelId: string;

  @ApiProperty()
  @IsString()
  datasetId: string;

  @ApiProperty()
  @IsObject()
  config: ModelEvaluationConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class ModelHealthCheckDto {
  @ApiProperty()
  @IsUUID()
  modelId: string;

  @ApiProperty()
  @IsObject()
  checks: Record<string, boolean>;

  @ApiProperty()
  @IsString()
  status: string;

  @ApiProperty()
  @IsObject()
  metrics: Record<string, number>;
}

export class ModelRetrainingDto {
  @ApiProperty()
  @IsUUID()
  modelId: string;

  @ApiProperty()
  @IsString()
  trigger: string;

  @ApiProperty()
  @IsObject()
  config: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class ModelExportDto {
  @ApiProperty()
  @IsUUID()
  modelId: string;

  @ApiProperty()
  @IsString()
  format: string;

  @ApiProperty()
  @IsObject()
  config: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;
}

export class ModelArchiveDto {
  @ApiProperty()
  @IsUUID()
  modelId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class ModelRestoreDto {
  @ApiProperty()
  @IsUUID()
  modelId: string;

  @ApiProperty()
  @IsString()
  source: string;

  @ApiProperty()
  @IsObject()
  config: Record<string, any>;
}