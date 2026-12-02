import {
  IsString,
  IsOptional,
  IsEnum,
  IsUUID,
  IsObject,
  IsArray,
  IsNumber,
  IsBoolean,
  ValidateNested,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import {
  SignalSourceModule,
  SignalType,
  SignalSeverity,
  SignalStatus,
} from '../entities/cross-module-signal.entity';

import {
  CorrelationType,
  CorrelationStrength,
  CorrelationDirection,
  CorrelationStatus,
} from '../entities/signal-correlation.entity';

import {
  InsightType,
  InsightCategory,
  InsightPriority,
  InsightStatus,
  InsightImpactDimension,
} from '../entities/cross-module-insight.entity';

import {
  GraphNodeType,
  GraphEdgeType,
} from '../entities/knowledge-graph.entity';

import {
  PredictiveModelType,
  PredictiveModelFramework,
  PredictiveModelStatus,
  PredictionHorizon,
  PredictionGranularity,
} from '../entities/predictive-intelligence.entity';

import {
  AgentType,
  AgentCapability,
  AgentTriggerType,
  AgentStatus,
  AgentExecutionStatus,
} from '../entities/autonomous-agent.entity';

// ============================================================
// Signal DTOs
// ============================================================

export class EmitSignalDto {
  @ApiProperty({ enum: SignalSourceModule })
  @IsEnum(SignalSourceModule)
  sourceModule: SignalSourceModule;

  @ApiProperty({ enum: SignalType })
  @IsEnum(SignalType)
  signalType: SignalType;

  @ApiProperty({ enum: SignalSeverity })
  @IsEnum(SignalSeverity)
  severity: SignalSeverity;

  @ApiProperty()
  @IsString()
  title: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  entityType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  entityId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  correlationId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  payload?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  context?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  triggeredByUserId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isAutomated?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  automationRuleId?: string;
}

export class SignalFiltersDto {
  @ApiPropertyOptional({ enum: SignalSourceModule })
  @IsOptional()
  @IsEnum(SignalSourceModule)
  sourceModule?: SignalSourceModule;

  @ApiPropertyOptional({ enum: SignalType })
  @IsOptional()
  @IsEnum(SignalType)
  signalType?: SignalType;

  @ApiPropertyOptional({ enum: SignalSeverity })
  @IsOptional()
  @IsEnum(SignalSeverity)
  severity?: SignalSeverity;

  @ApiPropertyOptional({ enum: SignalStatus })
  @IsOptional()
  @IsEnum(SignalStatus)
  status?: SignalStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  entityType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  entityId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  correlationId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Date)
  startDate?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Date)
  endDate?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(1000)
  limit?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  offset?: number;
}

