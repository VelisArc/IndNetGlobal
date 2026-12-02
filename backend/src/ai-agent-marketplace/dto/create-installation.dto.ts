import { IsString, IsOptional, IsEnum, IsObject, ValidateNested, IsArray, IsUUID, IsBoolean, IsNumber } from 'class-validator';
import { Type } from 'class-transformer';
import { InstallationSource } from '../entities/ai-agent-installation.entity';

export class InstallationSourceDetailsDto {
  @IsString()
  @IsOptional()
  registryUrl?: string;

  @IsString()
  @IsOptional()
  gitUrl?: string;

  @IsString()
  @IsOptional()
  gitBranch?: string;

  @IsString()
  @IsOptional()
  gitCommit?: string;

  @IsString()
  @IsOptional()
  dockerImage?: string;

  @IsString()
  @IsOptional()
  dockerTag?: string;

  @IsString()
  @IsOptional()
  localPath?: string;

  @IsObject()
  @IsOptional()
  customMetadata?: Record<string, any>;
}

export class InstallationResourcesDto {
  @IsString()
  @IsOptional()
  cpu?: string;

  @IsString()
  @IsOptional()
  memory?: string;

  @IsString()
  @IsOptional()
  storage?: string;

  @IsNumber()
  @IsOptional()
  gpu?: number;

  @IsNumber()
  @IsOptional()
  replicas?: number;
}

export class InstallationNetworkingDto {
  @IsArray()
  @IsOptional()
  ports?: Array<{
    name: string;
    port: number;
    targetPort: number;
    protocol: 'TCP' | 'UDP';
  }>;

  @IsArray()
  @IsOptional()
  ingress?: Array<{
    hostname: string;
    path: string;
    tls: boolean;
    annotations: Record<string, string>;
  }>;

  @IsObject()
  @IsOptional()
  serviceMesh?: {
    enabled: boolean;
    sidecar: boolean;
    mtls: boolean;
  };
}

export class InstallationSchedulingDto {
  @IsObject()
  @IsOptional()
  nodeSelector?: Record<string, string>;

  @IsArray()
  @IsOptional()
  tolerations?: Array<{
    key: string;
    operator: 'Exists' | 'Equal';
    value?: string;
    effect: 'NoSchedule' | 'PreferNoSchedule' | 'NoExecute';
  }>;

  @IsObject()
  @IsOptional()
  affinity?: {
    nodeAffinity: Record<string, any>;
    podAffinity: Record<string, any>;
    podAntiAffinity: Record<string, any>;
  };

  @IsString()
  @IsOptional()
  priorityClassName?: string;
}

export class InstallationAutoscalingDto {
  @IsBoolean()
  @IsOptional()
  enabled?: boolean;

  @IsNumber()
  @IsOptional()
  minReplicas?: number;

  @IsNumber()
  @IsOptional()
  maxReplicas?: number;

  @IsArray()
  @IsOptional()
  metrics?: Array<{
    type: 'resource' | 'pods' | 'object' | 'external';
    resource?: {
      name: 'cpu' | 'memory';
      target: {
        type: 'Utilization' | 'AverageValue' | 'Value';
        averageUtilization?: number;
        averageValue?: string;
        value?: string;
      };
    };
    pods?: {
      metric: { name: string; selector?: Record<string, string> };
      target: { type: 'AverageValue'; averageValue: string };
    };
    object?: {
      metric: { name: string; selector?: Record<string, string> };
      target: { type: 'Value'; value: string };
      describedObject: { apiVersion: string; kind: string; name: string };
    };
    external?: {
      metric: { name: string; selector?: Record<string, string> };
      target: { type: 'AverageValue' | 'Value'; averageValue?: string; value?: string };
    };
  }>;
}

export class InstallationMonitoringDto {
  @IsBoolean()
  @IsOptional()
  enabled?: boolean;

  @IsNumber()
  @IsOptional()
  metricsPort?: number;

  @IsString()
  @IsOptional()
  metricsPath?: string;

  @IsArray()
  @IsOptional()
  alerts?: Array<{
    name: string;
    expression: string;
    severity: 'critical' | 'warning' | 'info';
    annotations: Record<string, string>;
    labels: Record<string, string>;
  }>;

