import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';

export enum OrchestrationStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  PAUSED = 'paused',
  STOPPED = 'stopped',
  COMPLETED = 'completed',
  FAILED = 'failed',
}

@Entity('supply_chain_orchestrations')
@Index(['organizationId', 'status'])
export class SupplyChainOrchestration {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column()
  @Index()
  orchestrationId: string;

  @Column()
  name: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'jsonb' })
  workflowDefinition: {
    nodes: Array<{
      id: string;
      type: string;
      config: Record<string, any>;
    }>;
    edges: Array<{
      source: string;
      target: string;
      type: string;
    }>;
  };

  @Column({ type: 'enum', enum: OrchestrationStatus, default: OrchestrationStatus.DRAFT })
  status: OrchestrationStatus;

  @Column({ type: 'jsonb', nullable: true })
  triggers: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  actions: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  conditions: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  settings: {
    maxRetries?: number;
    retryDelaySeconds?: number;
    timeoutSeconds?: number;
    concurrencyLimit?: number;
    catchUpOnReconnect?: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  executionState: {
    currentStep?: string;
    activeNodes?: string[];
    completedNodes?: string[];
    failedNodes?: string[];
    inProgressNodes?: string[];
    lastUpdated?: Date;
    executionHistory?: Array<{
      nodeId: string;
      status: string;
      startedAt: Date;
      completedAt?: Date;
      durationMs?: number;
      error?: string;
    }>;
  };

  @Column({ nullable: true })
  createdAt: Date;

  @Column({ nullable: true })
  updatedAt: Date;

  @Column({ nullable: true })
  startedBy: string;

  @Column({ nullable: true })
  stoppedBy: string;

  @Column({ nullable: true })
  lastRunAt: Date;

  @Column({ nullable: true })
  completedAt: Date;

  @Column({ nullable: true })
  failureReason: string;
}