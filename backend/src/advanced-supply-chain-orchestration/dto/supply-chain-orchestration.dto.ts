import {
  IsString,
  IsOptional,
  IsEnum,
  IsNumber,
  IsUUID,
  IsDateString,
  IsArray,
  Min,
  Max,
  IsBoolean,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { OrchestrationJobType, OrchestrationStatus, NodeType, ConnectionType } from '../entities';
import type { OptimizationGoal } from '../entities';

export class OrchestrationJobConfigurationDto {
  @ApiProperty()
  @IsNumber()
  timeHorizonDays: number;

  @ApiProperty({ enum: ['daily', 'weekly', 'biweekly', 'monthly'] })
  @IsEnum(['daily', 'weekly', 'biweekly', 'monthly'])
  decisionFrequency: string;

  @ApiProperty({ enum: ['cost', 'speed', 'sustainability', 'risk', 'balance'] })
  @IsEnum(['cost', 'speed', 'sustainability', 'risk', 'balance'])
  optimizationGoal: OptimizationGoal;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  constraints?: Record<string, any>;

  @ApiProperty()
  @IsNumber()
  simulationRuns: number;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(1)
  confidenceLevel: number;
}

export class CreateOrchestrationJobDto {
  @ApiProperty({ description: 'Job type', enum: OrchestrationJobType })
  @IsEnum(OrchestrationJobType)
  jobType: OrchestrationJobType;

  @ApiProperty({ description: 'Job name' })
  @IsString()
  name: string;

  @ApiPropertyOptional({ description: 'Job description' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ description: 'Job configuration' })
  @IsOptional()
  @ValidateNested()
  @Type(() => OrchestrationJobConfigurationDto)
  configuration?: OrchestrationJobConfigurationDto;

  @ApiPropertyOptional({ description: 'Job triggers', type: [Object] })
  @IsOptional()
  @IsArray()
  triggers?: Array<{
    type: 'manual' | 'scheduled' | 'event' | 'threshold';
    cronExpression?: string;
    eventType?: string;
  }>;
}

export class CreateSupplyChainNodeDto {
  @ApiProperty({ description: 'Node name' })
  @IsString()
  name: string;

  @ApiProperty({ description: 'Node type', enum: NodeType })
  @IsEnum(NodeType)
  nodeType: NodeType;

  @ApiPropertyOptional({ description: 'External system ID' })
  @IsOptional()
  @IsString()
  externalId?: string;

  @ApiPropertyOptional({ description: 'Node location' })
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  location?: {
    address?: string;
    city?: string;
    state?: string;
    country?: string;
    postalCode?: string;
    latitude?: number;
    longitude?: number;
  };

  @ApiPropertyOptional({ description: 'Node capabilities' })
  @IsOptional()
  @IsArray()
  capabilities?: Array<{
    capacity: number;
    uom: string;
    leadTimeDays: number;
    qualityRating: number;
    sustainabilityScore: number;
  }>;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  attributes?: Record<string, any>;

  @ApiPropertyOptional({ description: 'Supplier profile reference' })
  @IsOptional()
  @IsUUID()
  supplierProfileId?: string;
}

export class CreateSupplyChainConnectionDto {
  @ApiProperty({ description: 'Source node ID' })
  @IsUUID()
  sourceNodeId: string;

  @ApiProperty({ description: 'Target node ID' })
  @IsUUID()
  targetNodeId: string;

  @ApiProperty({ description: 'Connection type', enum: ConnectionType })
  @IsEnum(ConnectionType)
  connectionType: ConnectionType;

  @ApiPropertyOptional({ description: 'Connection properties' })
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  properties?: {
    leadTimeDays: number;
    capacityUnits: number;
    costPerUnit: number;
    currency: string;
    transitTimeDays: number;
    reliabilityScore: number;
    transportMode: 'road' | 'rail' | 'air' | 'sea' | 'pipeline' | 'multimodal';
    trackingEnabled: boolean;
  };
}

export class ExecuteOrchestrationJobDto {
  @ApiPropertyOptional({ description: 'Execution parameters' })
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  parameters?: Record<string, any>;

  @ApiPropertyOptional({ description: 'Run mode' })
  @IsOptional()
  @IsEnum(['simulation', 'live', 'dry_run'])
  runMode?: 'simulation' | 'live' | 'dry_run';

  @ApiPropertyOptional({ description: 'Execution time (now or future)' })
  @IsOptional()
  @IsDateString()
  scheduledAt?: string;
}

export class OrchestrationJobFilterDto {
  @ApiPropertyOptional({ enum: OrchestrationJobType })
  @IsOptional()
  @IsEnum(OrchestrationJobType)
  jobType?: OrchestrationJobType;

  @ApiPropertyOptional({ enum: OrchestrationStatus })
  @IsOptional()
  @IsEnum(OrchestrationStatus)
  status?: OrchestrationStatus;

  @ApiPropertyOptional()
  @IsDateString()
  fromDate?: string;

  @ApiPropertyOptional()
  @IsDateString()
  toDate?: string;
}

export class ExecuteOrchestrationResponseDto {
  @ApiProperty()
  executionId: string;

  @ApiProperty()
  jobId: string;

  @ApiProperty()
  status: OrchestrationStatus;

  @ApiProperty()
  recommendations: Array<{
    priority: 'high' | 'medium' | 'low';
    actionType: string;
    target: string;
    expectedImpact: number;
    confidence: number;
  }>;

  @ApiProperty()
  createdAt: Date;
}

export class OrchestrationRecommendationsDto {
  @ApiProperty()
  executionId: string;

  @ApiProperty()
  recommendations: Array<{
    priority: 'high' | 'medium' | 'low';
    actionType: string;
    target: string;
    expectedImpact: number;
    confidence: number;
    actionDetails: Record<string, any>;
  }>;

  @ApiProperty()
  totalRecommendations: number;
}

export class SupplyChainSnapshotDto {
  @ApiProperty({ description: 'Snapshot type', enum: ['state', 'model', 'hierarchy', 'performance'] })
  @IsEnum(['state', 'model', 'hierarchy', 'performance'])
  snapshotType: 'state' | 'model' | 'hierarchy' | 'performance';

  @ApiPropertyOptional({ description: 'Snapshot metadata' })
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  metadata?: {
    version: string;
    modelType?: string;
    notes?: string;
  };
}

export class OptimizeSupplyChainDto {
  @ApiProperty({ description: 'Optimization goal', enum: ['cost', 'speed', 'sustainability', 'risk', 'balance'] })
  @IsEnum(['cost', 'speed', 'sustainability', 'risk', 'balance'])
  goal: OptimizationGoal;

  @ApiProperty({ description: 'Time horizon in days' })
  @IsNumber()
  timeHorizonDays: number;

  @ApiPropertyOptional({ description: 'Constraints' })
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  constraints?: Record<string, any>;

  @ApiPropertyOptional({ description: 'Budget constraint' })
  @IsOptional()
  @IsNumber()
  budgetConstraint?: number;

  @ApiPropertyOptional({ description: 'Service level constraint' })
  @IsOptional()
  @IsNumber()
  serviceLevelConstraint?: number;

  @ApiPropertyOptional({ description: 'Sustainability target' })
  @IsOptional()
  @IsNumber()
  sustainabilityTarget?: number;
}

export class DisruptionAssessmentDto {
  @ApiProperty({ description: 'Disruption type', enum: ['supply_chain', 'demand_shock', 'weather', 'transportation', 'political', 'financial', 'natural_disaster', 'cyber_attack'] })
  @IsEnum(['supply_chain', 'demand_shock', 'weather', 'transportation', 'political', 'financial', 'natural_disaster', 'cyber_attack'])
  disruptionType: 'supply_chain' | 'demand_shock' | 'weather' | 'transportation' | 'political' | 'financial' | 'natural_disaster' | 'cyber_attack';

  @ApiProperty({ description: 'Affected node IDs' })
  @IsArray()
  @IsUUID('4', { each: true })
  affectedNodes: string[];

  @ApiProperty({ description: 'Impact severity (0-100)' })
  @IsNumber()
  @Min(0)
  @Max(100)
  impactSeverity: number;

  @ApiPropertyOptional({ description: 'Time to recover in days' })
  @IsOptional()
  @IsNumber()
  recoveryTimeDays?: number;

  @ApiPropertyOptional({ description: 'Cost impact estimate' })
  @IsOptional()
  @IsNumber()
  costImpactEstimate?: number;
}
