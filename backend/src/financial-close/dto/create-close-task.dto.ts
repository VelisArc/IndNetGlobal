import { IsDateString, IsIn, IsOptional, IsString } from 'class-validator';
import type { CloseTaskStatus } from '../entities/close-task.entity';

export class CreateCloseTaskDto {
  @IsString()
  name!: string;

  @IsString()
  category!: string; // gl, ar, ap, inventory, tax, ...

  @IsOptional()
  @IsIn(['pending', 'in_progress', 'done', 'blocked'])
  status?: CloseTaskStatus;

  @IsOptional()
  @IsString()
  assigneeId?: string;

  @IsOptional()
  @IsDateString()
  dueDate?: string;

  @IsOptional()
  @IsString()
  evidence?: string;
}
