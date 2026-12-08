import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsEnum,
  IsObject,
  IsArray,
  ValidateNested,
  IsNumber,
  IsBoolean,
  Min,
  Max,
  IsUUID,
} from 'class-validator';
import { Type } from 'class-transformer';

import {
  CollaborationType,
  CollaborationStatus,
  AgentRole,
  MessageType,
} from '../entities/ai-agent-collaboration.entity';

export class ParticipantDto {
  @ApiProperty()
  @IsUUID()
  agentId: string;

  @ApiProperty({ enum: AgentRole })
  @IsEnum(AgentRole)
  role: AgentRole;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  order?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  weight?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  config?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  dependencies?: string[];
}

export class HandoffRuleDto {
  @ApiProperty()
  @IsUUID()
  fromAgent: string;

  @ApiProperty()
  @IsUUID()
  toAgent: string;

  @ApiProperty()
  @IsString()
  condition: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  payloadTransform?: Record<string, any>;
}

export class OrchestrationConfigDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  maxIterations?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1000)
  timeoutMs?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  consensusThreshold?: number;

  @ApiPropertyOptional({ enum: ['majority', 'unanimous', 'weighted', 'custom'] })
  @IsOptional()
  @IsString()
  votingStrategy?: 'majority' | 'unanimous' | 'weighted' | 'custom';

  @ApiPropertyOptional({ enum: ['first', 'last', 'best_score', 'human', 'custom'] })
  @IsOptional()
  @IsString()
  conflictResolution?: 'first' | 'last' | 'best_score' | 'human' | 'custom';

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => HandoffRuleDto)
  handoffRules?: HandoffRuleDto[];

  @ApiPropertyOptional({ enum: ['concat', 'merge', 'vote', 'best', 'custom'] })
  @IsOptional()
  @IsString()
  aggregationStrategy?: 'concat' | 'merge' | 'vote' | 'best' | 'custom';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  customAggregationFn?: string;
}

export class RetryPolicyDto {
  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(10)
  maxRetries: number;

  @ApiProperty()
  @IsNumber()
  @Min(100)
  backoffMs: number;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  @Max(10)
  backoffMultiplier: number;
}

export class CommunicationConfigDto {
  @ApiPropertyOptional({ enum: ['direct', 'broadcast', 'pubsub', 'queue'] })
  @IsOptional()
  @IsString()
  protocol?: 'direct' | 'broadcast' | 'pubsub' | 'queue';

  @ApiPropertyOptional({ enum: ['json', 'text', 'structured'] })
  @IsOptional()
  @IsString()
  messageFormat?: 'json' | 'text' | 'structured';

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  encryptionEnabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  compressionEnabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => RetryPolicyDto)
  retryPolicy?: RetryPolicyDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  deadLetterQueue?: boolean;
}

export class AlertingConfigDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  onFailure?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  onTimeout?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  onConsensusFailure?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  webhookUrls?: string[];
}

export class LoggingConfigDto {
  @ApiPropertyOptional({ enum: ['debug', 'info', 'warn', 'error'] })
  @IsOptional()
  @IsString()
  level?: 'debug' | 'info' | 'warn' | 'error';

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(365)
  retentionDays?: number;
}

export class MonitoringConfigDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  traceEnabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  metricsCollection?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => AlertingConfigDto)
  alerting?: AlertingConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => LoggingConfigDto)
  logging?: LoggingConfigDto;
}

export class ParticipantSnapshotDto {
  @ApiProperty()
  @IsUUID()
  agentId: string;

  @ApiProperty({ enum: AgentRole })
  @IsEnum(AgentRole)
  role: AgentRole;

  @ApiProperty()
  @IsObject()
  config: Record<string, any>;
}

export class VersionDto {
  @ApiProperty()
  @IsString()
  version: string;

  @ApiProperty()
  @IsString()
  changelog: string;

  @ApiProperty()
  @IsString()
  createdAt: string;

  @ApiProperty()
  @IsString()
  createdBy: string;

