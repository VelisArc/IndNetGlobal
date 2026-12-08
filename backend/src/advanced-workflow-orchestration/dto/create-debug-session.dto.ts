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
import { DebugSessionStatus, DebugStepType } from '../entities/workflow-debug-session.entity';

export class CreateDebugSessionDto {
  @IsString()
  templateId: string;

  @IsOptional()
  @IsString()
  versionId?: string;

  @IsOptional()
  @IsObject()
  inputData?: Record<string, any>;

  @IsOptional()
  @IsObject()
  breakpoints?: Record<string, any>;

  @IsOptional()
  @IsObject()
  watchExpressions?: Record<string, any>;
}

export class UpdateDebugSessionDto {
  @IsOptional()
  @IsEnum(DebugSessionStatus)
  status?: DebugSessionStatus;

  @IsOptional()
  @IsObject()
  currentState?: Record<string, any>;

  @IsOptional()
  @IsObject()
  outputData?: Record<string, any>;

  @IsOptional()
  @IsObject()
  errorInfo?: Record<string, any>;
}

export class DebugSessionQueryDto {
  @IsOptional()
  @IsUUID()
  templateId?: string;

  @IsOptional()
  @IsUUID()
  versionId?: string;

  @IsOptional()
  @IsEnum(DebugSessionStatus)
  status?: DebugSessionStatus;

  @IsOptional()
  @IsUUID()
  createdById?: string;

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
  sortBy?: 'createdAt' | 'updatedAt' | 'status';

  @IsOptional()
  @IsString()
  sortOrder?: 'ASC' | 'DESC';
}

export class CreateDebugStepDto {
  @IsString()
  sessionId: string;

  @IsNumber()
  stepNumber: number;

  @IsEnum(DebugStepType)
  stepType: DebugStepType;

  @IsOptional()
  @IsString()
  nodeId?: string;

  @IsOptional()
  @IsObject()
  inputData?: Record<string, any>;

  @IsOptional()
  @IsObject()
  outputData?: Record<string, any>;

  @IsOptional()
  @IsObject()
  stateBefore?: Record<string, any>;

  @IsOptional()
  @IsObject()
  stateAfter?: Record<string, any>;

  @IsOptional()
  @IsNumber()
  durationMs?: number;

  @IsOptional()
  @IsObject()
  errorInfo?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  variablesInspected?: string[];
}

export class DebugStepQueryDto {
  @IsOptional()
  @IsUUID()
  sessionId?: string;

  @IsOptional()
  @IsEnum(DebugStepType)
  stepType?: DebugStepType;

  @IsOptional()
  @IsNumber()
  @Min(1)
  stepNumber?: number;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 100;

  @IsOptional()
  @IsNumber()
  @Min(0)
  offset?: number = 0;
}