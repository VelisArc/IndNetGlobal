import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToOne,
  OneToMany,
} from 'typeorm';
import { AiAgentTemplate } from './ai-agent-template.entity';
import { AiAgentVersion } from './ai-agent-version.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { AiAgentReview } from './ai-agent-review.entity';
import { AiAgentExecution } from './ai-agent-execution.entity';
import { AiAgentConfiguration } from './ai-agent-configuration.entity';

export enum InstallationStatus {
  PENDING = 'pending',
  INSTALLING = 'installing',
  ACTIVE = 'active',
  PAUSED = 'paused',
  ERROR = 'error',
  UNINSTALLING = 'uninstalling',
  UNINSTALLED = 'uninstalled',
  UPDATING = 'updating',
  ROLLING_BACK = 'rolling_back',
}

export enum InstallationSource {
  MARKETPLACE = 'marketplace',
  PRIVATE_REGISTRY = 'private_registry',
  LOCAL = 'local',
  GIT = 'git',
  DOCKER = 'docker',
  CUSTOM = 'custom',
}

@Entity('ai_agent_installations')
@Index(['organizationId', 'status'])
@Index(['templateId', 'status'])
@Index(['versionId', 'status'])
@Index(['installedBy', 'status'])
@Index(['organizationId', 'templateId'], { unique: true })
export class AiAgentInstallation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({
    type: 'simple-enum',
    enum: InstallationStatus,
    default: InstallationStatus.PENDING,
  })
  status: InstallationStatus;

  @Column({
    type: 'simple-enum',
    enum: InstallationSource,
    default: InstallationSource.MARKETPLACE,
  })
  source: InstallationSource;

  @Column({ type: 'simple-json', default: '{}' })
  sourceDetails: {
    registryUrl?: string;
    gitUrl?: string;
    gitBranch?: string;
    gitCommit?: string;
    dockerImage?: string;
    dockerTag?: string;
    localPath?: string;
    customMetadata?: Record<string, any>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  configuration: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  secrets: Record<string, string>;

  @Column({ type: 'simple-json', default: '{}' })
  environmentVariables: Record<string, string>;

  @Column({ type: 'simple-json', default: '{}' })
  resources: {
    cpu: string;
    memory: string;
    storage: string;
    gpu?: number;
    replicas: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  networking: {
    ports: Array<{
      name: string;
      port: number;
      targetPort: number;
      protocol: 'TCP' | 'UDP';
    }>;
    ingress: Array<{
      hostname: string;
      path: string;
      tls: boolean;
      annotations: Record<string, string>;
    }>;
    serviceMesh: {
      enabled: boolean;
      sidecar: boolean;
      mtls: boolean;
    };
  };

  @Column({ type: 'simple-json', default: '{}' })
  scheduling: {
    nodeSelector: Record<string, string>;
    tolerations: Array<{
      key: string;
      operator: 'Exists' | 'Equal';
      value?: string;
      effect: 'NoSchedule' | 'PreferNoSchedule' | 'NoExecute';
    }>;
    affinity: {
      nodeAffinity: Record<string, any>;
      podAffinity: Record<string, any>;
      podAntiAffinity: Record<string, any>;
    };
    priorityClassName?: string;
  };

  @Column({ type: 'simple-json', default: '{}' })
  autoscaling: {
    enabled: boolean;
    minReplicas: number;
    maxReplicas: number;
    metrics: Array<{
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
  };

  @Column({ type: 'simple-json', default: '{}' })
  monitoring: {
    enabled: boolean;
    metricsPort: number;
    metricsPath: string;
    alerts: Array<{
      name: string;
      expression: string;
      severity: 'critical' | 'warning' | 'info';
      annotations: Record<string, string>;
      labels: Record<string, string>;
    }>;
    dashboards: string[];
    logging: {
      level: 'debug' | 'info' | 'warn' | 'error';
      format: 'json' | 'text';
      output: 'stdout' | 'file' | 'syslog';
      rotation: {
        maxSize: string;
        maxFiles: number;
        maxAge: string;
      };
    };
    tracing: {
      enabled: boolean;
      samplingRate: number;
      exporter: 'jaeger' | 'zipkin' | 'otlp' | 'console';
      endpoint?: string;
    };
  };

  @Column({ type: 'simple-json', default: '{}' })
  backup: {
    enabled: boolean;
    schedule: string;
    retention: {
      daily: number;
      weekly: number;
      monthly: number;
      yearly: number;
    };
    storage: {
      type: 's3' | 'gcs' | 'azure' | 'local' | 'nfs';
      bucket?: string;
      region?: string;
      path?: string;
      credentials?: Record<string, string>;
    };
    encryption: {
      enabled: boolean;
      algorithm: string;
      keyId?: string;
    };
  };

  @Column({ type: 'simple-json', default: '{}' })
  security: {
    runAsNonRoot: boolean;
    runAsUser?: number;
    runAsGroup?: number;
    fsGroup?: number;
    readOnlyRootFilesystem: boolean;
    allowPrivilegeEscalation: boolean;
    capabilities: {
      drop: string[];
      add: string[];
    };
    seccompProfile: 'runtime/default' | 'unconfined' | 'localhost';
    appArmorProfile?: string;
  };

  @Column({ nullable: true })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ nullable: true })
  templateId: string;

  @ManyToOne(() => AiAgentTemplate, (template) => template.installations, {
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'template_id' })
  template: AiAgentTemplate;

  @Column({ nullable: true })
  versionId: string;

  @ManyToOne(() => AiAgentVersion)
  @JoinColumn({ name: 'version_id' })
  version: AiAgentVersion;

  @Column({ nullable: true })
  installedBy: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'installed_by' })
  installer: User;

  @Column({ nullable: true })
  updatedBy: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'updated_by' })
  updater: User;

  @Column({ nullable: true })
  installedAt: Date;

  @Column({ nullable: true })
  activatedAt: Date;

  @Column({ nullable: true })
  lastExecutedAt: Date;

  @Column({ nullable: true })
  lastErrorAt: Date;

  @Column('text', { nullable: true })
  lastError: string;

  @Column({ type: 'simple-json', default: '{}' })
  health: {
    status: 'healthy' | 'degraded' | 'unhealthy' | 'unknown';
    lastCheck: Date;
    checks: Array<{
      name: string;
      status: 'pass' | 'fail' | 'warn';
      message: string;
      timestamp: Date;
      duration: number;
    }>;
    uptime: number;
    restarts: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  metrics: {
    totalExecutions: number;
    successfulExecutions: number;
    failedExecutions: number;
    averageExecutionTime: number;
    totalCost: number;
    currentCost: number;
    budgetLimit?: number;
    budgetAlertThreshold: number;
    costBreakdown: Record<string, number>;
    latencyPercentiles: {
      p50: number;
      p75: number;
      p90: number;
      p95: number;
      p99: number;
    };
    throughput: {
      requestsPerSecond: number;
      requestsPerMinute: number;
      requestsPerHour: number;
    };
    errorRate: number;
    availability: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  billing: {
    plan: string;
    billingCycle: 'monthly' | 'yearly' | 'usage';
    pricePerUnit: number;
    includedUnits: number;
    usedUnits: number;
    overageUnits: number;
    currentPeriodStart: Date;
    currentPeriodEnd: Date;
    nextBillingDate: Date;
    paymentMethodId?: string;
    invoiceId?: string;
    status: 'active' | 'past_due' | 'canceled' | 'trialing' | 'incomplete';
  };

  @Column({ type: 'simple-json', default: '{}' })
  integrations: {
    webhooks: Array<{
      id: string;
      url: string;
      events: string[];
      secret: string;
      active: boolean;
      retryPolicy: {
        maxRetries: number;
        backoffMultiplier: number;
        initialDelay: number;
      };
    }>;
    apis: Array<{
      id: string;
      name: string;
      baseUrl: string;
      authType: 'none' | 'api_key' | 'bearer' | 'oauth2' | 'basic';
      credentials: Record<string, string>;
      rateLimit: {
        requests: number;
        window: string;
      };
    }>;
    eventBus: {
      enabled: boolean;
      topics: string[];
      consumerGroup: string;
    };
  };

  @Column({ type: 'simple-json', default: '{}' })
  featureFlags: Record<string, boolean>;

  @Column({ type: 'simple-json', default: '{}' })
  abTesting: {
    enabled: boolean;
    experiments: Array<{
      id: string;
      name: string;
      variant: string;
      weight: number;
      startDate: Date;
      endDate?: Date;
    }>;
  };

  @OneToOne(() => AiAgentReview, (review) => review.installation)
  review: AiAgentReview;

  @OneToMany(() => AiAgentExecution, (execution) => execution.installation)
  executions: AiAgentExecution[];

  @OneToMany(() => AiAgentConfiguration, (config) => config.installation)
  configurations: AiAgentConfiguration[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}