import {
  IsString,
  IsOptional,
  IsEnum,
  IsObject,
  ValidateNested,
  IsArray,
  IsNumber,
  IsBoolean,
  Length,
} from 'class-validator';
import { Type } from 'class-transformer';
import { AgentVersionStatus } from '../entities/ai-agent-version.entity';

export class VersionManifestDto {
  @IsString()
  entryPoint: string;

  @IsEnum(['node', 'python', 'wasm', 'container'])
  runtime: 'node' | 'python' | 'wasm' | 'container';

  @IsString()
  version: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  files: Array<{
    path: string;
    size: number;
    checksum: string;
    type: 'code' | 'config' | 'asset' | 'model';
  }>;

  @IsArray()
  @IsOptional()
  apis?: Array<{
    name: string;
    endpoint: string;
    method: string;
    description: string;
    inputSchema: Record<string, any>;
    outputSchema: Record<string, any>;
  }>;

  @IsArray()
  @IsOptional()
  events?: Array<{
    name: string;
    description: string;
    payloadSchema: Record<string, any>;
  }>;

  @IsArray()
  @IsOptional()
  schedules?: Array<{
    name: string;
    cron: string;
    timezone: string;
    enabled: boolean;
  }>;

  @IsArray()
  @IsOptional()
  webhooks?: Array<{
    name: string;
    url: string;
    events: string[];
    secret: string;
  }>;
}

export class VersionConfigurationDto {
  @IsObject()
  @IsOptional()
  schema?: Record<string, any>;

  @IsObject()
  @IsOptional()
  defaults?: Record<string, any>;

  @IsObject()
  @IsOptional()
  validation?: Record<string, any>;

  @IsObject()
  @IsOptional()
  uiSchema?: Record<string, any>;

  @IsArray()
  @IsOptional()
  secrets?: string[];

  @IsObject()
  @IsOptional()
  environmentVariables?: Record<string, string>;
}

export class VersionDeploymentDto {
  @IsEnum(['blue_green', 'rolling', 'canary', 'recreate'])
  @IsOptional()
  strategy?: 'blue_green' | 'rolling' | 'canary' | 'recreate';

  @IsNumber()
  @IsOptional()
  replicas?: number;

  @IsObject()
  @IsOptional()
  resources?: {
    cpu: string;
    memory: string;
    storage: string;
    gpu?: number;
  };

  @IsObject()
  @IsOptional()
  autoscaling?: {
    enabled: boolean;
    minReplicas: number;
    maxReplicas: number;
    targetCpuUtilization: number;
    targetMemoryUtilization: number;
  };

  @IsObject()
  @IsOptional()
  healthChecks?: {
    liveness: {
      path: string;
      initialDelaySeconds: number;
      periodSeconds: number;
    };
    readiness: {
      path: string;
      initialDelaySeconds: number;
      periodSeconds: number;
    };
  };

  @IsObject()
  @IsOptional()
  environmentVariables?: Record<string, string>;

  @IsArray()
  @IsOptional()
  secrets?: string[];

  @IsArray()
  @IsOptional()
  volumes?: Array<{
    name: string;
    type: 'emptyDir' | 'hostPath' | 'pvc' | 'configMap' | 'secret';
    mountPath: string;
    size?: string;
  }>;
}

export class CreateVersionDto {
  @IsString()
  @Length(1, 50)
  version: string;

  @IsString()
  @IsOptional()
  changelog?: string;

  @IsEnum(AgentVersionStatus)
  @IsOptional()
  status?: AgentVersionStatus;

  @IsObject()
  @ValidateNested()
  @Type(() => VersionManifestDto)
  manifest: VersionManifestDto;

  @IsObject()
  @ValidateNested()
  @Type(() => VersionConfigurationDto)
  @IsOptional()
  configuration?: VersionConfigurationDto;

  @IsObject()
  @ValidateNested()
  @Type(() => VersionDeploymentDto)
  @IsOptional()
  deployment?: VersionDeploymentDto;
}
