import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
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
import {
  WorkflowStepDto,
  WORKFLOW_STATUS_VALUES,
} from './create-workflow-definition.dto';

export { WORKFLOW_STATUS_VALUES } from './create-workflow-definition.dto';

/** Payload of `PATCH /workflow/definitions/:id`. */
export class UpdateWorkflowDefinitionDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @IsEnum(WORKFLOW_STATUS_VALUES)
  status?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => WorkflowStepDto)
  steps?: WorkflowStepDto[];

  @IsOptional()
  @IsObject()
  config?: Record<string, any>;

  @IsOptional()
  @IsBoolean()
  is_default?: boolean;
}

/** Query parameters of `GET /workflow/definitions`. */
export class WorkflowDefinitionQueryDto {
  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsString()
  is_default?: string;

  @IsOptional()
  @IsString()
  q?: string;

  @IsOptional()
  @IsString()
  page?: string;

  @IsOptional()
  @IsString()
  limit?: string;

  @IsOptional()
  @IsString()
  sort_by?: string;

  @IsOptional()
  @IsString()
  sort_order?: string;
}

/** Payload of `POST /workflow/executions`. */
export class StartWorkflowDto {
  @IsUUID()
  definition_id: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  entity_type?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  entity_id?: string;

  @IsOptional()
  @IsObject()
  input?: Record<string, any>;
}

/** Actions a workspace member may take on the current step of an execution. */
export const WORKFLOW_ACTIONS = [
  'approve',
  'reject',
  'delegate',
  'complete',
  'skip',
  'fail',
] as const;

export class WorkflowActionDto {
  @IsEnum(WORKFLOW_ACTIONS)
  action: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  comments?: string;

  @IsOptional()
  @IsObject()
  output?: Record<string, any>;

  /** User the approval is handed over to when the action is `delegate`. */
  @IsOptional()
  @IsUUID()
  delegate_to_user_id?: string;
}
