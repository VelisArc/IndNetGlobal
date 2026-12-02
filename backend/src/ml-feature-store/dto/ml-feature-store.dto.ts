import {
  IsString, IsOptional, IsEnum, IsObject, IsArray, IsUUID, IsNumber,
} from 'class-validator';
import {
  FeatureType, ModelStage, RunStatus,
} from '../entities/ml-feature-store.entity';

export class CreateFeatureDto {
  @IsString() name: string;
  @IsString() version: string;
  @IsOptional() @IsString() description?: string;
  @IsEnum(FeatureType) feature_type: FeatureType;
  @IsOptional() @IsString() entity_type?: string;
  @IsObject() transformation: any;
  @IsOptional() @IsObject() schema?: any;
  @IsOptional() @IsObject() lineage?: any;
  @IsOptional() @IsString() serving_mode?: string;
  @IsOptional() @IsArray() tags?: string[];
}

export class SetFeatureValueDto {
  @IsString() entity_id: string;
  @IsObject() value: any;
}

export class CreateDatasetDto {
  @IsString() name: string;
  @IsString() version: string;
  @IsOptional() @IsString() description?: string;
  @IsArray() @IsUUID('4', { each: true }) feature_ids: string[];
  @IsOptional() @IsString() entity_type?: string;
  @IsOptional() @IsObject() filters?: any;
}

export class RegisterModelDto {
  @IsString() name: string;
  @IsString() version: string;
  @IsOptional() @IsString() description?: string;
  @IsString() framework: string;
  @IsString() model_type: string;
  @IsOptional() @IsUUID() dataset_id?: string;
  @IsOptional() @IsArray() feature_ids?: string[];
  @IsOptional() @IsObject() metrics?: Record<string, number>;
  @IsOptional() @IsObject() parameters?: Record<string, any>;
  @IsOptional() @IsObject() artifacts?: any;
  @IsOptional() @IsObject() drift_config?: any;
}

export class TransitionStageDto {
  @IsEnum(ModelStage) stage: ModelStage;
}

export class StartRunDto {
  @IsString() name: string;
  @IsOptional() @IsUUID() model_id?: string;
  @IsOptional() @IsObject() parameters?: Record<string, any>;
  @IsOptional() @IsObject() tags?: Record<string, string>;
  @IsOptional() @IsString() notes?: string;
}

export class LogMetricsDto {
  @IsObject() metrics: Record<string, number>;
}

export class EndRunDto {
  @IsOptional() @IsEnum(RunStatus) status?: RunStatus;
}