  @IsArray()
  @IsOptional()
  dashboards?: string[];

  @IsObject()
  @IsOptional()
  logging?: {
    level: 'debug' | 'info' | 'warn' | 'error';
    format: 'json' | 'text';
    output: 'stdout' | 'file' | 'syslog';
    rotation: {
      maxSize: string;
      maxFiles: number;
      maxAge: string;
    };
  };

  @IsObject()
  @IsOptional()
  tracing?: {
    enabled: boolean;
    samplingRate: number;
    exporter: 'jaeger' | 'zipkin' | 'otlp' | 'console';
    endpoint?: string;
  };
}

export class InstallationBackupDto {
  @IsBoolean()
  @IsOptional()
  enabled?: boolean;

  @IsString()
  @IsOptional()
  schedule?: string;

  @IsObject()
  @IsOptional()
  retention?: {
    daily: number;
    weekly: number;
    monthly: number;
    yearly: number;
  };

  @IsObject()
  @IsOptional()
  storage?: {
    type: 's3' | 'gcs' | 'azure' | 'local' | 'nfs';
    bucket?: string;
    region?: string;
    path?: string;
    credentials?: Record<string, string>;
  };

  @IsObject()
  @IsOptional()
  encryption?: {
    enabled: boolean;
    algorithm: string;
    keyId?: string;
  };
}

export class InstallationSecurityDto {
  @IsBoolean()
  @IsOptional()
  runAsNonRoot?: boolean;

  @IsNumber()
  @IsOptional()
  runAsUser?: number;

  @IsNumber()
  @IsOptional()
  runAsGroup?: number;

  @IsNumber()
  @IsOptional()
  fsGroup?: number;

  @IsBoolean()
  @IsOptional()
  readOnlyRootFilesystem?: boolean;

  @IsBoolean()
  @IsOptional()
  allowPrivilegeEscalation?: boolean;

  @IsObject()
  @IsOptional()
  capabilities?: {
    drop: string[];
    add: string[];
  };

  @IsEnum(['runtime/default', 'unconfined', 'localhost'])
  @IsOptional()
  seccompProfile?: 'runtime/default' | 'unconfined' | 'localhost';

  @IsString()
  @IsOptional()
  appArmorProfile?: string;
}

export class CreateInstallationDto {
  @IsUUID()
  templateId: string;

  @IsUUID()
  @IsOptional()
  versionId?: string;

  @IsEnum(InstallationSource)
  @IsOptional()
  source?: InstallationSource;

  @IsObject()
  @ValidateNested()
  @Type(() => InstallationSourceDetailsDto)
  @IsOptional()
  sourceDetails?: InstallationSourceDetailsDto;

  @IsObject()
  @IsOptional()
  configuration?: Record<string, any>;

  @IsObject()
  @IsOptional()
  secrets?: Record<string, string>;

  @IsObject()
  @IsOptional()
  environmentVariables?: Record<string, string>;

  @IsObject()
  @ValidateNested()
  @Type(() => InstallationResourcesDto)
  @IsOptional()
  resources?: InstallationResourcesDto;

  @IsObject()
  @ValidateNested()
  @Type(() => InstallationNetworkingDto)
  @IsOptional()
  networking?: InstallationNetworkingDto;

  @IsObject()
  @ValidateNested()
  @Type(() => InstallationSchedulingDto)
  @IsOptional()
  scheduling?: InstallationSchedulingDto;

  @IsObject()
  @ValidateNested()
  @Type(() => InstallationAutoscalingDto)
  @IsOptional()
  autoscaling?: InstallationAutoscalingDto;

  @IsObject()
  @ValidateNested()
  @Type(() => InstallationMonitoringDto)
  @IsOptional()
  monitoring?: InstallationMonitoringDto;

  @IsObject()
  @ValidateNested()
  @Type(() => InstallationBackupDto)
  @IsOptional()
  backup?: InstallationBackupDto;

  @IsObject()
  @ValidateNested()
  @Type(() => InstallationSecurityDto)
  @IsOptional()
  security?: InstallationSecurityDto;

  @IsObject()
  @IsOptional()
  featureFlags?: Record<string, boolean>;
}
