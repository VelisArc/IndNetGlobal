import {
  IsString,
  IsOptional,
  IsEnum,
  IsNumber,
  IsBoolean,
  IsObject,
  IsArray,
  ValidateNested,
  Min,
  Max,
  IsUUID,
  Length,
  ArrayMinSize,
  IsDate,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ProcessType,
  ProcessStatus,
  ExecutionStatus,
  TaskType,
  TaskStatus,
  BotType,
  BotStatus,
  ProcessTriggerType,
} from '../entities/ipa.entity';

export class FlowNodeDto {
  @ApiProperty()
  @IsString()
  id: string;

  @ApiProperty()
  @IsEnum(TaskType)
  type: TaskType;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsObject()
  config: Record<string, any>;

  @ApiProperty()
  @IsObject()
  position: { x: number; y: number };

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  retryPolicy?: {
    maxRetries: number;
    backoffSeconds: number;
    retryOn: string[];
  };

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(86400)
  timeoutSeconds?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  compensationNodeId?: string;
}

export class FlowEdgeDto {
  @ApiProperty()
  @IsString()
  id: string;

  @ApiProperty()
  @IsString()
  source: string;

  @ApiProperty()
  @IsString()
  target: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  condition?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  label?: string;
}

export class FlowDefinitionDto {
  @ApiProperty()
  @ValidateNested({ each: true })
  @Type(() => FlowNodeDto)
  @ArrayMinSize(1)
  nodes: FlowNodeDto[];

  @ApiProperty()
  @ValidateNested({ each: true })
  @Type(() => FlowEdgeDto)
  edges: FlowEdgeDto[];

  @ApiProperty()
  @IsObject()
  variables: Record<string, any>;

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  startEvents: string[];

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  endEvents: string[];
}

export class TriggerConfigDto {
  @ApiProperty()
  @IsEnum(ProcessTriggerType)
  type: ProcessTriggerType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  scheduleCron?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  eventFilters?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  apiEndpoint?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  webhookPath?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  messageQueue?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  filePattern?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  emailConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  databaseConfig?: Record<string, any>;
}

export class SlaConfigDto {
  @ApiProperty()
  @IsNumber()
  @Min(1)
  @Max(525600)
  maxExecutionTimeMinutes: number;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  @Max(100)
  warningThresholdPercent: number;

  @ApiProperty()
  @IsBoolean()
  businessHoursOnly: boolean;

  @ApiProperty()
  @IsString()
  timezone: string;
}

export class ExecutionConfigDto {
  @ApiProperty()
  @IsNumber()
  @Min(1)
  @Max(1000)
  maxParallelExecutions: number;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  @Max(1000)
  maxParallelTasks: number;

  @ApiProperty()
  @IsObject()
  defaultRetryPolicy: {
    maxRetries: number;
    backoffSeconds: number;
  };

  @ApiProperty()
  @IsBoolean()
  checkpointEnabled: boolean;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  checkpointInterval: number;

  @ApiProperty()
  @IsBoolean()
  compensationEnabled: boolean;

  @ApiProperty()
  @IsBoolean()
  distributedExecution: boolean;
}

export class CreateProcessDto {
  @ApiProperty()
  @IsString()
  @Length(1, 255)
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 255)
  displayName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsEnum(ProcessType)
  type: ProcessType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 100)
  category?: string;

  @ApiProperty()
  @ValidateNested()
  @Type(() => FlowDefinitionDto)
  flowDefinition: FlowDefinitionDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  bpmnXml?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => TriggerConfigDto)
  triggerConfig?: TriggerConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  inputSchema?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  outputSchema?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => SlaConfigDto)
  slaConfig?: SlaConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ExecutionConfigDto)
  executionConfig?: ExecutionConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  ownerId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  stewardIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  documentation?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  documentationUrl?: string;
}

export class UpdateProcessDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 255)
  displayName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(ProcessStatus)
  status?: ProcessStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => FlowDefinitionDto)
  flowDefinition?: FlowDefinitionDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  bpmnXml?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => TriggerConfigDto)
  triggerConfig?: TriggerConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  inputSchema?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  outputSchema?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => SlaConfigDto)
  slaConfig?: SlaConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ExecutionConfigDto)
  executionConfig?: ExecutionConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  ownerId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  stewardIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  documentation?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  documentationUrl?: string;
}

export class ProcessListQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(ProcessType)
  type?: ProcessType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(ProcessStatus)
  status?: ProcessStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  ownerId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortBy?: string = 'createdAt';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortOrder?: 'asc' | 'desc' = 'desc';
}

export class ExecuteProcessDto {
  @ApiProperty()
  @IsUUID()
  processId: string;

  @ApiProperty()
  @IsObject()
  inputVariables: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(ProcessTriggerType)
  triggerType?: ProcessTriggerType = ProcessTriggerType.MANUAL;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  triggerData?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  correlationId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  parentExecutionId?: string;
}

