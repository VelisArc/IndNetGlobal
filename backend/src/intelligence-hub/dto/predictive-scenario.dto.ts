import { IsString, IsOptional, IsEnum, IsNumber, Min, Max, IsArray, IsObject, ValidateNested, IsDateString, IsUUID, IsBoolean } from 'class-validator';
import { Type } from 'class-transformer';
import { ScenarioType, ScenarioStatus, ScenarioScope } from '../entities/predictive-scenario.entity';

export class VariableParameterDto {
  @IsString()
  name: string;

  @IsEnum(['continuous', 'discrete', 'categorical'])
  type: 'continuous' | 'discrete' | 'categorical';

  @IsOptional()
  @IsNumber()
  min?: number;

  @IsOptional()
  @IsNumber()
  max?: number;

  @IsOptional()
  @IsArray()
  values?: any[];

  @IsOptional()
  @IsEnum(['uniform', 'normal', 'triangular', 'beta'])
  distribution?: 'uniform' | 'normal' | 'triangular' | 'beta';

  @IsOptional()
  @IsObject()
  distribution_params?: Record<string, number>;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  correlation_with?: Array<{ parameter: string; coefficient: number }>;
}

export class ConstraintDto {
  @IsString()
  expression: string;

  @IsEnum(['hard', 'soft'])
  type: 'hard' | 'soft';

  @IsOptional()
  @IsNumber()
  penalty?: number;
}

export class ObjectiveDto {
  @IsString()
  name: string;

  @IsString()
  expression: string;

  @IsEnum(['maximize', 'minimize', 'target'])
  direction: 'maximize' | 'minimize' | 'target';

  @IsNumber()
  @Min(0)
  @Max(1)
  weight: number;

  @IsOptional()
  @IsNumber()
  target_value?: number;
}

export class CreatePredictiveScenarioDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(ScenarioType)
  scenario_type: ScenarioType;

  @IsEnum(ScenarioScope)
  scope: ScenarioScope;

  @IsOptional()
  @IsObject()
  base_assumptions?: Record<string, any>;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => VariableParameterDto)
  variable_parameters: VariableParameterDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ConstraintDto)
  constraints?: ConstraintDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ObjectiveDto)
  objectives?: ObjectiveDto[];

  @IsOptional()
  @IsObject()
  simulation_config?: Record<string, any>;

  @IsOptional()
  @IsNumber()
  @Min(100)
  @Max(1000000)
  iterations?: number;

  @IsOptional()
  @IsNumber()
  random_seed?: number;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(32)
  parallel_workers?: number;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(480)
  timeout_minutes?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @IsOptional()
  @IsBoolean()
  is_template?: boolean;

  @IsOptional()
  @IsString()
  @IsUUID()
  template_id?: string;
}

export class UpdatePredictiveScenarioDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsObject()
  base_assumptions?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => VariableParameterDto)
  variable_parameters?: VariableParameterDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ConstraintDto)
  constraints?: ConstraintDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ObjectiveDto)
  objectives?: ObjectiveDto[];

  @IsOptional()
  @IsObject()
  simulation_config?: Record<string, any>;

  @IsOptional()
  @IsNumber()
  @Min(100)
  @Max(1000000)
  iterations?: number;

  @IsOptional()
  @IsNumber()
  random_seed?: number;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class RunScenarioDto {
  @IsOptional()
  @IsNumber()
  @Min(100)
  @Max(1000000)
  iterations?: number;

  @IsOptional()
  @IsNumber()
  random_seed?: number;

  @IsOptional()
  @IsObject()
  override_parameters?: Record<string, any>;
}

export class PredictiveScenarioFiltersDto {
  @IsOptional()
  @IsEnum(ScenarioType)
  scenario_type?: ScenarioType;

  @IsOptional()
  @IsEnum(ScenarioScope)
  scope?: ScenarioScope;

  @IsOptional()
  @IsEnum(ScenarioStatus)
  status?: ScenarioStatus;

  @IsOptional()
  @IsBoolean()
  is_template?: boolean;

  @IsOptional()
  @IsDateString()
  created_after?: string;

  @IsOptional()
  @IsDateString()
  created_before?: string;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];
}

export class ScenarioComparisonDto {
  @IsArray()
  @IsString({ each: true })
  @IsUUID(undefined, { each: true })
  scenario_ids: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  metrics?: string[];
}