  @ApiProperty()
  @IsBoolean()
  isActive: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ParticipantSnapshotDto)
  participantsSnapshot?: ParticipantSnapshotDto[];
}

export class VersioningConfigDto {
  @ApiProperty()
  @IsString()
  currentVersion: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => VersionDto)
  versions?: VersionDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  rollbackVersion?: string;
}

export class CreateCollaborationDto {
  @ApiProperty()
  @IsString()
  @Min(1)
  @Max(255)
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: CollaborationType })
  @IsEnum(CollaborationType)
  type: CollaborationType;

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ParticipantDto)
  participants: ParticipantDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => OrchestrationConfigDto)
  orchestration?: OrchestrationConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => CommunicationConfigDto)
  communication?: CommunicationConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => MonitoringConfigDto)
  monitoring?: MonitoringConfigDto;
}

export class UpdateCollaborationDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Min(1)
  @Max(255)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: CollaborationType })
  @IsOptional()
  @IsEnum(CollaborationType)
  type?: CollaborationType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ParticipantDto)
  participants?: ParticipantDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => OrchestrationConfigDto)
  orchestration?: OrchestrationConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => CommunicationConfigDto)
  communication?: CommunicationConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => MonitoringConfigDto)
  monitoring?: MonitoringConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class ExecuteCollaborationDto {
  @ApiProperty()
  @IsObject()
  input: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  context?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  conversationId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  workflowId?: string;
}

export class ParticipantTemplateDto {
  @ApiProperty({ enum: AgentRole })
  @IsEnum(AgentRole)
  role: AgentRole;

  @ApiProperty()
  @IsString()
  agentType: string;

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  requiredCapabilities: string[];

  @ApiProperty()
  @IsObject()
  configTemplate: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  order?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  weight?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  dependencies?: string[];
}

export class UseCaseDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  description: string;

  @ApiProperty()
  @IsString()
  industry: string;

  @ApiProperty({ enum: ['simple', 'medium', 'complex'] })
  @IsString()
  complexity: 'simple' | 'medium' | 'complex';

  @ApiProperty()
  @IsNumber()
  @Min(1)
  estimatedTimeMinutes: number;

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  prerequisites: string[];

  @ApiProperty()
  @IsObject()
  exampleInput: Record<string, any>;

  @ApiProperty()
  @IsObject()
  expectedOutput: Record<string, any>;
}

export class CreateCollaborationTemplateDto {
  @ApiProperty()
  @IsString()
  @Min(1)
  @Max(255)
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: CollaborationType })
  @IsEnum(CollaborationType)
  type: CollaborationType;

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ParticipantTemplateDto)
  participantTemplate: ParticipantTemplateDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  orchestrationTemplate?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  communicationTemplate?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  monitoringTemplate?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => UseCaseDto)
  useCases?: UseCaseDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class CollaborationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: CollaborationType })
  @IsOptional()
  @IsEnum(CollaborationType)
  type?: CollaborationType;

  @ApiPropertyOptional({ enum: CollaborationStatus })
  @IsOptional()
  @IsEnum(CollaborationStatus)
  status?: CollaborationStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  page?: number = 1;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  limit?: number = 20;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortBy?: string = 'createdAt';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortOrder?: 'ASC' | 'DESC' = 'DESC';
}

export class ExecutionQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  collaborationId?: string;

  @ApiPropertyOptional({ enum: CollaborationStatus })
  @IsOptional()
  @IsEnum(CollaborationStatus)
  status?: CollaborationStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  startDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  endDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  page?: number = 1;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  limit?: number = 20;
}

