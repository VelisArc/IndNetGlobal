import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { IntegrationHub } from './integration.entity';
import { IntegrationFlowEntity as IntegrationFlowEntity } from './integration-flow.entity';
import { IntegrationExecutionEntity as IntegrationExecutionEntity } from './integration-execution.entity';
import { Organization } from '../../iam/entities/organization.entity';

export enum LogLevel {
  DEBUG = 'debug',
  INFO = 'info',
  WARN = 'warn',
  ERROR = 'error',
  FATAL = 'fatal',
}

export enum LogSource {
  HUB = 'hub',
  CONNECTION = 'connection',
  FLOW = 'flow',
  EXECUTION = 'execution',
  TRANSFORMATION = 'transformation',
  CONNECTOR = 'connector',
  SCHEDULER = 'scheduler',
  MONITOR = 'monitor',
  SECURITY = 'security',
  AUDIT = 'audit',
}

@Entity('integration_hub_logs')
@Index(['hubId', 'level'])
@Index(['flowId', 'level'])
@Index(['executionId', 'level'])
@Index(['organizationId', 'level'])
@Index(['source', 'level'])
@Index(['createdAt'])
export class IntegrationLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  hubId: string;

  @ManyToOne(() => IntegrationHub, (h) => h.logs, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'hub_id' })
  hub: IntegrationHub;

  @Column({ type: 'uuid', nullable: true })
  flowId: string;

  @ManyToOne(() => IntegrationFlowEntity, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'flow_id' })
  flow: IntegrationFlowEntity;

  @Column({ type: 'uuid', nullable: true })
  executionId: string;

  @ManyToOne(() => IntegrationExecutionEntity, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'execution_id' })
  execution: IntegrationExecutionEntity;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({
    type: 'simple-enum',
    enum: LogLevel,
    default: LogLevel.INFO,
  })
  level: LogLevel;

  @Column({
    type: 'simple-enum',
    enum: LogSource,
    default: LogSource.FLOW,
  })
  source: LogSource;

  @Column({ length: 512 })
  message: string;

  @Column({ type: 'simple-json', nullable: true })
  context: Record<string, unknown>;

  @Column({ type: 'simple-json', nullable: true })
  metadata: {
    correlationId: string | null;
    traceId: string | null;
    spanId: string | null;
    userId: string | null;
    sessionId: string | null;
    requestId: string | null;
    tags: Record<string, string>;
    metrics: Record<string, number>;
  };

  @Column({ type: 'text', nullable: true })
  error: string;

  @Column({ type: 'simple-json', nullable: true })
  errorDetails: {
    code: string | null;
    stack: string | null;
    cause: string | null;
    recoverable: boolean;
  };

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}