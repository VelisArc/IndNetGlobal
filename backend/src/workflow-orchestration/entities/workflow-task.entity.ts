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
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { WorkflowInstance } from './workflow-instance.entity';
import { WorkflowDefinition } from './workflow-definition.entity';

export enum TaskType {
  USER_TASK = 'user_task',
  SERVICE_TASK = 'service_task',
  SCRIPT_TASK = 'script_task',
  RECEIVE_TASK = 'receive_task',
  SEND_TASK = 'send_task',
  MANUAL_TASK = 'manual_task',
  BUSINESS_RULE_TASK = 'business_rule_task',
  SUBPROCESS = 'subprocess',
  CALL_ACTIVITY = 'call_activity',
}

export enum TaskStatus {
  PENDING = 'pending',
  CLAIMED = 'claimed',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  FAILED = 'failed',
  SKIPPED = 'skipped',
  CANCELLED = 'cancelled',
  ESCALATED = 'escalated',
}

export enum TaskPriority {
  LOW = 'low',
  NORMAL = 'normal',
  HIGH = 'high',
  URGENT = 'urgent',
}

@Entity('workflow_tasks')
@Index(['organizationId', 'status'])
@Index(['instanceId', 'status'])
@Index(['assigneeId', 'status'])
@Index(['definitionNodeId'])
@Index(['dueDate', 'status'])
export class WorkflowTask {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  taskNumber: string;

  @Column({ type: 'enum', enum: TaskType })
  type: TaskType;

  @Column({ type: 'enum', enum: TaskStatus, default: TaskStatus.PENDING })
  status: TaskStatus;

  @Column({ type: 'enum', enum: TaskPriority, default: TaskPriority.NORMAL })
  priority: TaskPriority;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 100 })
  definitionNodeId: string;

  @Column({ type: 'jsonb', nullable: true })
  formSchema: {
    fields: Array<{
      name: string;
      type: string;
      label: string;
      required: boolean;
      options?: Array<{ value: any; label: string }>;
      validation?: Record<string, any>;
      dependsOn?: string;
      visible?: boolean;
    }>;
    layout?: Array<{ field: string; row: number; col: number; width: number }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  formData: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  output: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  inputData: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  serviceConfig: {
    serviceName: string;
    method: string;
    params: Record<string, any>;
    timeoutMs?: number;
    retryPolicy?: {
      maxAttempts: number;
      backoffMs: number;
      backoffMultiplier: number;
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  assignment: {
    type: 'user' | 'role' | 'team' | 'expression' | 'none';
    assigneeId?: string;
    roleId?: string;
    teamId?: string;
    expression?: string;
    candidates?: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  dueDateConfig: {
    dueDate?: Date;
    durationMinutes?: number;
    businessHoursOnly?: boolean;
    timezone?: string;
    calendarId?: string;
  };

  @Column({ type: 'timestamp', nullable: true })
  dueDate: Date;

  @Column({ type: 'timestamp', nullable: true })
  claimedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  startedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date;

  @Column({ type: 'int', nullable: true })
  durationMs: number;

  @Column({ type: 'int', default: 0 })
  retryCount: number;

  @Column({ type: 'int', default: 3 })
  maxRetries: number;

  @Column({ type: 'jsonb', nullable: true })
  error: {
    message: string;
    code: string;
    stack?: string;
    timestamp: Date;
  };

  @Column({ type: 'jsonb', nullable: true })
  comments: Array<{
    userId: string;
    userName: string;
    text: string;
    timestamp: Date;
    type: 'comment' | 'system' | 'decision';
  }>;

  @Column({ type: 'jsonb', nullable: true })
  attachments: Array<{
    id: string;
    name: string;
    url: string;
    mimeType: string;
    size: number;
    uploadedBy: string;
    uploadedAt: Date;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  sla: {
    warningAt?: Date;
    breachAt?: Date;
    escalatedAt?: Date;
    escalatedTo?: string;
  };

  @ManyToOne(() => WorkflowInstance, (instance) => instance.tasks, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'instance_id' })
  instance: WorkflowInstance;

  @Column({ type: 'uuid' })
  instanceId: string;

  @ManyToOne(() => WorkflowDefinition, { onDelete: 'CASCADE' })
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
  @JoinColumn({ name: 'assignee_id' })
  assignee: User;

  @Column({ type: 'uuid', nullable: true })
  assigneeId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ type: 'uuid' })
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'completed_by_id' })
  completedBy: User;

  @Column({ type: 'uuid', nullable: true })
  completedById: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}