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
import { WorkflowInstance } from './workflow-instance.entity';

export enum WorkflowCategory {
  PROCUREMENT = 'procurement',
  APPROVAL = 'approval',
  ONBOARDING = 'onboarding',
  COMPLIANCE = 'compliance',
  FINANCE = 'finance',
  OPERATIONS = 'operations',
  CUSTOM = 'custom',
}

export enum WorkflowStatus {
  DRAFT = 'draft',
  PUBLISHED = 'published',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
}

export enum TriggerType {
  MANUAL = 'manual',
  SCHEDULED = 'scheduled',
  EVENT = 'event',
  WEBHOOK = 'webhook',
  API = 'api',
}

@Entity('workflow_definitions')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'category'])
@Index(['organizationId', 'name'], { unique: true })
export class WorkflowDefinition {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100, unique: true })
  name: string;

  @Column({ type: 'varchar', length: 255 })
  displayName: string;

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

  @Column({ type: 'jsonb', nullable: true })
  bpmnXml: string;

  @Column({ type: 'jsonb', nullable: true })
  nodes: Array<{
    id: string;
    type: 'start' | 'end' | 'task' | 'gateway' | 'event' | 'subprocess';
    label: string;
    config: Record<string, any>;
    position: { x: number; y: number };
  }>;

  @Column({ type: 'jsonb', nullable: true })
  edges: Array<{
    id: string;
    source: string;
    target: string;
    label?: string;
    condition?: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  variables: Array<{
    name: string;
    type: 'string' | 'number' | 'boolean' | 'object' | 'array' | 'date';
    required: boolean;
    default?: any;
    description: string;
    scope: 'global' | 'local';
  }>;

  @Column({ type: 'jsonb', nullable: true })
  triggers: Array<{
    type: TriggerType;
    config: Record<string, any>;
    enabled: boolean;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  sla: {
    defaultTimeoutMinutes?: number;
    escalationTimeoutMinutes?: number;
    businessHoursOnly?: boolean;
    timezone?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  permissions: {
    viewers: Array<{ type: 'user' | 'role' | 'team'; identifier: string }>;
    editors: Array<{ type: 'user' | 'role' | 'team'; identifier: string }>;
    executors: Array<{ type: 'user' | 'role' | 'team'; identifier: string }>;
    admins: Array<{ type: 'user' | 'role' | 'team'; identifier: string }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ type: 'uuid' })
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'updated_by_id' })
  updatedBy: User;

  @Column({ type: 'uuid', nullable: true })
  updatedById: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => WorkflowInstance, (instance) => instance.definition)
  instances: WorkflowInstance[];
}