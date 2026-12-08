import {
  IsString,
  IsOptional,
  IsEnum,
  IsUUID,
  IsObject,
  IsBoolean,
  IsArray,
} from 'class-validator';
import { AutoMLModelStatus, AutoMLModelStage } from '../entities/automl-model.entity';

export class PromoteModelDto {
  @IsEnum(AutoMLModelStage)
  targetStage: AutoMLModelStage;

  @IsUUID()
  @IsOptional()
  promotedBy?: string;

  @IsObject()
  @IsOptional()
  abTestConfig?: Record<string, any>;
}

export class DeployModelDto {
  @IsUUID()
  @IsOptional()
  deployedBy?: string;

  @IsObject()
  @IsOptional()
  deploymentConfig?: Record<string, any>;

  @IsObject()
  @IsOptional()
  monitoringConfig?: Record<string, any>;
}

export class AutoMLModelFilterDto {
  @IsEnum(AutoMLModelStatus)
  @IsOptional()
  status?: AutoMLModelStatus;

  @IsEnum(AutoMLModelStage)
  @IsOptional()
  stage?: AutoMLModelStage;

  @IsUUID()
  @IsOptional()
  experimentId?: string;

  @IsBoolean()
  @IsOptional()
  isChampion?: boolean;

  @IsArray()
  @IsOptional()
  tags?: string[];

  @IsString()
  @IsOptional()
  search?: string;
}

export class ModelComparisonDto {
  @IsArray()
  modelIds: string[];

  @IsArray()
  @IsOptional()
  metrics?: string[];

  @IsObject()
  @IsOptional()
  datasetConfig?: Record<string, any>;
}

export class ModelExplainabilityRequestDto {
  @IsUUID()
  modelId: string;

  @IsObject()
  @IsOptional()
  datasetSample?: Record<string, any>;

  @IsArray()
  @IsOptional()
  methods?: ('shap' | 'lime' | 'permutation' | 'pdp' | 'ice')[];
}