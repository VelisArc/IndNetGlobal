import {
  ApiPropertyOptional,
} from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsEnum,
  IsInt,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import { CodeAssistantTask, CodeAssistantStatus } from '../entities';

export class ListSessionsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: CodeAssistantTask })
  @IsOptional()
  @IsEnum(CodeAssistantTask)
  task_type?: CodeAssistantTask;

  @ApiPropertyOptional({ enum: CodeAssistantStatus })
  @IsOptional()
  @IsEnum(CodeAssistantStatus)
  status?: CodeAssistantStatus;

  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  page?: number;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  limit?: number;
}
