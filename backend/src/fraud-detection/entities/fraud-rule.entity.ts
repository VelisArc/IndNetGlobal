import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const FRAUD_RULE_TYPE = [
  'transaction_amount',
  'velocity',
  'location_anomaly',
  'device_anomaly',
  'new_supplier',
  'duplicate_invoice',
  'round_number',
  'weekend_transaction',
  'high_risk_country',
  'concentration',
  'custom',
] as const;
export type FraudRuleType = (typeof FRAUD_RULE_TYPE)[number];

export const FRAUD_RULE_STATUS = ['draft', 'active', 'paused', 'deleted'] as const;
export type FraudRuleStatus = (typeof FRAUD_RULE_STATUS)[number];

export const FRAUD_SEVERITY = ['low', 'medium', 'high', 'critical'] as const;
export type FraudSeverity = (typeof FRAUD_SEVERITY)[number];

export interface FraudRuleCondition {
  field: string;
  operator: 'gt' | 'gte' | 'lt' | 'lte' | 'eq' | 'neq' | 'contains' | 'in' | 'not_in';
  value: unknown;
  weight?: number;
}

export interface FraudRuleAction {
  type: 'flag' | 'block' | 'review' | 'notify' | 'escalate';
  target?: string;
  cooldown_seconds?: number;
}

export interface FraudRuleSchedule {
  timezone?: string;
  active_hours?: { start: string; end: string };
  active_days?: number[];
}

@Entity('fraud_rules')
@Check(
  'CHK_fraud_rules_type',
  "type IN ('transaction_amount','velocity','location_anomaly','device_anomaly','new_supplier','duplicate_invoice','round_number','weekend_transaction','high_risk_country','concentration','custom')",
)
@Check(
  'CHK_fraud_rules_status',
  "status IN ('draft','active','paused','deleted')",
)
@Check(
  'CHK_fraud_rules_severity',
  "severity IN ('low','medium','high','critical')",
)
@Index('UQ_fraud_rules_org_name', ['organization_id', 'name'], { unique: true })
@Index('IDX_fraud_rules_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_fraud_rules_org_type', ['organization_id', 'type', 'severity'])
export class FraudRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'varchar', length: 40 })
  type: FraudRuleType;

  @Column({ type: 'varchar', length: 24, default: 'draft' })
  status: FraudRuleStatus;

  @Column({ type: 'varchar', length: 16, default: 'medium' })
  severity: FraudSeverity;

  @Column({ type: 'simple-json', default: '[]' })
  conditions: FraudRuleCondition[];

  @Column({ type: 'simple-json', default: '[]' })
  actions: FraudRuleAction[];

  @Column({ type: 'simple-json', default: '{}' })
  schedule: FraudRuleSchedule;

  @Column({ type: 'simple-json', default: '{}' })
  thresholds: Record<string, unknown>;

  @Column({ default: 0 })
  trigger_count: number;

  @Column({ default: 0 })
  false_positive_count: number;

  @Column({ default: 0 })
  true_positive_count: number;

  @Column({ nullable: true })
  last_triggered_at: Date | null;

  @Column({ nullable: true })
  created_by: string | null;

  @Column({ default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
