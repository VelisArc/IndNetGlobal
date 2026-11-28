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
import { WorkflowNode } from './workflow-node.entity';

export enum WorkflowTaskStatus {
  PENDING = 'pending',
  ASSIGNED = 'assigned',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  SKIPPED = 'skipped',
  EXPIRED = 'expired',
  DELEGATED = 'delegated',
}

export enum WorkflowTaskPriority {
  LOW = 'low',
  NORMAL = 'normal',
  HIGH = 'high',
  URGENT = 'urgent',
}

@Entity('workflow_tasks')
@Index(['organization_id', 'workflow_instance_id'])
@Index(['organization_id', 'status'])
@Index(['organization_id', 'assignee_id'])
@Index(['organization_id', 'due_date'])
@Index(['workflow_instance_id', 'node_id'])
export class WorkflowTask {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  task_number: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: WorkflowTaskStatus,
    default: WorkflowTaskStatus.PENDING,
  })
  status: WorkflowTaskStatus;

  @Column({
    type: 'enum',
    enum: WorkflowTaskPriority,
    default: WorkflowTaskPriority.NORMAL,
  })
  priority: WorkflowTaskPriority;

  @Column({ type: 'uuid' })
  @Index()
  workflow_instance_id: string;

  @ManyToOne(() => WorkflowInstance, (wi) => wi.tasks)
  @JoinColumn({ name: 'workflow_instance_id' })
  workflow_instance: WorkflowInstance;

  @Column({ type: 'uuid' })
  @Index()
  node_id: string;

  @ManyToOne(() => WorkflowNode, { nullable: true })
  @JoinColumn({ name: 'node_id' })
  node: WorkflowNode;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  assignee_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'assignee_id' })
  assignee: User;

  @Column({ type: 'jsonb', nullable: true })
  assigned_users: Array<{
    user_id: string;
    role: string;
    assigned_at: Date;
  }>;

  @Column({ type: 'timestamp', nullable: true })
  assigned_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  @Index()
  due_date: Date;

  @Column({ type: 'timestamp', nullable: true })
  started_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  completed_at: Date;

  @Column({ type: 'uuid', nullable: true })
  completed_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'completed_by_id' })
  completed_by: User;

  @Column({ type: 'jsonb', nullable: true })
  output_data: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  form_data: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  comments: string;

  @Column({ type: 'int', default: 0 })
  retry_count: number;

  @Column({ type: 'timestamp', nullable: true })
  escalated_at: Date;

  @Column({ type: 'uuid', nullable: true })
  escalated_to_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'escalated_to_id' })
  escalated_to: User;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  // Computed properties
  get is_overdue(): boolean {
    if (!this.due_date || this.status === WorkflowTaskStatus.COMPLETED || this.status === WorkflowTaskStatus.CANCELLED || this.status === WorkflowTaskStatus.SKIPPED) {
      return false;
    }
    return new Date(this.due_date) < new Date();
  }

  get duration_minutes(): number | null {
    if (!this.started_at || !this.completed_at) return null;
    return Math.floor((new Date(this.completed_at).getTime() - new Date(this.started_at).getTime()) / (1000 * 60));
  }
}