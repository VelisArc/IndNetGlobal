import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { NODE_TYPES, TASK_STATUSES } from '../entities';

/** Trigger kinds a graph workflow can be started by. */
export const WORKFLOW_GRAPH_TRIGGER_TYPES = [
  'manual',
  'scheduled',
  'event',
  'webhook',
  'api',
  'condition',
] as const;

/** Lifecycle states of a graph workflow. */
export const WORKFLOW_GRAPH_STATUSES = [
  'draft',
  'active',
  'paused',
  'deprecated',
  'archived',
] as const;

/** Terminal states of an execution. */
export const WORKFLOW_GRAPH_EXECUTION_STATUSES = [
  'pending',
  'running',
  'waiting',
  'completed',
  'failed',
  'cancelled',
] as const;

/** A node of a workflow graph. */
export class WorkflowGraphNodeDto {
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  id: string;

  @IsIn(NODE_TYPES)
  type: string;

  @IsString()
  @MinLength(1)
  @MaxLength(255)
  name: string;

  @IsOptional()
  @IsObject()
  config?: Record<string, any>;

  @IsOptional()
  @IsObject()
  position?: { x: number; y: number };

  @IsOptional()
  @IsObject()
  inputSchema?: Record<string, any>;

  @IsOptional()
  @IsObject()
  outputSchema?: Record<string, any>;
}

/** A directed edge between two nodes of a workflow graph. */
export class WorkflowGraphEdgeDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  id?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  source: string;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  target: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  sourcePort?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  targetPort?: string;

  @IsOptional()
  @IsObject()
  condition?: Record<string, any>;
}

/** The editable graph of a workflow. */
export class WorkflowGraphPayloadDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => WorkflowGraphNodeDto)
  nodes: WorkflowGraphNodeDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => WorkflowGraphEdgeDto)
  edges?: WorkflowGraphEdgeDto[];

  @IsOptional()
  @IsObject()
  variables?: Record<string, any>;
}

/** Payload of `POST /workflow-engine/workflows`. */
export class CreateWorkflowDto {
  @IsString()
  @MinLength(2)
  @MaxLength(255)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  category?: string;

  @IsOptional()
  @IsIn(WORKFLOW_GRAPH_TRIGGER_TYPES)
  triggerType?: string;

  @IsOptional()
  @IsObject()
  triggerConfig?: Record<string, any>;

  @IsObject()
  @ValidateNested()
  @Type(() => WorkflowGraphPayloadDto)
  definition: WorkflowGraphPayloadDto;

  @IsOptional()
  @IsObject()
  variables?: Record<string, any>;

  @IsOptional()
  @IsInt()
  @Min(60)
  @Max(86_400)
  timeoutSeconds?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10)
  maxRetries?: number;

  @IsOptional()
  @IsObject()
  tags?: Record<string, any>;
}

/** Payload of `PUT /workflow-engine/workflows/:id`. */
export class UpdateWorkflowDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(255)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  category?: string;

  @IsOptional()
  @IsObject()
  triggerConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  variables?: Record<string, any>;

  @IsOptional()
  @IsInt()
  @Min(60)
  @Max(86_400)
  timeoutSeconds?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10)
  maxRetries?: number;

  @IsOptional()
  @IsObject()
  tags?: Record<string, any>;
}

/** Payload of `POST /workflow-engine/workflows/:id/publish`. */
export class PublishWorkflowDto {
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  changelog?: string;
}

/** Payload of `POST /workflow-engine/workflows/:id/version`. */
export class CreateWorkflowVersionDto {
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  changelog?: string;
}

/** Payload of `POST /workflow-engine/workflows/:id/execute`. */
export class ExecuteWorkflowDto {
  @IsOptional()
  @IsObject()
  inputData?: Record<string, any>;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  correlationId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  triggeredBy?: string;

  @IsOptional()
  @IsObject()
  triggerPayload?: Record<string, any>;
}

/** Payload of `POST /workflow-engine/schedules`. */
export class CreateScheduleDto {
  @IsUUID()
  workflowId: string;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name: string;

  @IsString()
  @MinLength(9)
  @MaxLength(100)
  cronExpression: string;

  @IsOptional()
  @IsObject()
  triggerConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  inputData?: Record<string, any>;
}

/** Payload of `PUT /workflow-engine/schedules/:id/toggle`. */
export class ToggleScheduleDto {
  @IsBoolean()
  isActive: boolean;
}

/** Payload of `POST /workflow-engine/tasks/:id/complete`. */
export class CompleteTaskDto {
  @IsOptional()
  @IsObject()
  resultData?: Record<string, any>;
}

/** Payload of `POST /workflow-engine/tasks/:id/reject`. */
export class RejectTaskDto {
  @IsString()
  @MinLength(2)
  @MaxLength(2000)
  reason: string;
}

/** Payload of `POST /workflow-engine/tasks/:id/comments`. */
export class TaskCommentDto {
  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  content: string;
}

/** Payload of `POST /workflow-engine/tasks/:id/attachments`. */
export class TaskAttachmentDto {
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  file_name: string;

  @IsString()
  @MinLength(1)
  @MaxLength(500)
  file_url: string;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  mime_type: string;

  @IsInt()
  @Min(0)
  @Max(104_857_600)
  file_size: number;
}

/** Query parameters of `GET /workflow-engine/workflows`. */
export class WorkflowListQueryDto {
  @IsOptional()
  @IsIn(WORKFLOW_GRAPH_STATUSES)
  status?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  category?: string;

  @IsOptional()
  @IsIn(WORKFLOW_GRAPH_TRIGGER_TYPES)
  triggerType?: string;

  @IsOptional()
  @IsString()
  page?: string;

  @IsOptional()
  @IsString()
  limit?: string;
}

/** Query parameters of `GET /workflow-engine/executions`. */
export class ExecutionListQueryDto {
  @IsOptional()
  @IsUUID()
  workflowId?: string;

  @IsOptional()
  @IsIn(WORKFLOW_GRAPH_EXECUTION_STATUSES)
  status?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  correlationId?: string;

  @IsOptional()
  @IsString()
  page?: string;

  @IsOptional()
  @IsString()
  limit?: string;
}

/** Query parameters of `GET /workflow-engine/tasks`. */
export class TaskListQueryDto {
  @IsOptional()
  @IsIn(TASK_STATUSES)
  status?: string;

  @IsOptional()
  @IsUUID()
  assigneeId?: string;

  @IsOptional()
  @IsUUID()
  executionId?: string;

  @IsOptional()
  @IsString()
  mine?: string;
}

/** Query parameters of `GET /workflow-engine/schedules`. */
export class ScheduleListQueryDto {
  @IsOptional()
  @IsUUID()
  workflowId?: string;
}

/** Query parameters of `GET /workflow-engine/workflows/:id/analytics`. */
export class WorkflowAnalyticsQueryDto {
  @IsOptional()
  @IsString()
  days?: string;
}
