import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { ConnectorInstanceEntity } from './connector-instance.entity';
import { Organization } from '../../iam/entities/organization.entity';

export enum HealthStatus {
  HEALTHY = 'healthy',
  DEGRADED = 'degraded',
  UNHEALTHY = 'unhealthy',
  UNKNOWN = 'unknown',
  MAINTENANCE = 'maintenance',
}

@Entity('integration_connector_health')
@Index(['instanceId', 'status'])
@Index(['organizationId', 'status'])
@Index(['checkedAt'])
export class ConnectorHealthEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  instanceId: string;

  @ManyToOne(() => ConnectorInstanceEntity, instance => instance.healthChecks, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'instanceId' })
  instance: ConnectorInstanceEntity;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({
    type: 'enum',
    enum: HealthStatus,
    default: HealthStatus.UNKNOWN,
  })
  @Index()
  status: HealthStatus;

  @Column({ type: 'jsonb', nullable: true })
  checks: Array<{
    name: string;
    type: 'connectivity' | 'authentication' | 'authorization' | 'rate_limit' | 'data_quality' | 'performance' | 'custom';
    status: 'pass' | 'warn' | 'fail' | 'skip';
    message: string;
    durationMs: number;
    timestamp: Date;
    metadata: Record<string, any>;
    threshold?: {
      warning: number;
      critical: number;
      unit: 'ms' | 'percent' | 'count' | 'bytes';
    };
    actualValue?: number;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  metrics: {
    responseTimeMs: number;
    responseTimeP50Ms: number;
    responseTimeP95Ms: number;
    responseTimeP99Ms: number;
    successRate: number;
    errorRate: number;
    throughputRps: number;
    availabilityPercent: number;
    consecutiveSuccesses: number;
    consecutiveFailures: number;
    lastSuccessAt: Date | null;
    lastFailureAt: Date | null;
  };

  @Column({ type: 'jsonb', nullable: true })
  details: {
    endpoint: string;
    method: string;
    statusCode: number;
    responseSizeBytes: number;
    requestHeaders: Record<string, string>;
    responseHeaders: Record<string, string>;
    authenticationValid: boolean;
    rateLimitRemaining: number;
    rateLimitResetAt: Date | null;
    quotaUsedPercent: number;
    serverVersion: string;
    supportedFeatures: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  issues: Array<{
    id: string;
    severity: 'info' | 'warning' | 'critical';
    code: string;
    title: string;
    description: string;
    impact: string;
    recommendation: string;
    detectedAt: Date;
    resolvedAt: Date | null;
    autoResolvable: boolean;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  recommendations: Array<{
    priority: 'high' | 'medium' | 'low';
    category: 'performance' | 'reliability' | 'security' | 'cost' | 'maintenance';
    title: string;
    description: string;
    action: string;
    estimatedImpact: string;
    effort: 'low' | 'medium' | 'high';
  }>;

  @Column({ type: 'timestamp', nullable: false })
  @Index()
  checkedAt: Date;

  @Column({ type: 'int', default: 1 })
  version: number;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}