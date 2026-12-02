import {
  IsString,
  IsEnum,
  IsObject,
  IsNumber,
  IsBoolean,
  IsOptional,
  IsArray,
  Min,
  Max,
} from 'class-validator';
import { QuantumOptimizationType } from '../entities/quantum-optimization-job.entity';

export class CreateOptimizationJobDto {
  @IsString()
  optimization_type: QuantumOptimizationType;

  @IsObject()
  problem_definition: any;

  @IsOptional()
  @IsObject()
  constraints?: any;

  @IsOptional()
  @IsObject()
  parameters?: Record<string, any>;

  @IsOptional()
  @IsObject()
  objective_weights?: Record<string, number>;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(1000000)
  max_iterations?: number;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(86400)
  timeout_seconds?: number;

  @IsOptional()
  @IsBoolean()
  persist_results?: boolean;
}

export class UpdateOptimizationJobDto {
  @IsOptional()
  @IsObject()
  problem_definition?: any;

  @IsOptional()
  @IsObject()
  constraints?: any;

  @IsOptional()
  @IsObject()
  parameters?: Record<string, any>;
}

export class OptimizationResultDto {
  @IsString()
  job_id: string;

  @IsString()
  status: string;

  @IsObject()
  solution: any;

  @IsNumber()
  objective_value: number;

  @IsObject()
  metrics: any;

  @IsObject()
  convergence_history: any[];

  @IsOptional()
  @IsObject()
  sensitivity_analysis?: any;

  @IsOptional()
  @IsNumber()
  execution_time_ms?: number;
}