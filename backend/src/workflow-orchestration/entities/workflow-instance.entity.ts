import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { WorkflowDefinition } from './workflow-definition.entity';
import { WorkflowTask } from './workflow-task.entity';

export enum InstanceStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  PAUSED = 'paused',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  TERMINATED = 'terminated',
}

export enum InstancePriority {
  LOW = 'low',
  NORMAL = 'normal',
  HIGH = 'high',
  URGENT = 'urgent',
}

@Entity('workflow_instances')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'definitionId'])
@Index(['organizationId', 'initiatedById'])
@Index(['correlationId'])
@Index(['startedAt'])
export class WorkflowInstance {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  instanceNumber: string;

  @Column({ type: 'enum', enum: InstanceStatus, default: InstanceStatus.PENDING })
  status: InstanceStatus;

  @Column({ type: 'enum', enum: InstancePriority, default: InstancePriority.NORMAL })
  priority: InstancePriority;

  @Column({ type: 'jsonb', nullable: true })
  variables: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  output: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  context: Record<string, any>;

  @Column({ type: 'timestamp', nullable: true })
  startedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  pausedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  dueDate: Date;

  @Column({ type: 'int', nullable: true })
  durationMs: number;

  @Column({ type: 'jsonb', nullable: true })
  error: {
    message: string;
    code: string;
    nodeId?: string;
    stack?: string;
    timestamp: Date;
  };

  @Column({ type: 'int', default: 0 })
  retryCount: number;

  @Column({ type: 'int', default: 0 })
  maxRetries: number;

  @Column({ type: 'jsonb', nullable: true })
  executionPath: Array<{
    nodeId: string;
    nodeType: string;
    status: 'completed' | 'skipped' | 'failed';
    startedAt: Date;
    completedAt?: Date;
    durationMs?: number;
    output?: Record<string, any>;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  currentNodes: Array<{
    nodeId: string;
    tokenId: string;
    status: 'active' | 'waiting';
    data?: Record<string, any>;
  }>;

  @Column({ type: 'varchar', length: 255, nullable: true })
  correlationId: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  businessKey: string;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @ManyToOne(() => WorkflowDefinition, (definition) => definition.instances, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'definition_id' })
  definition: WorkflowDefinition;

  @Column({ type: 'uuid' })
  definitionId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'initiated_by_id' })
  initiatedBy: User;

  @Column({ type: 'uuid' })
  initiatedById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'completed_by_id' })
  completedBy: User;

  @Column({ type: 'uuid', nullable: true })
  completedById: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => WorkflowTask, (task) => task.instance)
  tasks: WorkflowTask[];
}