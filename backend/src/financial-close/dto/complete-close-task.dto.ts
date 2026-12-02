import { IsIn, IsOptional, IsString } from 'class-validator';

export class CompleteCloseTaskDto {
  @IsOptional()
  @IsIn(['pending', 'in_progress', 'done', 'blocked'])
  status?: string;

  @IsOptional()
  @IsString()
  evidence?: string;
}
