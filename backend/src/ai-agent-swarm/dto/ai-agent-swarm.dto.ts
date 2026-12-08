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
  ArrayMinSize,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  SwarmTopology,
  SwarmStatus,
  AgentRole,
  ConsensusAlgorithm,
  TaskStatus,
  MessageType,
} from '../entities/ai-agent-swarm.entity';

export class CreateSwarmDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(SwarmTopology)
  topology?: SwarmTopology;

  @IsOptional()
  @IsObject()
  topologyConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  coordinationConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  consensusConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  resourceLimits?: Record<string, any>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  maxAgents?: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SwarmAgentConfigDto)
  agents?: SwarmAgentConfigDto[];
}

export class SwarmAgentConfigDto {
  @IsUUID()
  agentId: string;

  @IsString()
  name: string;

  @IsEnum(AgentRole)
  role: AgentRole;

  @IsOptional()
  @IsObject()
  capabilities?: Record<string, any>;

  @IsOptional()
  @IsObject()
  configuration?: Record<string, any>;

  @IsOptional()
  @IsObject()
  resources?: Record<string, any>;
}

export class UpdateSwarmDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(SwarmTopology)
  topology?: SwarmTopology;

  @IsOptional()
  @IsObject()
  topologyConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  coordinationConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  consensusConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  resourceLimits?: Record<string, any>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  maxAgents?: number;

  @IsOptional()
  @IsEnum(SwarmStatus)
  status?: SwarmStatus;
}

export class SwarmQueryDto {
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsEnum(SwarmTopology)
  topology?: SwarmTopology;

  @IsOptional()
  @IsEnum(SwarmStatus)
  status?: SwarmStatus;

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
  sortBy?: 'createdAt' | 'updatedAt' | 'name' | 'status' | 'completedTaskCount';

  @IsOptional()
  @IsString()
  sortOrder?: 'ASC' | 'DESC';
}

export class SwarmResponseDto {
  id: string;
  name: string;
  description: string;
  topology: SwarmTopology;
  status: SwarmStatus;
  topologyConfig: Record<string, any>;
  coordinationConfig: Record<string, any>;
  consensusConfig: Record<string, any>;
  resourceLimits: Record<string, any>;
  metadata: Record<string, any>;
  maxAgents: number;
  currentAgentCount: number;
  completedTaskCount: number;
  failedTaskCount: number;
  startedAt: Date;
  completedAt: Date;
  organizationId: string;
  createdById: string;
  createdAt: Date;
  updatedAt: Date;
  organization?: any;
  agents?: SwarmAgentResponseDto[];
  tasks?: SwarmTaskResponseDto[];
  executions?: SwarmExecutionResponseDto[];
}

export class SwarmAgentResponseDto {
  id: string;
  swarmId: string;
  agentId: string;
  name: string;
  role: AgentRole;
  capabilities: Record<string, any>;
  configuration: Record<string, any>;
  resources: Record<string, any>;
  state: Record<string, any>;
  status: string;
  taskCount: number;
  completedTaskCount: number;
  failedTaskCount: number;
  totalCost: number;
  lastHeartbeat: Date;
  joinedAt: Date;
  leftAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export class SwarmTaskResponseDto {
  id: string;
  swarmId: string;
  parentTaskId: string;
  assignedAgentId: string;
  name: string;
  description: string;
  input: Record<string, any>;
  output: Record<string, any>;
  requirements: Record<string, any>;
  dependencies: string[];
  status: TaskStatus;
  priority: number;
  retryCount: number;
  maxRetries: number;
  startedAt: Date;
  completedAt: Date;
  error: Record<string, any>;
  metadata: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
  subTasks?: SwarmTaskResponseDto[];
}

export class SwarmMessageResponseDto {
  id: string;
  swarmId: string;
  senderId: string;
  recipientId: string;
  taskId: string;
  conversationId: string;
  messageType: MessageType;
  payload: Record<string, any>;
  metadata: Record<string, any>;
  isBroadcast: boolean;
  requiresAck: boolean;
  acknowledged: boolean;
  acknowledgedAt: Date;
  createdAt: Date;
}

export class SwarmConsensusResponseDto {
  id: string;
  swarmId: string;
  proposalId: string;
  proposal: string;
  proposalData: Record<string, any>;
  algorithm: ConsensusAlgorithm;
  algorithmConfig: Record<string, any>;
  status: string;
  votes: Record<string, any>[];
  result: Record<string, any>;
  requiredVotes: number;
  receivedVotes: number;
  votingStartedAt: Date;
  votingEndedAt: Date;
  decidedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export class SwarmExecutionResponseDto {
  id: string;
  swarmId: string;
  name: string;
  input: Record<string, any>;
  output: Record<string, any>;
  configuration: Record<string, any>;
  status: string;
  triggeredBy: string;
  startedAt: Date;
  completedAt: Date;
  totalTasks: number;
  completedTasks: number;
  failedTasks: number;
  totalCost: number;
  metrics: Record<string, any>;
  error: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
}

export class CreateTaskDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsObject()
  input?: Record<string, any>;

