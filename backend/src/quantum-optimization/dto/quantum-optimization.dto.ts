import {
  IsString,
  IsOptional,
  IsEnum,
  IsNumber,
  IsBoolean,
  IsArray,
  ValidateNested,
  IsUUID,
  Min,
  Max,
  IsObject,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  OptimizationProblemType,
  QuantumBackendType,
  OptimizationAlgorithm,
  JobStatus,
  ResultQuality,
} from '../entities/quantum-optimization.entity';

export class CreateOptimizationJobDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(OptimizationProblemType)
  problemType: OptimizationProblemType;

  @IsOptional()
  @IsObject()
  problemData?: Record<string, any>;

  @IsOptional()
  @IsObject()
  constraints?: Record<string, any>;

  @IsOptional()
  @IsObject()
  objectiveFunction?: Record<string, any>;

  @IsOptional()
  @IsEnum(QuantumBackendType)
  backendType?: QuantumBackendType;

  @IsOptional()
  @IsString()
  backendName?: string;

  @IsOptional()
  @IsObject()
  backendConfig?: Record<string, any>;

  @IsOptional()
  @IsEnum(OptimizationAlgorithm)
  algorithm?: OptimizationAlgorithm;

  @IsOptional()
  @IsObject()
  algorithmConfig?: Record<string, any>;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(1000)
  numQubits?: number;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(10000)
  maxIterations?: number;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100000)
  shots?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  convergenceThreshold?: number;

  @IsOptional()
  @IsNumber()
  @Min(60)
  @Max(86400)
  timeoutSeconds?: number;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class UpdateOptimizationJobDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsObject()
  problemData?: Record<string, any>;

  @IsOptional()
  @IsObject()
  constraints?: Record<string, any>;

  @IsOptional()
  @IsObject()
  objectiveFunction?: Record<string, any>;

  @IsOptional()
  @IsEnum(QuantumBackendType)
  backendType?: QuantumBackendType;

  @IsOptional()
  @IsString()
  backendName?: string;

  @IsOptional()
  @IsObject()
  backendConfig?: Record<string, any>;

  @IsOptional()
  @IsEnum(OptimizationAlgorithm)
  algorithm?: OptimizationAlgorithm;

  @IsOptional()
  @IsObject()
  algorithmConfig?: Record<string, any>;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(1000)
  numQubits?: number;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(10000)
  maxIterations?: number;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100000)
  shots?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  convergenceThreshold?: number;

  @IsOptional()
  @IsNumber()
  @Min(60)
  @Max(86400)
  timeoutSeconds?: number;

  @IsOptional()
  @IsEnum(JobStatus)
  status?: JobStatus;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class OptimizationJobQueryDto {
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsEnum(OptimizationProblemType)
  problemType?: OptimizationProblemType;

  @IsOptional()
  @IsEnum(QuantumBackendType)
  backendType?: QuantumBackendType;

  @IsOptional()
  @IsEnum(OptimizationAlgorithm)
  algorithm?: OptimizationAlgorithm;

  @IsOptional()
  @IsEnum(JobStatus)
  status?: JobStatus;

  @IsOptional()
  @IsString()
  createdById?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @IsOptional()
  @IsString()
  sortBy?: 'createdAt' | 'updatedAt' | 'name' | 'status' | 'executionTimeSeconds';

  @IsOptional()
  @IsString()
  sortOrder?: 'ASC' | 'DESC';
}

export class OptimizationJobResponseDto {
  id: string;
  name: string;
  description: string;
  problemType: OptimizationProblemType;
  problemData: Record<string, any>;
  constraints: Record<string, any>;
  objectiveFunction: Record<string, any>;
  backendType: QuantumBackendType;
  backendName: string;
  backendConfig: Record<string, any>;
  algorithm: OptimizationAlgorithm;
  algorithmConfig: Record<string, any>;
  numQubits: number;
  maxIterations: number;
  shots: number;
  convergenceThreshold: number;
  timeoutSeconds: number;
  status: JobStatus;
  result: Record<string, any>;
  bestSolution: Record<string, any>;
  bestObjectiveValue: number;
  resultQuality: ResultQuality;
  metrics: Record<string, any>;
  error: Record<string, any>;
  startedAt: Date;
  completedAt: Date;
  executionTimeSeconds: number;
  quantumTimeSeconds: number;
  classicalTimeSeconds: number;
  costUsd: number;
  metadata: Record<string, any>;
  organizationId: string;
  createdById: string;
  createdAt: Date;
  updatedAt: Date;
  organization?: any;
  iterations?: OptimizationIterationResponseDto[];
  comparisons?: OptimizationComparisonResponseDto[];
}

export class OptimizationIterationResponseDto {
  id: string;
  jobId: string;
  iterationNumber: number;
  parameters: Record<string, any>;
  objectiveValue: number;
  solution: Record<string, any>;
  measurements: Record<string, any>;
  gradients: Record<string, any>;
  timeSeconds: number;
  quantumTimeSeconds: number;
  classicalTimeSeconds: number;
  metadata: Record<string, any>;
  createdAt: Date;
}

