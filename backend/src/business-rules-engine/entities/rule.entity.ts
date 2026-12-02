import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export enum RuleStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  PAUSED = 'paused',
  DISABLED = 'disabled',
  ARCHIVED = 'archived',
}

export enum RuleTriggerType {
  EVENT = 'event',
  SCHEDULE = 'schedule',
  WEBHOOK = 'webhook',
  MANUAL = 'manual',
}

export enum RuleActionType {
  NOTIFY = 'notify',
  WEBHOOK = 'webhook',
  EMAIL = 'email',
  SLACK = 'slack',
  UPDATE_RECORD = 'update_record',
  CHANGE_STATUS = 'change_status',
  ESCALATE = 'escalate',
}

export interface RuleCondition {
  field: string;
  operator: 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'contains' | 'in' | 'exists';
  value?: any;
  logic?: 'AND' | 'OR';
}

export interface RuleAction {
  type: RuleActionType;
  target: string;
  config?: Record<string, any>;
  order: number;
}

@Entity('business_rules')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'priority'])
export class Rule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', length: 100 })
  @Index()
  organization_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description?: string;

  @Column({ type: 'varchar', length: 30, default: RuleStatus.DRAFT })
  @Index()
  status: RuleStatus;

  @Column({ name: 'is_active', default: true })
  is_active: boolean;

  @Column({ type: 'int', default: 0 })
  priority: number;

  @Column({ name: 'trigger_type', type: 'varchar', length: 30, default: RuleTriggerType.MANUAL })
  trigger_type: RuleTriggerType;

  @Column({ name: 'trigger_config', type: 'simple-json', default: '{}' })
  trigger_config: Record<string, any>;

  @Column({ type: 'simple-json', default: '[]' })
  conditions: RuleCondition[];

  @Column({ type: 'simple-json', default: '[]' })
  actions: RuleAction[];

  @Column({ name: 'execution_count', type: 'int', default: 0 })
  execution_count: number;

  @Column({ name: 'last_executed', type: 'timestamp', nullable: true })
  last_executed: Date | null;

  @Column({ name: 'last_error', type: 'text', nullable: true })
  last_error: string | null;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}