  @IsOptional()
  @IsObject()
  requirements?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  dependencies?: string[];

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  priority?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(10)
  maxRetries?: number;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class UpdateTaskDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsObject()
  input?: Record<string, any>;

  @IsOptional()
  @IsObject()
  requirements?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  dependencies?: string[];

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  priority?: number;

  @IsOptional()
  @IsEnum(TaskStatus)
  status?: TaskStatus;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class AssignTaskDto {
  @IsUUID()
  agentId: string;
}

export class ExecuteSwarmDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsObject()
  input?: Record<string, any>;

  @IsOptional()
  @IsObject()
  configuration?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateTaskDto)
  tasks?: CreateTaskDto[];
}

export class SendMessageDto {
  @IsUUID()
  senderId: string;

  @IsOptional()
  @IsUUID()
  recipientId?: string;

  @IsOptional()
  @IsUUID()
  taskId?: string;

  @IsOptional()
  @IsUUID()
  conversationId?: string;

  @IsEnum(MessageType)
  messageType: MessageType;

  @IsObject()
  payload: Record<string, any>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @IsOptional()
  @IsBoolean()
  isBroadcast?: boolean;

  @IsOptional()
  @IsBoolean()
  requiresAck?: boolean;
}

export class CreateConsensusDto {
  @IsString()
  proposalId: string;

  @IsOptional()
  @IsString()
  proposal?: string;

  @IsOptional()
  @IsObject()
  proposalData?: Record<string, any>;

  @IsOptional()
  @IsEnum(ConsensusAlgorithm)
  algorithm?: ConsensusAlgorithm;

  @IsOptional()
  @IsObject()
  algorithmConfig?: Record<string, any>;

  @IsOptional()
  @IsNumber()
  @Min(1)
  requiredVotes?: number;

  @IsOptional()
  @IsNumber()
  @Min(1000)
  timeoutMs?: number;
}

export class VoteConsensusDto {
  @IsString()
  voterId: string;

  @IsBoolean()
  vote: boolean;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class SwarmTemplateResponseDto {
  id: string;
  name: string;
  description: string;
  topologyConfig: Record<string, any>;
  agentRoles: Record<string, any>[];
  coordinationConfig: Record<string, any>;
  consensusConfig: Record<string, any>;
  taskTemplates: Record<string, any>[];
  resourceLimits: Record<string, any>;
  metadata: Record<string, any>;
  isPublic: boolean;
  usageCount: number;
  rating: number;
  organizationId: string;
  createdById: string;
  createdAt: Date;
  updatedAt: Date;
}

export class CreateSwarmTemplateDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsObject()
  topologyConfig: Record<string, any>;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AgentRoleConfigDto)
  agentRoles: AgentRoleConfigDto[];

  @IsOptional()
  @IsObject()
  coordinationConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  consensusConfig?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @IsObject({ each: true })
  taskTemplates?: Record<string, any>[];

  @IsOptional()
  @IsObject()
  resourceLimits?: Record<string, any>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;
}

export class AgentRoleConfigDto {
  @IsString()
  name: string;

  @IsEnum(AgentRole)
  role: AgentRole;

  @IsOptional()
  @IsNumber()
  @Min(1)
  count?: number;

  @IsOptional()
  @IsObject()
  capabilities?: Record<string, any>;

  @IsOptional()
  @IsObject()
  configuration?: Record<string, any>;

  @IsOptional()
  @IsObject()
  resources?: Record<string, any>;
}

export class SwarmMetricsDto {
  swarmId: string;
  totalAgents: number;
  activeAgents: number;
  idleAgents: number;
  totalTasks: number;
  completedTasks: number;
  failedTasks: number;
  pendingTasks: number;
  inProgressTasks: number;
  averageTaskDuration: number;
  totalCost: number;
  messagesPerSecond: number;
  consensusRounds: number;
  consensusSuccessRate: number;
  uptime: number;
}

export class SwarmHealthDto {
  swarmId: string;
  status: SwarmStatus;
  healthy: boolean;
  issues: Array<{ type: string; severity: 'low' | 'medium' | 'high' | 'critical'; message: string }>;
  agentHealth: Array<{ agentId: string; status: string; lastHeartbeat: Date; taskQueue: number }>;
  resourceUtilization: Record<string, number>;
  lastCheck: Date;
}