export class ProcessExecutionListQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  processId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(ExecutionStatus)
  status?: ExecutionStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  correlationId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortBy?: string = 'createdAt';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortOrder?: 'asc' | 'desc' = 'desc';
}

export class TaskConfigDto {
  @ApiProperty()
  @IsObject()
  config: Record<string, any>;
}

export class TaskListQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  executionId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  processId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  assigneeId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(TaskStatus)
  status?: TaskStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}

export class CompleteTaskDto {
  @ApiProperty()
  @IsObject()
  outputData: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  formData?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  approvalResult?: {
    approved: boolean;
    comments: string;
  };
}

export class BotRuntimeConfigDto {
  @ApiProperty()
  @IsString()
  platform: 'uipath' | 'automation_anywhere' | 'blue_prism' | 'power_automate' | 'custom' | 'playwright' | 'selenium' | 'puppeteer';

  @ApiProperty()
  @IsString()
  version: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  executablePath?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  workingDirectory?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  environmentVariables?: Record<string, string>;

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  capabilities: string[];

  @ApiProperty()
  @IsNumber()
  @Min(1)
  @Max(100)
  maxConcurrentTasks: number;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  @Max(1440)
  idleTimeoutMinutes: number;
}

export class CredentialConfigDto {
  @ApiProperty()
  @IsString()
  type: 'vault' | 'env' | 'config' | 'key_vault' | 'secrets_manager';

  @ApiProperty()
  @IsString()
  reference: string;
}

export class CreateBotDto {
  @ApiProperty()
  @IsString()
  @Length(1, 255)
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 255)
  displayName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsEnum(BotType)
  type: BotType;

  @ApiProperty()
  @ValidateNested()
  @Type(() => BotRuntimeConfigDto)
  runtimeConfig: BotRuntimeConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => CredentialConfigDto)
  credentialConfig?: CredentialConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  ownerId?: string;
}

export class UpdateBotDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 255)
  displayName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(BotStatus)
  status?: BotStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => BotRuntimeConfigDto)
  runtimeConfig?: BotRuntimeConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => CredentialConfigDto)
  credentialConfig?: CredentialConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  ownerId?: string;
}

export class BotListQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(BotType)
  type?: BotType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(BotStatus)
  status?: BotStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}

export class TemplateParameterDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  type: string;

  @ApiProperty()
  @IsBoolean()
  required: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  defaultValue?: any;

  @ApiProperty()
  @IsString()
  description: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  validation?: Record<string, any>;
}

export class EstimatedRoiDto {
  @ApiProperty()
  @IsNumber()
  @Min(0)
  timeSavingsHoursPerMonth: number;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  costSavingsUsdPerMonth: number;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(100)
  errorReductionPercent: number;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(100)
  productivityGainPercent: number;
}

export class CreateTemplateDto {
  @ApiProperty()
  @IsString()
  @Length(1, 255)
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 255)
  displayName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsString()
  @Length(1, 100)
  category: string;

  @ApiProperty()
  @IsEnum(ProcessType)
  type: ProcessType;

  @ApiProperty()
  @IsObject()
  flowDefinition: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  inputSchema?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  outputSchema?: Record<string, any>;

  @ApiProperty()
  @ValidateNested({ each: true })
  @Type(() => TemplateParameterDto)
  @ArrayMinSize(1)
  parameters: TemplateParameterDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => EstimatedRoiDto)
  estimatedRoi?: EstimatedRoiDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  prerequisites?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;
}

export class TemplateListQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(ProcessType)
  type?: ProcessType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}

export class AnalyticsQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  processId?: string;

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  metricNames: string[];

  @ApiProperty()
  @IsDate()
  @Type(() => Date)
  fromDate: Date;

  @ApiProperty()
  @IsDate()
  @Type(() => Date)
  toDate: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  period?: string = 'day';

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  dimensions?: Record<string, any>;
}

export class ProcessResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organizationId: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  displayName: string;

  @ApiProperty()
  description: string;

  @ApiProperty()
  type: ProcessType;

  @ApiProperty()
  category: string;

  @ApiProperty()
  status: ProcessStatus;

  @ApiProperty()
  version: number;

  @ApiProperty()
  bpmnXml: string;

  @ApiProperty()
  flowDefinition: Record<string, any>;

  @ApiProperty()
  triggerConfig: Record<string, any>;

  @ApiProperty()
  inputSchema: Record<string, any>;

  @ApiProperty()
  outputSchema: Record<string, any>;

  @ApiProperty()
  slaConfig: Record<string, any>;

  @ApiProperty()
  executionConfig: Record<string, any>;

  @ApiProperty()
  tags: string[];

  @ApiProperty()
  ownerId: string;

  @ApiProperty()
  stewardIds: string[];

  @ApiProperty()
  documentation: string;

  @ApiProperty()
  documentationUrl: string;

  @ApiProperty()
  executionCount: number;

  @ApiProperty()
  successCount: number;

  @ApiProperty()
  failureCount: number;

  @ApiProperty()
  avgExecutionTimeSeconds: number;

  @ApiProperty()
  lastExecutedAt: Date;

  @ApiProperty()
  createdBy: string;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;

  @ApiProperty()
  publishedAt: Date;

  @ApiProperty()
  publishedBy: string;
}

