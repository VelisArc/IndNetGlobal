import { Type, Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import {
  RESOURCE_TYPES,
  TASK_PRIORITIES,
  TASK_STATUSES,
} from './entities/operation-task.entity';
import type {
  ResourceType,
  TaskPriority,
  TaskStatus,
} from './entities/operation-task.entity';

export class ChecklistDto {
  @IsUUID() id: string;
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(300)
  text: string;
  @IsBoolean() done: boolean;
}
export class CreateTaskDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  title: string;
  @IsOptional() @IsString() @MaxLength(10000) description?: string;
  @IsOptional() @IsIn(TASK_PRIORITIES) priority?: TaskPriority;
  @IsOptional() @IsUUID() assignee_id?: string | null;
  @IsOptional() @IsDateString({ strict: true }) due_at?: string | null;
  @IsOptional() @IsUUID() blocked_by_id?: string | null;
  @IsOptional() @IsIn(RESOURCE_TYPES) resource_type?: ResourceType;
  @IsOptional() @IsUUID() resource_id?: string;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ArrayUnique((item: ChecklistDto) => item.id)
  @ValidateNested({ each: true })
  @Type(() => ChecklistDto)
  checklist?: ChecklistDto[];
}
export class UpdateTaskDto {
  @IsInt() @Min(1) version: number;
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  title?: string;
  @IsOptional() @IsString() @MaxLength(10000) description?: string;
  @IsOptional() @IsIn(TASK_STATUSES) status?: TaskStatus;
  @IsOptional() @IsIn(TASK_PRIORITIES) priority?: TaskPriority;
  @IsOptional() @IsUUID() assignee_id?: string | null;
  @IsOptional() @IsDateString({ strict: true }) due_at?: string | null;
  @IsOptional() @IsUUID() blocked_by_id?: string | null;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ArrayUnique((item: ChecklistDto) => item.id)
  @ValidateNested({ each: true })
  @Type(() => ChecklistDto)
  checklist?: ChecklistDto[];
}
export class TaskQueryDto {
  @IsOptional() @IsIn(TASK_STATUSES) status?: TaskStatus;
  @IsOptional() @IsIn(TASK_PRIORITIES) priority?: TaskPriority;
  @IsOptional() @IsUUID() assignee_id?: string;
  @IsOptional() @IsIn(['true', 'false']) mine?: string;
  @IsOptional() @IsIn(['true', 'false']) overdue?: string;
  @IsOptional() @IsString() @MaxLength(200) q?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100000) page = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit = 25;
}
export class CommentDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  message: string;
}
export class SignalDto {
  @IsIn([
    'purchase_order',
    'shipment',
    'inventory',
    'inbound_plan',
    'inbound_return',
    'invoice',
    'stocktake',
    'geo_lead',
    'compliance_checklist',
  ])
  resource_type: ResourceType;
  @IsUUID() resource_id: string;
}
export class BulkUpdateTasksDto {
  @IsArray()
  @ArrayMaxSize(100)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  task_ids: string[];
  @IsOptional() @IsIn(TASK_STATUSES) status?: TaskStatus;
  @IsOptional() @IsIn(TASK_PRIORITIES) priority?: TaskPriority;
  @IsOptional() @IsUUID() assignee_id?: string | null;
}
export class EventQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100000) page = 1;
}
export class ScorecardQueryDto {
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  since?: string;
}
