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
import { WorkflowNode } from './workflow-node.entity';
import { WorkflowTransition } from './workflow-transition.entity';
import { WorkflowInstance } from './workflow-instance.entity';

export enum WorkflowCategory {
  APPROVAL = 'approval',
  ONBOARDING = 'onboarding',
  PROCUREMENT = 'procurement',
  HR = 'hr',
  FINANCE = 'finance',
  IT = 'it',
  OPERATIONS = 'operations',
  QUALITY = 'quality',
  COMPLIANCE = 'compliance',
  CUSTOM = 'custom',
}

export enum WorkflowStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
}

export enum WorkflowTriggerType {
  MANUAL = 'manual',
  EVENT = 'event',
  SCHEDULE = 'schedule',
  API = 'api',
  WEBHOOK = 'webhook',
  FORM_SUBMISSION = 'form_submission',
}

@Entity('workflow_definitions')
@Index(['organization_id', 'code'], { unique: true })
@Index(['organization_id', 'status'])
@Index(['organization_id', 'category'])
@Index(['organization_id', 'created_by_id'])
export class WorkflowDefinition {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  code: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: WorkflowCategory,
    default: WorkflowCategory.CUSTOM,
  })
  category: WorkflowCategory;

  @Column({
    type: 'enum',
    enum: WorkflowStatus,
    default: WorkflowStatus.DRAFT,
  })
  status: WorkflowStatus;

  @Column({ type: 'int', default: 1 })
  version: number;

  @Column({ type: 'boolean', default: false })
  is_template: boolean;

  @Column({ type: 'jsonb', nullable: true })
  trigger_config: {
    type: WorkflowTriggerType;
    event_name?: string;
    schedule_cron?: string;
    form_id?: string;
    conditions?: Record<string, any>;
  };

  @Column({ type: 'jsonb', nullable: true })
  variables: Array<{
    name: string;
    type: 'string' | 'number' | 'boolean' | 'date' | 'object' | 'array';
    required: boolean;
    default?: any;
    description: string;
    validation?: Record<string, any>;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  global_settings: {
    timeout_hours?: number;
    max_retries?: number;
    retry_delay_minutes?: number;
    allow_parallel_instances?: boolean;
    notification_enabled?: boolean;
    audit_enabled?: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  ui_config: {
    canvas_width?: number;
    canvas_height?: number;
    grid_size?: number;
    theme?: string;
  };

  @Column({ type: 'uuid', nullable: true })
  @Index()
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ type: 'uuid', nullable: true })
  approved_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approved_by_id' })
  approved_by: User;

  @Column({ type: 'timestamp', nullable: true })
  approved_at: Date;

  @Column({ type: 'uuid', nullable: true })
  published_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'published_by_id' })
  published_by: User;

  @Column({ type: 'timestamp', nullable: true })
  published_at: Date;

  @Column({ type: 'text', nullable: true })
  changelog: string;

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

  @OneToMany(() => WorkflowNode, (node) => node.workflow_definition)
  nodes: WorkflowNode[];

  @OneToMany(() => WorkflowTransition, (transition) => transition.workflow_definition)
  transitions: WorkflowTransition[];

  @OneToMany(() => WorkflowInstance, (instance) => instance.workflow_definition)
  instances: WorkflowInstance[];

  // Computed properties
  get is_active(): boolean {
    return this.status === WorkflowStatus.ACTIVE;
  }

  get is_draft(): boolean {
    return this.status === WorkflowStatus.DRAFT;
  }
}