export class ProcessExecutionResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organizationId: string;

  @ApiProperty()
  processId: string;

  @ApiProperty()
  status: ExecutionStatus;

  @ApiProperty()
  correlationId: string;

  @ApiProperty()
  parentExecutionId: string;

  @ApiProperty()
  triggerType: ProcessTriggerType;

  @ApiProperty()
  triggerData: Record<string, any>;

  @ApiProperty()
  inputVariables: Record<string, any>;

  @ApiProperty()
  outputVariables: Record<string, any>;

  @ApiProperty()
  currentNodeId: string;

  @ApiProperty()
  completedNodes: string[];

  @ApiProperty()
  failedNodes: string[];

  @ApiProperty()
  compensationStack: Array<any>;

  @ApiProperty()
  checkpointData: Record<string, any>;

  @ApiProperty()
  errorMessage: string;

  @ApiProperty()
  errorNodeId: string;

  @ApiProperty()
  errorDetails: Record<string, any>;

  @ApiProperty()
  startedAt: Date;

  @ApiProperty()
  completedAt: Date;

  @ApiProperty()
  durationSeconds: number;

  @ApiProperty()
  initiatedBy: string;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class TaskResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organizationId: string;

  @ApiProperty()
  executionId: string;

  @ApiProperty()
  processId: string;

  @ApiProperty()
  nodeId: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  type: TaskType;

  @ApiProperty()
  status: TaskStatus;

  @ApiProperty()
  config: Record<string, any>;

  @ApiProperty()
  inputData: Record<string, any>;

  @ApiProperty()
  outputData: Record<string, any>;

  @ApiProperty()
  assignedTo: string;

  @ApiProperty()
  assigneeGroup: string;

  @ApiProperty()
  priority: number;

  @ApiProperty()
  dueAt: Date;

  @ApiProperty()
  startedAt: Date;

  @ApiProperty()
  completedAt: Date;

  @ApiProperty()
  durationSeconds: number;

  @ApiProperty()
  retryCount: number;

  @ApiProperty()
  errorMessage: string;

  @ApiProperty()
  errorDetails: Record<string, any>;

  @ApiProperty()
  formData: Record<string, any>;

  @ApiProperty()
  approvalResult: Record<string, any>;

  @ApiProperty()
  botId: string;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class BotResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organizationId: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  displayName: string;

  @ApiProperty()
  description: string;

  @ApiProperty()
  type: BotType;

  @ApiProperty()
  status: BotStatus;

  @ApiProperty()
  runtimeConfig: Record<string, any>;

  @ApiProperty()
  credentialConfig: Record<string, any>;

  @ApiProperty()
  currentExecutionId: string;

  @ApiProperty()
  currentTaskId: string;

  @ApiProperty()
  lastHeartbeatAt: Date;

  @ApiProperty()
  totalExecutions: number;

  @ApiProperty()
  successfulExecutions: number;

  @ApiProperty()
  failedExecutions: number;

  @ApiProperty()
  avgExecutionTimeSeconds: number;

  @ApiProperty()
  tags: string[];

  @ApiProperty()
  ownerId: string;

  @ApiProperty()
  createdBy: string;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class TemplateResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organizationId: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  displayName: string;

  @ApiProperty()
  description: string;

  @ApiProperty()
  category: string;

  @ApiProperty()
  type: ProcessType;

  @ApiProperty()
  flowDefinition: Record<string, any>;

  @ApiProperty()
  inputSchema: Record<string, any>;

  @ApiProperty()
  outputSchema: Record<string, any>;

  @ApiProperty()
  parameters: Array<any>;

  @ApiProperty()
  estimatedRoi: Record<string, any>;

  @ApiProperty()
  prerequisites: string[];

  @ApiProperty()
  tags: string[];

  @ApiProperty()
  isSystem: boolean;

  @ApiProperty()
  isPublic: boolean;

  @ApiProperty()
  rating: number;

  @ApiProperty()
  usageCount: number;

  @ApiProperty()
  createdBy: string;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;

  @ApiProperty()
  publishedAt: Date;
}

export class AnalyticsResponseDto {
  @ApiProperty()
  metricName: string;

  @ApiProperty()
  data: Array<{
    date: Date;
    value: number;
    dimensions: Record<string, any>;
  }>;
}