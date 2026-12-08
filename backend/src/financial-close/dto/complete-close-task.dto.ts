import { IsIn, IsOptional, IsString } from 'class-validator';
import type { CloseTaskStatus } from '../entities/close-task.entity';

export class CompleteCloseTaskDto {
  @IsOptional()
  @IsIn(['pending', 'in_progress', 'done', 'blocked'])
  status?: CloseTaskStatus;

  @IsOptional()
  @IsString()
  evidence?: string;
}
