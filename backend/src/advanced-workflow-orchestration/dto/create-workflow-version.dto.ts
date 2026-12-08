import {
  IsString,
  IsOptional,
  IsEnum,
  IsArray,
  ValidateNested,
  IsObject,
  IsNumber,
  IsBoolean,
  IsUUID,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import { WorkflowVersionChangeType } from '../entities/workflow-version.entity';

export class CreateWorkflowVersionDto {
  @IsString()
  templateId: string;

  @IsNumber()
  version: number;

  @IsOptional()
  @IsEnum(WorkflowVersionChangeType)
  changeType?: WorkflowVersionChangeType;

  @IsOptional()
  @IsString()
  changeDescription?: string;

  @IsOptional()
  @IsObject()
  diff?: Record<string, any>;

  @IsOptional()
  @IsObject()
  snapshot?: Record<string, any>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class UpdateWorkflowVersionDto {
  @IsOptional()
  @IsString()
  changeDescription?: string;

  @IsOptional()
  @IsObject()
  diff?: Record<string, any>;

  @IsOptional()
  @IsObject()
  snapshot?: Record<string, any>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class WorkflowVersionQueryDto {
  @IsOptional()
  @IsUUID()
  templateId?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  version?: number;

  @IsOptional()
  @IsEnum(WorkflowVersionChangeType)
  changeType?: WorkflowVersionChangeType;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 50;

  @IsOptional()
  @IsNumber()
  @Min(0)
  offset?: number = 0;

  @IsOptional()
  @IsString()
  sortBy?: 'version' | 'createdAt' | 'changeType';

  @IsOptional()
  @IsString()
  sortOrder?: 'ASC' | 'DESC';
}