export class CollaborationResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiPropertyOptional()
  description?: string;

  @ApiProperty({ enum: CollaborationType })
  type: CollaborationType;

  @ApiProperty({ enum: CollaborationStatus })
  status: CollaborationStatus;

  @ApiProperty()
  organizationId: string;

  @ApiPropertyOptional()
  createdById?: string;

  @ApiProperty()
  participants: ParticipantDto[];

  @ApiProperty()
  orchestration: OrchestrationConfigDto;

  @ApiProperty()
  communication: CommunicationConfigDto;

  @ApiProperty()
  monitoring: MonitoringConfigDto;

  @ApiProperty()
  versioning: VersioningConfigDto;

  @ApiProperty()
  version: number;

  @ApiProperty()
  metadata: Record<string, any>;

  @ApiProperty()
  executionCount: number;

  @ApiProperty()
  successCount: number;

  @ApiProperty()
  failureCount: number;

  @ApiProperty()
  averageExecutionTimeMs: number;

  @ApiProperty()
  totalCostUsd: number;

  @ApiPropertyOptional()
  lastExecutedAt?: Date;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class ExecutionResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  collaborationId: string;

  @ApiProperty()
  organizationId: string;

  @ApiPropertyOptional()
  triggeredById?: string;

  @ApiProperty({ enum: CollaborationStatus })
  status: CollaborationStatus;

  @ApiProperty()
  input: Record<string, any>;

  @ApiProperty()
  output: Record<string, any>;

  @ApiProperty()
  executionTrace: Array<{
    step: number;
    agentId: string;
    agentRole: AgentRole;
    messageType: MessageType;
    input: Record<string, any>;
    output: Record<string, any>;
    timestamp: string;
    durationMs: number;
    costUsd: number;
    tokenUsage: Record<string, number>;
    status: string;
    error?: string;
    metadata?: Record<string, any>;
  }>;

  @ApiProperty()
  agentStates: Record<string, {
    status: string;
    currentTask?: string;
    lastOutput?: Record<string, any>;
    messageQueue: Array<{
      fromAgent: string;
      type: MessageType;
      payload: Record<string, any>;
      timestamp: string;
    }>;
  }>;

  @ApiProperty()
  consensus: {
    required: boolean;
    achieved: boolean;
    votes: Array<{
      agentId: string;
      vote: string;
      reasoning: string;
      weight: number;
      timestamp: string;
    }>;
    finalDecision: string;
    decisionTimestamp: string | null;
  };

  @ApiProperty()
  conflictResolution: {
    conflicts: Array<{
      id: string;
      agents: string[];
      issue: string;
      proposedSolutions: Array<{
        agentId: string;
        solution: Record<string, any>;
        confidence: number;
      }>;
      resolution: string;
      resolvedAt: string | null;
      resolvedBy: string | null;
    }>;
    escalatedToHuman: boolean;
    humanResolverId: string | null;
  };

  @ApiProperty()
  totalSteps: number;

  @ApiProperty()
  completedSteps: number;

  @ApiProperty()
  failedSteps: number;

  @ApiProperty()
  executionTimeMs: number;

  @ApiProperty()
  totalCostUsd: number;

  @ApiProperty()
  tokenUsage: Record<string, number>;

  @ApiPropertyOptional()
  startedAt?: Date;

  @ApiPropertyOptional()
  completedAt?: Date;

  @ApiProperty()
  createdAt: Date;
}

export class TemplateResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiPropertyOptional()
  description?: string;

  @ApiProperty({ enum: CollaborationType })
  type: CollaborationType;

  @ApiPropertyOptional()
  organizationId?: string;

  @ApiPropertyOptional()
  createdById?: string;

  @ApiProperty()
  participantTemplate: ParticipantTemplateDto[];

  @ApiProperty()
  orchestrationTemplate: Record<string, any>;

  @ApiProperty()
  communicationTemplate: Record<string, any>;

  @ApiProperty()
  monitoringTemplate: Record<string, any>;

  @ApiProperty()
  useCases: UseCaseDto[];

  @ApiProperty()
  metadata: Record<string, any>;

  @ApiProperty()
  isPublic: boolean;

  @ApiProperty()
  usageCount: number;

  @ApiProperty()
  rating: number;

  @ApiProperty()
  reviewCount: number;

  @ApiProperty()
  version: number;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class PaginatedResponseDto<T> {
  @ApiProperty()
  data: T[];

  @ApiProperty()
  total: number;

  @ApiProperty()
  page: number;

  @ApiProperty()
  limit: number;

  @ApiProperty()
  totalPages: number;
}
