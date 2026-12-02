import {
  IsString,
  IsOptional,
  IsObject,
  IsArray,
  IsEnum,
  IsUUID,
  IsDecimal,
  IsInt,
  Min,
  Max,
  ValidateNested,
  IsBoolean,
  IsDateString,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  ModelType,
  ModelStatus,
  DriftType,
  DriftSeverity,
  AlertStatus,
} from '../entities';

export class CreateMlModelDto {
  @IsString()
  name: string;

  @IsString()
  description: string;

  @IsEnum(ModelType)
  modelType: ModelType;

  @IsOptional()
  @IsString()
  version?: string;

  @IsOptional()
  @IsString()
  algorithm?: string;

  @IsOptional()
  @IsString()
  framework?: string;

  @IsOptional()
  @IsString()
  frameworkVersion?: string;

  @IsOptional()
  @IsObject()
  hyperparameters?: Record<string, any>;

  @IsOptional()
  @IsObject()
  trainingMetadata?: Record<string, any>;

  @IsOptional()
  @IsObject()
  featureSchema?: Record<string, any>;

  @IsOptional()
  @IsObject()
  labelSchema?: Record<string, any>;

  @IsOptional()
  @IsString()
  modelArtifactUrl?: string;

  @IsOptional()
  @IsString()
  modelChecksum?: string;

  @IsOptional()
  @IsObject()
  performanceMetrics?: Record<string, any>;

  @IsOptional()
  @Type(() => Number)
  @IsDecimal()
  accuracyScore?: number;

  @IsOptional()
  @IsObject()
  driftConfiguration?: Record<string, any>;
}

export class UpdateMlModelDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(ModelStatus)
  status?: ModelStatus;

  @IsOptional()
  @IsString()
  version?: string;

  @IsOptional()
  @IsObject()
  performanceMetrics?: Record<string, any>;

  @IsOptional()
  @Type(() => Number)
  @IsDecimal()
  accuracyScore?: number;

  @IsOptional()
  @Type(() => Number)
  @IsDecimal()
  driftScore?: number;

  @IsOptional()
  @IsBoolean()
  isDriftDetected?: boolean;

  @IsOptional()
  @IsObject()
  driftConfiguration?: Record<string, any>;
}

