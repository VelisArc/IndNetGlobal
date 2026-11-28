import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToMany,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { WorkflowDefinition } from './workflow-definition.entity';
import { WorkflowNode } from './workflow-node.entity';
import { WorkflowTask } from './workflow-task.entity';

export enum InstanceStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  PAUSED = 'paused',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  TERMINATED = 'terminated',
  SUSPENDED = 'suspended',
}

@Entity('workflow_instances')
@Index(['organization_id', 'instance_number'], { unique: true })
@Index(['organization_id', 'status'])
@Index(['organization_id', 'workflow_definition_id'])
@Index(['organization_id', 'initiator_id'])
@Index(['organization_id', 'started_at'])
export class WorkflowInstance {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  instance_number: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  name: string;

  @Column({
    type: 'enum',
    enum: InstanceStatus,
    default: InstanceStatus.PENDING,
  })
  status: InstanceStatus;

  @Column({ type: 'uuid' })
  @Index()
  workflow_definition_id: string;

  @ManyToOne(() => WorkflowDefinition, (wd) => wd.instances)
  @JoinColumn({ name: 'workflow_definition_id' })
  workflow_definition: WorkflowDefinition;

  @Column({ type: 'int', default: 1 })
  workflow_version: number;

  @Column({ type: 'jsonb', nullable: true })
  initial_variables: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  current_variables: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  initiator_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'initiator_id' })
  initiator: User;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  current_node_id: string;

  @ManyToOne(() => WorkflowNode, { nullable: true })
  @JoinColumn({ name: 'current_node_id' })
  current_node: WorkflowNode;

  @Column({ type: 'jsonb', nullable: true })
  execution_path: Array<{
    node_id: string;
    node_name: string;
    entered_at: Date;
    exited_at?: Date;
    status: 'completed' | 'failed' | 'skipped' | 'active';
    assignee_id?: string;
    output?: Record<string, any>;
  }>;

  @Column({ type: 'timestamp', nullable: true })
  started_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  completed_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  paused_at: Date;

  @Column({ type: 'uuid', nullable: true })
  paused_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'paused_by_id' })
  paused_by: User;

  @Column({ type: 'timestamp', nullable: true })
  failed_at: Date;

  @Column({ type: 'text', nullable: true })
  failure_reason: string;

  @Column({ type: 'jsonb', nullable: true })
  error_details: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  retry_count: number;

  @Column({ type: 'int', default: 0 })
  total_tasks: number;

  @Column({ type: 'int', default: 0 })
  completed_tasks: number;

  @Column({ type: 'int', default: 0 })
  failed_tasks: number;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => WorkflowTask, (task) => task.workflow_instance)
  tasks: WorkflowTask[];

  // Computed properties
  get duration_seconds(): number | null {
    if (!this.started_at || !this.completed_at) return null;
    return Math.floor((new Date(this.completed_at).getTime() - new Date(this.started_at).getTime()) / 1000);
  }

  get completion_percentage(): number {
    if (this.total_tasks === 0) return 0;
    return (this.completed_tasks / this.total_tasks) * 100;
  }

  get is_active(): boolean {
    return [InstanceStatus.RUNNING, InstanceStatus.PAUSED].includes(this.status);
  }

  get is_terminal(): boolean {
    return [InstanceStatus.COMPLETED, InstanceStatus.FAILED, InstanceStatus.CANCELLED, InstanceStatus.TERMINATED].includes(this.status);
  }
}