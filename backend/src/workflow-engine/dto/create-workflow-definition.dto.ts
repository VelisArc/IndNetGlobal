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

export const WORKFLOW_STEP_TYPE_VALUES = [
  'action',
  'approval',
  'condition',
  'delay',
  'webhook',
  'notification',
  'transform',
  'script',
] as const;

export const WORKFLOW_STATUS_VALUES = [
  'draft',
  'active',
  'inactive',
  'archived',
] as const;

/** A single step of a workflow definition. */
export class WorkflowStepDto {
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  id: string;

  @IsEnum(WORKFLOW_STEP_TYPE_VALUES)
  type: string;

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @IsOptional()
  @IsObject()
  config?: Record<string, any>;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  next_on_approve?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  next_on_reject?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  next_on_condition_true?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  next_on_condition_false?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  assignee_role?: string;

  @IsOptional()
  @IsUUID()
  assignee_user_id?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(525600)
  due_in_minutes?: number;
}

/**
 * Payload of `POST /workflow/definitions`.
 *
 * `steps` is optional so that a definition can be drafted first and filled in
 * later; the workspace UI creates the empty draft first.
 */
export class CreateWorkflowDefinitionDto {
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  name: string;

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
