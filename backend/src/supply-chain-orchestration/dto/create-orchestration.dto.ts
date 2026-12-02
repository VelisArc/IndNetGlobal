import {
  IsString,
  IsOptional,
  IsObject,
  IsArray,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class WorkflowNodeDto {
  @IsString()
  id: string;

  @IsString()
  type: string;

  @IsObject()
  config: Record<string, any>;
}

export class WorkflowEdgeDto {
  @IsString()
  source: string;

  @IsString()
  target: string;

  @IsString()
  type: string;
}

export class CreateSupplyChainOrchestrationDto {
  @IsString()
  name: string;

  @IsString()
  description: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => WorkflowNodeDto)
  workflowDefinition: {
    nodes: WorkflowNodeDto[];
    edges: WorkflowEdgeDto[];
  };

  @IsOptional()
  @IsArray()
  triggers?: Array<Record<string, any>>;

  @IsOptional()
  @IsArray()
  actions?: Array<Record<string, any>>;

  @IsOptional()
  @IsObject()
  conditions?: Record<string, any>;

  @IsOptional()
  @IsObject()
  settings?: {
    maxRetries?: number;
    retryDelaySeconds?: number;
    timeoutSeconds?: number;
    concurrencyLimit?: number;
    catchUpOnReconnect?: boolean;
  };
}