export class MlModelResponseDto {
  id: string;
  organizationId: string;
  modelId: string;
  name: string;
  description: string;
  modelType: ModelType;
  status: ModelStatus;
  version?: string;
  algorithm?: string;
  framework?: string;
  frameworkVersion?: string;
  accuracyScore: number;
  driftScore: number;
  isDriftDetected: boolean;
  lastDriftCheckAt?: Date;
  deployedAt?: Date;
  deprecatedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export class ListMlModelsDto {
  @IsOptional()
  @IsString()
  status?: ModelStatus;

  @IsOptional()
  @IsString()
  modelType?: ModelType;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

export class CreateModelDriftReportDto {
  @IsEnum(DriftType)
  driftType: DriftType;

  @IsEnum(DriftSeverity)
  severity: DriftSeverity;

  @Type(() => Number)
  @IsDecimal()
  driftScore: number;

  @Type(() => Number)
  @IsDecimal()
  threshold: number;

  @IsBoolean()
  isDriftDetected: boolean;

  @IsOptional()
  @IsString()
  affectedFeatures?: string;

  @IsOptional()
  @IsObject()
  featureDriftDetails?: Record<string, any>;

  @IsOptional()
  @IsObject()
  statisticalTests?: Record<string, any>;

  @IsOptional()
  @IsObject()
  distributionComparison?: Record<string, any>;

  @IsOptional()
  @IsString()
  sampleSize?: string;

  @IsOptional()
  @IsString()
  referencePeriod?: string;

  @IsOptional()
  @IsString()
  currentPeriod?: string;

  @IsOptional()
  @IsObject()
  recommendations?: Record<string, any>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class ModelDriftReportResponseDto {
  id: string;
  organizationId: string;
  modelId: string;
  reportId: string;
  driftType: DriftType;
  severity: DriftSeverity;
  driftScore: number;
  threshold: number;
  isDriftDetected: boolean;
  affectedFeatures?: string;
  createdAt: Date;
  updatedAt: Date;
}

export class ListModelDriftReportsDto {
  @IsOptional()
  @IsString()
  driftType?: DriftType;

  @IsOptional()
  @IsString()
  severity?: DriftSeverity;

  @IsOptional()
  @IsBoolean()
  isDriftDetected?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

export class CreateDriftAlertDto {
  @IsString()
  title: string;

  @IsString()
  description: string;

  @IsEnum(DriftSeverity)
  severity: DriftSeverity;

  @IsOptional()
  @IsUUID()
  driftReportId?: string;

  @IsOptional()
  @IsString()
  assignedToId?: string;

  @IsOptional()
  @IsString()
  assignedToName?: string;

  @IsOptional()
  @IsString()
  recommendedAction?: string;

  @IsOptional()
  @IsObject()
  evidence?: Record<string, any>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class DriftAlertResponseDto {
  id: string;
  organizationId: string;
  modelId: string;
  alertId: string;
  title: string;
  description: string;
  severity: DriftSeverity;
  status: AlertStatus;
  assignedToId?: string;
  recommendedAction?: string;
  acknowledgedAt?: Date;
  resolvedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export class UpdateDriftAlertDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(AlertStatus)
  status?: AlertStatus;

  @IsOptional()
  @IsString()
  assignedToId?: string;

  @IsOptional()
  @IsString()
  assignedToName?: string;

  @IsOptional()
  @IsString()
  recommendedAction?: string;

  @IsOptional()
  @IsString()
  resolutionNotes?: string;

  @IsOptional()
  @IsObject()
  evidence?: Record<string, any>;
}

export class CreateModelPerformanceBaselineDto {
  @IsString()
  name: string;

  @IsString()
  description: string;

  @IsOptional()
  @IsString()
  periodStart?: string;

  @IsOptional()
  @IsString()
  periodEnd?: string;

  @IsObject()
  performanceMetrics: Record<string, any>;

  @IsOptional()
  @IsObject()
  featureStatistics?: Record<string, any>;

  @IsOptional()
  @IsObject()
  labelStatistics?: Record<string, any>;

  @Type(() => Number)
  @IsDecimal()
  accuracy: number;

  @Type(() => Number)
  @IsDecimal()
  precision: number;

  @Type(() => Number)
  @IsDecimal()
  recall: number;

  @Type(() => Number)
  @IsDecimal()
  f1Score: number;

  @Type(() => Number)
  @IsDecimal()
  rocAuc: number;

  @Type(() => Number)
  @IsDecimal()
  meanSquaredError: number;

  @Type(() => Number)
  @IsDecimal()
  meanAbsoluteError: number;

  @Type(() => Number)
  @IsDecimal()
  r2Score: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class ModelPerformanceBaselineResponseDto {
  id: string;
  organizationId: string;
  modelId: string;
  baselineId: string;
  name: string;
  description: string;
  periodStart?: string;
  periodEnd?: string;
  performanceMetrics: Record<string, any>;
  accuracy: number;
  precision: number;
  recall: number;
  f1Score: number;
  rocAuc: number;
  meanSquaredError: number;
  meanAbsoluteError: number;
  r2Score: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export class DriftDetectionStatsDto {
  totalModels: number;
  deployedModels: number;
  modelsWithDrift: number;
  totalDriftReports: number;
  criticalAlerts: number;
  highAlerts: number;
  mediumAlerts: number;
  lowAlerts: number;
  openAlerts: number;
  acknowledgedAlerts: number;
  resolvedAlerts: number;
  averageDriftScore: number;
  modelsByType: Record<ModelType, number>;
  driftReportsByType: Record<DriftType, number>;
  alertsBySeverity: Record<DriftSeverity, number>;
  recentDriftReports: ModelDriftReportResponseDto[];
  recentAlerts: DriftAlertResponseDto[];
}

export class DriftAnalysisResultDto {
  modelId: string;
  modelName: string;
  driftType: DriftType;
  driftScore: number;
  threshold: number;
  isDriftDetected: boolean;
  severity: DriftSeverity;
  affectedFeatures: string[];
  recommendations: string[];
  timestamp: Date;
}