export class AcknowledgeSignalDto {
  @ApiProperty()
  @IsUUID()
  signalId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class ResolveSignalDto {
  @ApiProperty()
  @IsUUID()
  signalId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

// ============================================================
// Correlation DTOs
// ============================================================

export class CorrelationFiltersDto {
  @ApiPropertyOptional({ enum: CorrelationType })
  @IsOptional()
  @IsEnum(CorrelationType)
  correlationType?: CorrelationType;

  @ApiPropertyOptional({ enum: CorrelationStatus })
  @IsOptional()
  @IsEnum(CorrelationStatus)
  status?: CorrelationStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  sourceSignalId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  targetSignalId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  minConfidence?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(1000)
  limit?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  offset?: number;
}

export class ValidateCorrelationDto {
  @ApiProperty()
  @IsUUID()
  correlationId: string;

  @ApiProperty({ enum: CorrelationStatus })
  @IsEnum(CorrelationStatus)
  status: CorrelationStatus;
}

export class CreateCorrelationRuleDto {
  @ApiProperty()
  @IsString()
  id: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty({ type: [String], enum: SignalSourceModule })
  @IsArray()
  @IsEnum(SignalSourceModule, { each: true })
  sourceModules: SignalSourceModule[];

  @ApiProperty({ type: [String], enum: SignalSourceModule })
  @IsArray()
  @IsEnum(SignalSourceModule, { each: true })
  targetModules: SignalSourceModule[];

  @ApiProperty({ type: [String], enum: SignalType })
  @IsArray()
  @IsEnum(SignalType, { each: true })
  signalTypes: SignalType[];

  @ApiProperty()
  @IsNumber()
  @Min(1)
  @Max(525600) // 1 year in minutes
  timeWindowMinutes: number;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(1)
  minCorrelation: number;

  @ApiProperty({ enum: CorrelationType })
  @IsEnum(CorrelationType)
  correlationType: CorrelationType;

  @ApiProperty()
  @IsBoolean()
  enabled: boolean;
}

// ============================================================
// Insight DTOs
// ============================================================

export class InsightFiltersDto {
  @ApiPropertyOptional({ enum: InsightType })
  @IsOptional()
  @IsEnum(InsightType)
  insightType?: InsightType;

  @ApiPropertyOptional({ enum: InsightCategory })
  @IsOptional()
  @IsEnum(InsightCategory)
  category?: InsightCategory;

  @ApiPropertyOptional({ enum: InsightPriority })
  @IsOptional()
  @IsEnum(InsightPriority)
  priority?: InsightPriority;

  @ApiPropertyOptional({ enum: InsightStatus })
  @IsOptional()
  @IsEnum(InsightStatus)
  status?: InsightStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  correlationId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(1000)
  limit?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  offset?: number;
}

export class UpdateInsightStatusDto {
  @ApiProperty()
  @IsUUID()
  insightId: string;

  @ApiProperty({ enum: InsightStatus })
  @IsEnum(InsightStatus)
  status: InsightStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class CreateInsightActionDto {
  @ApiProperty()
  @IsUUID()
  insightId: string;

  @ApiProperty()
  @IsString()
  title: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: InsightPriority })
  @IsEnum(InsightPriority)
  priority: InsightPriority;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  assignedToUserId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Date)
  dueDate?: Date;
}

// ============================================================
// Knowledge Graph DTOs
// ============================================================

export class KnowledgeGraphQueryDto {
  @ApiPropertyOptional({ type: [String], enum: GraphNodeType })
  @IsOptional()
  @IsArray()
  @IsEnum(GraphNodeType, { each: true })
  nodeTypes?: GraphNodeType[];

  @ApiPropertyOptional({ type: [String], enum: GraphEdgeType })
  @IsOptional()
  @IsArray()
  @IsEnum(GraphEdgeType, { each: true })
  edgeTypes?: GraphEdgeType[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(10000)
  maxNodes?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(50000)
  maxEdges?: number;
}

export class FindPathDto {
  @ApiProperty()
  @IsUUID()
  sourceNodeId: string;

  @ApiProperty()
  @IsUUID()
  targetNodeId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  algorithm?: 'shortest' | 'all';
}

// ============================================================
// Predictive Intelligence DTOs
// ============================================================

export class CreatePredictiveModelDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: PredictiveModelType })
  @IsEnum(PredictiveModelType)
  modelType: PredictiveModelType;

  @ApiProperty({ enum: PredictiveModelFramework })
  @IsEnum(PredictiveModelFramework)
  framework: PredictiveModelFramework;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  version?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  hyperparameters?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  featureConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  targetConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  trainingConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  validationConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  dataSchema?: Record<string, any>;

  @ApiProperty({ enum: PredictionHorizon })
  @IsEnum(PredictionHorizon)
  predictionHorizon: PredictionHorizon;

  @ApiProperty({ enum: PredictionGranularity })
  @IsEnum(PredictionGranularity)
  predictionGranularity: PredictionGranularity;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  lookbackWindow?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  forecastHorizon?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  seasonalityConfig?: Record<string, any>;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  externalFactors?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  driftDetectionConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  monitoringConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  alertingConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isAutoRetrain?: boolean;
}

export class TrainModelDto {
  @ApiProperty()
  @IsUUID()
  modelId: string;
}

export class DeployModelDto {
  @ApiProperty()
  @IsUUID()
  modelId: string;
}

export class GeneratePredictionsDto {
  @ApiProperty()
  @IsUUID()
  modelId: string;

  @ApiProperty({ type: [Object] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PredictionInputDto)
  inputs: PredictionInputDto[];
}

export class PredictionInputDto {
  @ApiProperty()
  @IsString()
  entityType: string;

  @ApiProperty()
  @IsUUID()
  entityId: string;

