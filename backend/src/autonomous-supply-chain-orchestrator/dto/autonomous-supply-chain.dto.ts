import { IsString, IsOptional, IsEnum, IsUUID, IsObject, ValidateNested, IsArray, IsNumber, Min, Max, IsBoolean, IsDate, IsInt } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  OrchestrationStatus,
  DecisionType,
  ActionType,
  ExecutionMode,
} from '../entities/autonomous-supply-chain.entity';

export class OrchestrationObjectiveDto {
  @ApiProperty()
  @IsString()
  id: string;

  @ApiProperty()
  @IsEnum(['cost', 'service_level', 'inventory', 'sustainability', 'risk', 'speed', 'quality'])
  type: 'cost' | 'service_level' | 'inventory' | 'sustainability' | 'risk' | 'speed' | 'quality';

  @ApiProperty()
  @IsNumber()
  target: number;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(1)
  weight: number;

  @ApiProperty()
  @IsString()
  unit: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  currentValue?: number;
}

export class OrchestrationConstraintDto {
  @ApiProperty()
  @IsString()
  id: string;

  @ApiProperty()
  @IsEnum(['budget', 'capacity', 'lead_time', 'compliance', 'contract', 'sustainability', 'risk'])
  type: 'budget' | 'capacity' | 'lead_time' | 'compliance' | 'contract' | 'sustainability' | 'risk';

  @ApiProperty()
  @IsString()
  expression: string;

  @ApiProperty()
  @IsEnum(['hard', 'soft'])
  severity: 'hard' | 'soft';

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  penalty?: number;
}

export class TimeHorizonDto {
  @ApiProperty()
  @IsDate()
  @Type(() => Date)
  start: Date;

  @ApiProperty()
  @IsDate()
  @Type(() => Date)
  end: Date;

  @ApiProperty()
  @IsEnum(['hour', 'day', 'week', 'month'])
  granularity: 'hour' | 'day' | 'week' | 'month';

  @ApiProperty()
  @IsString()
  replanningFrequency: string;
}

export class ExecutionConfigDto {
  @ApiProperty()
  @IsEnum(ExecutionMode)
  mode: ExecutionMode;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  autoApproveThreshold?: number = 0.85;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  maxParallelActions?: number = 10;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  rollbackOnFailure?: boolean = true;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  notificationChannels?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  escalationRules?: Array<{
    condition: string;
    action: 'notify' | 'pause' | 'escalate' | 'rollback';
    recipients: string[];
  }>;
}

export class PlanMetadataDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  createdBy?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  approvedBy?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  version?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  businessContext?: string;
}

export class CreateOrchestrationPlanDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsEnum(['end_to_end', 'procurement', 'inventory', 'logistics', 'production', 'demand_planning', 'risk_management'])
  scope: string;

  @ApiProperty()
  @ValidateNested({ each: true })
  @Type(() => OrchestrationObjectiveDto)
  objectives: OrchestrationObjectiveDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => OrchestrationConstraintDto)
  constraints?: OrchestrationConstraintDto[];

  @ApiProperty()
  @ValidateNested()
  @Type(() => TimeHorizonDto)
  timeHorizon: TimeHorizonDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ExecutionConfigDto)
  executionConfig?: ExecutionConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => PlanMetadataDto)
  metadata?: PlanMetadataDto;
}

export class UpdateOrchestrationPlanDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(OrchestrationStatus)
  status?: OrchestrationStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => OrchestrationObjectiveDto)
  objectives?: OrchestrationObjectiveDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => OrchestrationConstraintDto)
  constraints?: OrchestrationConstraintDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => TimeHorizonDto)
  timeHorizon?: TimeHorizonDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ExecutionConfigDto)
  executionConfig?: ExecutionConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => PlanMetadataDto)
  metadata?: PlanMetadataDto;
}

export class DecisionContextDto {
  @ApiProperty()
  @IsObject()
  context: Record<string, any>;
}

export class DecisionOptionDto {
  @ApiProperty()
  @IsString()
  id: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsObject()
  predictedOutcomes: Record<string, number>;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(1)
  confidence: number;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(1)
  riskScore: number;

  @ApiProperty()
  @IsNumber()
  cost: number;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(1)
  feasibility: number;
}

export class CreateDecisionDto {
  @ApiProperty()
  @IsUUID()
  planId: string;

  @ApiProperty()
  @IsEnum(DecisionType)
  type: DecisionType;

  @ApiProperty()
  @IsString()
  title: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @ValidateNested()
  @Type(() => DecisionContextDto)
  context: DecisionContextDto;

  @ApiProperty()
  @ValidateNested({ each: true })
  @Type(() => DecisionOptionDto)
  options: DecisionOptionDto[];
}

export class DecisionActionDto {
  @ApiProperty()
  @IsUUID()
  planId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  decisionId?: string;

  @ApiProperty()
  @IsEnum(ActionType)
  type: ActionType;

  @ApiProperty()
  @IsString()
  title: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsObject()
  parameters: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  targetSystems?: Array<{
    system: string;
    endpoint: string;
    method: string;
    payload: Record<string, any>;
    authentication?: Record<string, any>;
  }>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  scheduledAt?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class OptimizationModelDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsEnum(['linear', 'integer', 'mixed_integer', 'nonlinear', 'stochastic', 'reinforcement_learning', 'genetic_algorithm', 'simulation'])
  type: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  formulation?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  trainingConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  metadata?: Record<string, any>;
}

export class DigitalTwinScenarioDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsEnum(['what_if', 'stress_test', 'optimization', 'simulation', 'forecast'])
  type: string;

  @ApiProperty()
  @ValidateNested()
  @Type(() => Object)
  configuration: Record<string, any>;
}

export class SupplyChainStateQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  entityType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  entityId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  since?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  until?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(10000)
  limit?: number = 100;
}

export class ExecutionTriggerDto {
  @ApiProperty()
  @IsUUID()
  planId: string;

  @ApiProperty()
  @IsEnum(['scheduled', 'triggered', 'manual', 'continuous'])
  triggerType: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  inputParameters?: Record<string, any>;
}