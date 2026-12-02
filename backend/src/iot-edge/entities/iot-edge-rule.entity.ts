import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const IOT_RULE_ACTIONS = [
  'notify',
  'webhook',
  'email',
  'sms',
  'create_ticket',
  'deactivate_device',
  'maintenance_mode',
] as const;
export type IotRuleAction = (typeof IOT_RULE_ACTIONS)[number];

export const IOT_RULE_STATUS = ['draft', 'active', 'paused', 'deleted'] as const;
export type IotRuleStatus = (typeof IOT_RULE_STATUS)[number];

export interface IotRuleCondition {
  field: string;
  operator: 'gt' | 'gte' | 'lt' | 'lte' | 'eq' | 'neq' | 'contains' | 'in';
  value: unknown;
  duration_seconds?: number;
  consecutive_count?: number;
}

export interface IotRuleActionConfig {
  type: IotRuleAction;
  target?: string;
  template?: string;
  cooldown_seconds?: number;
  [key: string]: unknown;
}

export interface IotRuleSchedule {
  timezone?: string;
  active_hours?: { start: string; end: string };
  active_days?: number[];
}

@Entity('iot_edge_rules')
@Check(
  'CHK_iot_edge_rules_status',
  "status IN ('draft','active','paused','deleted')",
)
@Index('IDX_iot_edge_rules_org_status', [
  'organization_id',
  'status',
  'created_at',
])
@Index('IDX_iot_edge_rules_org_device', ['organization_id', 'device_id'])
export class IotEdgeRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ length: 40, nullable: true })
  device_id: string | null;

  @Column({ length: 40, nullable: true })
  telemetry_type: string | null;

  @Column({ type: 'simple-json', default: '[]' })
  conditions: IotRuleCondition[];

  @Column({ type: 'simple-json', default: '[]' })
  actions: IotRuleActionConfig[];

  @Column({ type: 'simple-json', default: '{}' })
  schedule: IotRuleSchedule;

  @Column({ type: 'varchar', length: 24, default: 'draft' })
  status: IotRuleStatus;

  @Column({ default: 0 })
  trigger_count: number;

  @Column({ nullable: true })
  last_triggered_at: Date | null;

  @Column({ default: 1 })
  version: number;

  @Column({ nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
