import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { AiAgentTemplate } from './ai-agent-template.entity';
import { AiAgentExecution } from './ai-agent-execution.entity';

export enum AgentVersionStatus {
  DRAFT = 'draft',
  TESTING = 'testing',
  STAGING = 'staging',
  PRODUCTION = 'production',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
}

@Entity('ai_agent_versions')
@Index(['templateId', 'version', 'status'])
@Index(['templateId', 'status'])
export class AiAgentVersion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 50 })
  version: string;

  @Column('text', { nullable: true })
  changelog: string;

  @Column({
    type: 'simple-enum',
    enum: AgentVersionStatus,
    default: AgentVersionStatus.DRAFT,
  })
  status: AgentVersionStatus;

  @Column({ type: 'simple-json', default: '{}' })
  manifest: {
    entryPoint: string;
    runtime: 'node' | 'python' | 'wasm' | 'container';
    version: string;
    files: Array<{
      path: string;
      size: number;
      checksum: string;
      type: 'code' | 'config' | 'asset' | 'model';
    }>;
    apis: Array<{
      name: string;
      endpoint: string;
      method: string;
      description: string;
      inputSchema: Record<string, any>;
      outputSchema: Record<string, any>;
    }>;
    events: Array<{
      name: string;
      description: string;
      payloadSchema: Record<string, any>;
    }>;
    schedules: Array<{
      name: string;
      cron: string;
      timezone: string;
      enabled: boolean;
    }>;
    webhooks: Array<{
      name: string;
      url: string;
      events: string[];
      secret: string;
    }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  configuration: {
    schema: Record<string, any>;
    defaults: Record<string, any>;
    validation: Record<string, any>;
    uiSchema?: Record<string, any>;
    secrets: string[];
    environmentVariables: Record<string, string>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  testResults: {
    unitTests: {
      passed: number;
      failed: number;
      coverage: number;
      duration: number;
      details: Array<{
        name: string;
        status: 'passed' | 'failed' | 'skipped';
        duration: number;
        error?: string;
      }>;
    };
    integrationTests: {
      passed: number;
      failed: number;
      duration: number;
      details: Array<{
        name: string;
        status: 'passed' | 'failed' | 'skipped';
        duration: number;
        error?: string;
      }>;
    };
    performanceTests: {
      averageLatency: number;
      p95Latency: number;
      p99Latency: number;
      throughput: number;
      errorRate: number;
      memoryUsage: number;
      cpuUsage: number;
    };
    securityScan: {
      vulnerabilities: Array<{
        severity: 'critical' | 'high' | 'medium' | 'low';
        title: string;
        description: string;
        cve?: string;
        fixed: boolean;
      }>;
      passed: boolean;
      scannedAt: Date;
    };
    compatibilityTests: {
      platformVersions: Array<{
        version: string;
        compatible: boolean;
        issues: string[];
      }>;
      dependencies: Array<{
        name: string;
        version: string;
        compatible: boolean;
        issues: string[];
      }>;
    };
  };

  @Column({ type: 'simple-json', default: '{}' })
  deployment: {
    strategy: 'blue_green' | 'rolling' | 'canary' | 'recreate';
    replicas: number;
    resources: {
      cpu: string;
      memory: string;
      storage: string;
      gpu?: number;
    };
    autoscaling: {
      enabled: boolean;
      minReplicas: number;
      maxReplicas: number;
      targetCpuUtilization: number;
      targetMemoryUtilization: number;
    };
    healthChecks: {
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
    environmentVariables: Record<string, string>;
    secrets: string[];
    volumes: Array<{
      name: string;
      type: 'emptyDir' | 'hostPath' | 'pvc' | 'configMap' | 'secret';
      mountPath: string;
      size?: string;
    }>;
  };

  @Column({ nullable: true })
  templateId: string;

  @ManyToOne(() => AiAgentTemplate, (template) => template.versions, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'template_id' })
  template: AiAgentTemplate;

  @Column({ nullable: true })
  publishedBy: string;

  @Column({ nullable: true })
  publishedAt: Date;

  @Column({ nullable: true })
  deprecatedAt: Date;

  @Column({ type: 'simple-json', default: '{}' })
  rollbackInfo: {
    previousVersionId?: string;
    reason?: string;
    rolledBackAt?: Date;
    rolledBackBy?: string;
  };

  @Column({ type: 'simple-json', default: '{}' })
  metrics: {
    totalExecutions: number;
    successfulExecutions: number;
    failedExecutions: number;
    averageExecutionTime: number;
    averageMemoryUsage: number;
    averageCpuUsage: number;
    totalCost: number;
    errorBreakdown: Record<string, number>;
    latencyPercentiles: {
      p50: number;
      p75: number;
      p90: number;
      p95: number;
      p99: number;
    };
  };

  @OneToMany(() => AiAgentExecution, (execution) => execution.version)
  executions: AiAgentExecution[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}