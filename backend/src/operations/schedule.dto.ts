import { Transform } from 'class-transformer';
import { ArrayMaxSize, ArrayUnique, IsArray, IsBoolean, IsDateString, IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, MaxLength, Min, MinLength } from 'class-validator';
import { TASK_PRIORITIES } from './entities/operation-task.entity';
import type { TaskPriority } from './entities/operation-task.entity';
import { SCHEDULE_FREQUENCIES } from './entities/operation-schedule.entity';
import type { ScheduleFrequency } from './entities/operation-schedule.entity';

export class ScheduleDto {
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString() @MinLength(1) @MaxLength(200) title: string;
  @IsString() @MaxLength(10000) description: string;
  @IsIn(TASK_PRIORITIES) priority: TaskPriority;
  @IsOptional() @IsUUID() assignee_id?: string | null;
  @IsIn(SCHEDULE_FREQUENCIES) frequency: ScheduleFrequency;
  @IsDateString({ strict: true }) @Matches(/(?:Z|[+-]\d{2}:\d{2})$/) next_due_at: string;
  @Transform(({ value }) => Array.isArray(value) ? value.map(v => typeof v === 'string' ? v.trim() : v) : value)
  @IsArray() @ArrayMaxSize(30) @ArrayUnique() @IsString({ each: true })
  @MinLength(1, { each: true }) @MaxLength(300, { each: true }) checklist: string[];
}

export class CreateScheduleDto extends ScheduleDto {
  @IsUUID() client_request_id: string;
}

export class UpdateScheduleDto extends ScheduleDto {
  @IsInt() @Min(1) version: number;
  @IsBoolean() enabled: boolean;
}