  @ApiProperty()
  @IsObject()
  features: Record<string, any>;
}

export class CreateScenarioDto {
  @ApiProperty()
  @IsUUID()
  modelId: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsObject()
  inputOverrides: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  assumptions?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  constraints?: Record<string, any>;
}

export class CreateOptimizationJobDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  modelId?: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsString()
  algorithm: string;

  @ApiProperty()
  @IsObject()
  objectiveFunction: Record<string, any>;

  @ApiProperty()
  @IsObject()
  constraints: Record<string, any>;

  @ApiProperty()
  @IsObject()
  variables: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  initialSolution?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100000)
  maxIterations?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  convergenceThreshold?: number;
}

// ============================================================
// Autonomous Agent DTOs
// ============================================================

export class CreateAgentDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: AgentType })
  @IsEnum(AgentType)
  agentType: AgentType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  version?: string;

  @ApiPropertyOptional({ type: [String], enum: AgentCapability })
  @IsOptional()
  @IsArray()
  @IsEnum(AgentCapability, { each: true })
  capabilities?: AgentCapability[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  requiredPermissions?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  configuration?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  triggerConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  scheduleConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  eventFilters?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  signalFilters?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  correlationFilters?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  insightFilters?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  predictionFilters?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  llmConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  promptTemplates?: Record<string, string>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  systemPrompt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  tools?: Array<{
    name: string;
    description: string;
    parameters: Record<string, any>;
    required: string[];
  }>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  memoryConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  learningConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  safetyConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  guardrails?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  approvalRequirements?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  escalationRules?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  notificationRules?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  reportingConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  resourceLimits?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  retryConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  timeoutConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isAutonomous?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  requiresApproval?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isMonitored?: boolean;
}

export class DeployAgentDto {
  @ApiProperty()
  @IsUUID()
  agentId: string;
}

export class ExecuteAgentDto {
  @ApiProperty()
  @IsUUID()
  agentId: string;

  @ApiProperty({ enum: AgentTriggerType })
  @IsEnum(AgentTriggerType)
  triggerType: AgentTriggerType;

  @ApiProperty()
  @IsObject()
  payload: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  triggerId?: string;
}

export class CreateAgentChainDto {
  @ApiProperty()
  @IsUUID()
  parentAgentId: string;

  @ApiProperty()
  @IsUUID()
  childAgentId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  triggerCondition?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  inputMapping?: Record<string, string>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  outputMapping?: Record<string, string>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  executionMode?: 'sequential' | 'parallel' | 'conditional' | 'loop';

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  priority?: number;
}

export class RecordLearningEventDto {
  @ApiProperty()
  @IsUUID()
  agentId: string;

  @ApiProperty()
  @IsString()
  eventType: string;

  @ApiProperty()
  @IsObject()
  input: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  expectedOutput?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  actualOutput?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  correction?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(-1)
  @Max(1)
  reward?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  confidence?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  features?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  context?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  executionId?: string;
}

// ============================================================
// Dashboard DTOs
// ============================================================

export class DashboardStatsResponseDto {
  @ApiProperty()
  totalSignals: number;

  @ApiProperty()
  activeSignals: number;

  @ApiProperty()
  criticalSignals: number;

  @ApiProperty()
  totalCorrelations: number;

  @ApiProperty()
  validatedCorrelations: number;

  @ApiProperty()
  totalInsights: number;

  @ApiProperty()
  actionableInsights: number;

  @ApiProperty()
  knowledgeGraphNodes: number;

  @ApiProperty()
  knowledgeGraphEdges: number;

  @ApiProperty()
  deployedModels: number;

  @ApiProperty()
  activeAgents: number;

  @ApiProperty({ type: [Object] })
  recentActivity: Array<{ type: string; count: number; period: string }>;
}

export class SignalTrendResponseDto {
  @ApiProperty()
  date: string;

  @ApiProperty()
  count: number;

  @ApiProperty()
  bySeverity: Record<string, number>;
}

export class CorrelationNetworkResponseDto {
  @ApiProperty({ type: [Object] })
  nodes: Array<{ id: string; label: string; module: string; signalCount: number }>;

  @ApiProperty({ type: [Object] })
  edges: Array<{ source: string; target: string; weight: number; type: string }>;
}