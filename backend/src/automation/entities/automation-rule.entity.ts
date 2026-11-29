import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type AutomationOperator =
  | 'exists'
  | 'not_exists'
  | 'eq'
  | 'neq'
  | 'in'
  | 'not_in'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'contains'
  | 'not_contains'
  | 'starts_with'
  | 'ends_with'
  | 'truthy'
  | 'falsy';

export const AUTOMATION_OPERATORS: AutomationOperator[] = [
  'exists',
  'not_exists',
  'eq',
  'neq',
  'in',
  'not_in',
  'gt',
  'gte',
  'lt',
  'lte',
  'contains',
  'not_contains',
  'starts_with',
  'ends_with',
  'truthy',
  'falsy',
];

export interface AutomationCondition {
  /** Dotted path resolved against the event context, e.g. `data.total_amount`. */
  field: string;
  op: AutomationOperator;
  value?: any;
}

export interface AutomationConditionGroup {
  all?: Array<AutomationCondition | AutomationConditionGroup>;
  any?: Array<AutomationCondition | AutomationConditionGroup>;
}

export const AUTOMATION_ACTION_TYPES = [
  'notify_roles',
  'notify_user',
  'create_operations_task',
  'emit_webhook',
] as const;
export type AutomationActionType = (typeof AUTOMATION_ACTION_TYPES)[number];

export interface AutomationAction {
  type: AutomationActionType;
  /** Text fields support `{{data.path}}` placeholders resolved at execution. */
  title?: string;
  body?: string;
  description?: string;
  priority?: string;
  channel?: 'in_app' | 'email' | 'both';
  roles?: string[];
  user_id?: string | null;
  assignee_id?: string | null;
  due_in_hours?: number;
}

@Entity('automation_rules')
@Index('IDX_automation_rules_org_event', [
  'organization_id',
  'trigger_event',
  'is_active',
])
export class AutomationRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 160 })
  name: string;

  @Column({ length: 500, default: '' })
  description: string;

  /** Domain event topic, or `*` for every workspace event. */
  @Column({ length: 80 })
  trigger_event: string;

  @Column({ default: true })
  is_active: boolean;

  /** Higher priority rules are evaluated first (0-1000). */
  @Column({ type: 'integer', default: 50 })
  priority: number;

  @Column({ type: 'simple-json' })
  conditions: AutomationConditionGroup;

  @Column({ type: 'simple-json' })
  actions: AutomationAction[];

  /** Minimum seconds between two executions of this rule. */
  @Column({ type: 'integer', default: 0 })
  cooldown_seconds: number;

  /** Safety valve: executions of this rule inside a rolling 24h window. */
  @Column({ type: 'integer', default: 200 })
  max_runs_per_day: number;

  @Column({ type: 'integer', default: 0 })
  run_count: number;

  @Column({ type: 'integer', default: 0 })
  failure_count: number;

  @Column({ nullable: true })
  last_run_at: Date | null;

  @Column({ type: 'text', nullable: true })
  last_error: string | null;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @Column({ default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}