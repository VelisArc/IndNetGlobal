import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const IOT_ALERT_RULE_TYPE = [
  'threshold_above',
  'threshold_below',
  'threshold_range',
  'device_offline',
  'value_change',
  'anomaly',
] as const;
export type IotAlertRuleType = (typeof IOT_ALERT_RULE_TYPE)[number];

export const IOT_ALERT_SEVERITY = ['low', 'medium', 'high', 'critical'] as const;
export type IotAlertSeverity = (typeof IOT_ALERT_SEVERITY)[number];

@Entity('iot_alert_rules')
@Check(
  "CHK_iot_alert_rule_type",
  "type IN ('threshold_above','threshold_below','threshold_range','device_offline','value_change','anomaly')",
)
@Check(
  "CHK_iot_alert_rule_severity",
  "severity IN ('low','medium','high','critical')",
)
@Index('IDX_iot_alert_rule_org_device', ['organization_id', 'device_id'])
@Index('IDX_iot_alert_rule_org_enabled', ['organization_id', 'is_enabled'])
export class IotAlertRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 120 })
  rule_name: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column()
  device_id: string;

  @Column({ type: 'varchar', length: 40, default: 'threshold_above' })
  type: IotAlertRuleType;

  @Column({ type: 'simple-json', default: '{}' })
  condition: Record<string, unknown>;

  @Column({ type: 'varchar', length: 20, default: 'medium' })
  severity: IotAlertSeverity;

  @Column({ default: true })
  is_enabled: boolean;

  @Column({ default: 0 })
  trigger_count: number;

  @Column({ nullable: true })
  last_triggered_at: Date | null;

  @Column({ type: 'text', default: '' })
  created_by: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
