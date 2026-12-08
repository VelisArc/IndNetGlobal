import {
  IsString,
  IsOptional,
  IsEnum,
  IsObject,
  IsArray,
  ValidateNested,
  IsUUID,
  IsNumber,
  Min,
  Max,
  IsBoolean,
  IsDecimal,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  SwarmAgentRole,
  SwarmAgentStatus,
} from '../entities/swarm-agent.entity';

export class CreateSwarmAgentDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(SwarmAgentRole)
  role?: SwarmAgentRole;

  @IsOptional()
  @IsObject()
  capabilities?: {
    skills: string[];
    tools: string[];
    domains: string[];
    languages: string[];
    frameworks: string[];
    maxConcurrentTasks: number;
    supportedTaskTypes: string[];
  };

  @IsOptional()
  @IsObject()
  llmConfiguration?: {
    modelId: string;
    temperature: number;
    maxTokens: number;
    topP: number;
    frequencyPenalty: number;
    presencePenalty: number;
    systemPrompt?: string;
    promptTemplate?: string;
    fewShotExamples?: any[];
  };

  @IsOptional()
  @IsObject()
  reasoningConfiguration?: {
    strategy: 'chain_of_thought' | 'tree_of_thoughts' | 'graph_of_thoughts' | 'react' | 'plan_and_solve' | 'reflexion';
    maxSteps: number;
    maxDepth: number;
    branchingFactor: number;
    enableSelfCorrection: boolean;
    enableReflection: boolean;
    confidenceThreshold: number;
  };

  @IsOptional()
  @IsObject()
  memoryConfiguration?: {
    shortTermCapacity: number;
    longTermCapacity: number;
    embeddingModel: string;
    similarityThreshold: number;
    consolidationIntervalMinutes: number;
    importanceDecayRate: number;
  };

  @IsOptional()
  @IsObject()
  collaborationConfiguration?: {
    communicationProtocols: string[];
    messageFormat: 'json' | 'natural_language' | 'structured';
    maxMessageLength: number;
    responseTimeoutMs: number;
    enableBroadcast: boolean;
    enableDirectMessaging: boolean;
    enableGroupMessaging: boolean;
    trustScore: number;
    reputationWeight: number;
  };

  @IsOptional()
  @IsObject()
  resourceProfile?: {
    cpu: number;
    memory: number;
    gpu?: number;
    networkBandwidth?: number;
    storage?: number;
  };
}

export class UpdateSwarmAgentDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(SwarmAgentRole)
  role?: SwarmAgentRole;

  @IsOptional()
  @IsEnum(SwarmAgentStatus)
  status?: SwarmAgentStatus;

  @IsOptional()
  @IsObject()
  capabilities?: Record<string, any>;

  @IsOptional()
  @IsObject()
  llmConfiguration?: Record<string, any>;

  @IsOptional()
  @IsObject()
  reasoningConfiguration?: Record<string, any>;

  @IsOptional()
  @IsObject()
  memoryConfiguration?: Record<string, any>;

  @IsOptional()
  @IsObject()
  collaborationConfiguration?: Record<string, any>;

  @IsOptional()
  @IsObject()
  resourceProfile?: Record<string, any>;

  @IsOptional()
  @IsObject()
  state?: Record<string, any>;

  @IsOptional()
  @IsObject()
  performanceMetrics?: Record<string, any>;

  @IsOptional()
  @IsObject()
  health?: Record<string, any>;
}

export class SwarmAgentResponseDto {
  id: string;
  name: string;
  description: string;
  role: SwarmAgentRole;
  status: SwarmAgentStatus;
  capabilities: Record<string, any>;
  llmConfiguration: Record<string, any>;
  reasoningConfiguration: Record<string, any>;
  memoryConfiguration: Record<string, any>;
  collaborationConfiguration: Record<string, any>;
  position: {
    x: number;
    y: number;
    z: number;
    clusterId: string;
    layer: number;
  };
  connections: {
    inbound: string[];
    outbound: string[];
    bidirectional: string[];
    parentId: string | null;
    childrenIds: string[];
    peersIds: string[];
  };
  state: Record<string, any>;
  performanceMetrics: Record<string, any>;
  resourceUsage: Record<string, any>;
  health: Record<string, any>;
  activatedAt: Date | null;
  deactivatedAt: Date | null;
  deactivationReason: string | null;
  taskCount: number;
  completedTasks: number;
  failedTasks: number;
  averageLatencyMs: number;
  weight: number;
  reputationScore: number;
  organizationId: string;
  createdAt: Date;
  updatedAt: Date;
}