export class OptimizationComparisonResponseDto {
  id: string;
  jobId: string;
  classicalAlgorithm: string;
  classicalConfig: Record<string, any>;
  classicalResult: Record<string, any>;
  classicalObjectiveValue: number;
  classicalTimeSeconds: number;
  quantumAdvantage: number;
  comparisonMetrics: Record<string, any>;
  metadata: Record<string, any>;
  createdAt: Date;
}

export class CreateBackendDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(QuantumBackendType)
  type: QuantumBackendType;

  @IsOptional()
  @IsObject()
  connectionConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  credentials?: Record<string, any>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class UpdateBackendDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsObject()
  connectionConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  credentials?: Record<string, any>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @IsOptional()
  @IsEnum(['available', 'busy', 'maintenance', 'offline', 'deprecated'])
  status?: string;
}

export class BackendResponseDto {
  id: string;
  name: string;
  description: string;
  type: QuantumBackendType;
  connectionConfig: Record<string, any>;
  credentials: Record<string, any>;
  status: string;
  numQubits: number;
  qubitTopology: Record<string, any>;
  gateFidelities: Record<string, any>;
  coherenceTimes: Record<string, any>;
  supportedGates: string[];
  supportedAlgorithms: string[];
  pricing: Record<string, any>;
  rateLimits: Record<string, any>;
  metadata: Record<string, any>;
  lastCalibratedAt: Date;
  lastStatusCheck: Date;
  organizationId: string;
  createdById: string;
  createdAt: Date;
  updatedAt: Date;
}

export class CreateCircuitDto {
  @IsOptional()
  @IsUUID()
  jobId?: string;

  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsObject()
  circuitData: Record<string, any>;

  @IsOptional()
  @IsObject()
  parameters?: Record<string, any>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class CircuitResponseDto {
  id: string;
  jobId: string;
  name: string;
  description: string;
  circuitData: Record<string, any>;
  parameters: Record<string, any>;
  numQubits: number;
  depth: number;
  gateCounts: Record<string, number>;
  metadata: Record<string, any>;
  organizationId: string;
  createdById: string;
  createdAt: Date;
  updatedAt: Date;
}

export class CreateTemplateDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(OptimizationProblemType)
  problemType: OptimizationProblemType;

  @IsObject()
  problemTemplate: Record<string, any>;

  @IsOptional()
  @IsObject()
  defaultAlgorithmConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  defaultBackendConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  parameterRanges?: Record<string, any>;

  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;
}

export class TemplateResponseDto {
  id: string;
  name: string;
  description: string;
  problemType: OptimizationProblemType;
  problemTemplate: Record<string, any>;
  defaultAlgorithmConfig: Record<string, any>;
  defaultBackendConfig: Record<string, any>;
  parameterRanges: Record<string, any>;
  isPublic: boolean;
  usageCount: number;
  rating: number;
  organizationId: string;
  createdById: string;
  createdAt: Date;
  updatedAt: Date;
}

export class RunOptimizationDto {
  @IsOptional()
  @IsUUID()
  templateId?: string;

  @IsOptional()
  @IsObject()
  problemData?: Record<string, any>;

  @IsOptional()
  @IsObject()
  algorithmConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  backendConfig?: Record<string, any>;

  @IsOptional()
  @IsBoolean()
  runComparison?: boolean;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  classicalAlgorithms?: string[];
}

export class OptimizationResultDto {
  jobId: string;
  status: JobStatus;
  bestSolution: Record<string, any>;
  bestObjectiveValue: number;
  resultQuality: ResultQuality;
  executionTimeSeconds: number;
  quantumTimeSeconds: number;
  classicalTimeSeconds: number;
  costUsd: number;
  iterations: OptimizationIterationResponseDto[];
  comparisons: OptimizationComparisonResponseDto[];
  metrics: Record<string, any>;
}

export class QuantumAdvantageReportDto {
  jobId: string;
  problemType: OptimizationProblemType;
  quantumResult: {
    objectiveValue: number;
    timeSeconds: number;
    quality: ResultQuality;
  };
  classicalResults: Array<{
    algorithm: string;
    objectiveValue: number;
    timeSeconds: number;
    quality: string;
  }>;
  advantageMetrics: {
    speedup: number;
    qualityImprovement: number;
    costRatio: number;
    qubitEfficiency: number;
  };
  recommendation: string;
}

export class BenchmarkRequestDto {
  @IsEnum(OptimizationProblemType)
  problemType: OptimizationProblemType;

  @IsObject()
  problemData: Record<string, any>;

  @IsArray()
  @IsString({ each: true })
  algorithms: OptimizationAlgorithm[];

  @IsArray()
  @IsString({ each: true })
  classicalAlgorithms: string[];

  @IsOptional()
  @IsObject()
  backendConfigs?: Record<string, any>;
}

export class BenchmarkResultDto {
  problemType: OptimizationProblemType;
  problemSize: number;
  results: Array<{
    algorithm: string;
    type: 'quantum' | 'classical';
    objectiveValue: number;
    timeSeconds: number;
    successRate: number;
    costUsd: number;
  }>;
  bestQuantum: { algorithm: string; objectiveValue: number };
  bestClassical: { algorithm: string; objectiveValue: number };
  quantumAdvantage: number;
  recommendations: string[];
}