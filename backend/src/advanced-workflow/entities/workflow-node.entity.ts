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
import { WorkflowDefinition } from './workflow-definition.entity';

export enum NodeType {
  START = 'start',
  END = 'end',
  TASK = 'task',
  APPROVAL = 'approval',
  DECISION = 'decision',
  PARALLEL = 'parallel',
  MERGE = 'merge',
  SUBPROCESS = 'subprocess',
  TIMER = 'timer',
  SCRIPT = 'script',
  WEBHOOK = 'webhook',
  EMAIL = 'email',
  NOTIFICATION = 'notification',
  FORM = 'form',
  INTEGRATION = 'integration',
  WAIT = 'wait',
  TERMINATE = 'terminate',
}

export enum TaskAssignmentType {
  USER = 'user',
  ROLE = 'role',
  GROUP = 'group',
  DYNAMIC = 'dynamic',
  PREVIOUS_ACTOR = 'previous_actor',
  INITIATOR = 'initiator',
  MANAGER = 'manager',
}

@Entity('workflow_nodes')
@Index(['workflow_definition_id', 'node_id'], { unique: true })
@Index(['workflow_definition_id', 'type'])
export class WorkflowNode {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  @Index()
  node_id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: NodeType,
  })
  type: NodeType;

  @Column({ type: 'int', default: 0 })
  x_position: number;

  @Column({ type: 'int', default: 0 })
  y_position: number;

  @Column({ type: 'int', default: 100 })
  width: number;

  @Column({ type: 'int', default: 80 })
  height: number;

  @Column({ type: 'jsonb', nullable: true })
  config: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  assignment: {
    type: TaskAssignmentType;
    value?: string;
    expression?: string;
    fallback_user_id?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  due_date_config: {
    type: 'fixed' | 'relative' | 'business_days';
    value?: number;
    unit?: 'hours' | 'days' | 'weeks';
    calendar_id?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  escalation: {
    enabled: boolean;
    levels: Array<{
      after_hours: number;
      action: 'reassign' | 'notify' | 'escalate_to_manager';
      assignee?: string;
      notify_users?: string[];
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  retry_config: {
    enabled: boolean;
    max_attempts: number;
    delay_minutes: number;
    backoff_multiplier: number;
    retry_on: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  form_config: {
    form_id: string;
    mode: 'view' | 'edit' | 'readonly';
    prefill_mapping?: Record<string, string>;
  };

  @Column({ type: 'jsonb', nullable: true })
  integration_config: {
    connector_id: string;
    operation: string;
    input_mapping: Record<string, string>;
    output_mapping: Record<string, string>;
    error_handling: 'continue' | 'retry' | 'fail';
  };

  @Column({ type: 'jsonb', nullable: true })
  script_config: {
    language: 'javascript' | 'python' | 'groovy';
    code: string;
    timeout_seconds: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  notification_config: {
    template_id: string;
    channels: Array<'email' | 'in_app' | 'sms' | 'slack' | 'teams'>;
    recipients: string[];
    subject_template: string;
    body_template: string;
  };

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'jsonb', nullable: true })
  validation_rules: Array<{
    field: string;
    rule: string;
    message: string;
  }>;

  @Column({ type: 'uuid' })
  @Index()
  workflow_definition_id: string;

  @ManyToOne(() => WorkflowDefinition, (wd) => wd.nodes)
  @JoinColumn({ name: 'workflow_definition_id' })
  workflow_definition: WorkflowDefinition;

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
}