import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const IOT_ALERT_SEVERITY = ['low', 'medium', 'high', 'critical'] as const;
export type IotAlertSeverity = (typeof IOT_ALERT_SEVERITY)[number];

export const IOT_ALERT_STATUS = [
  'open',
  'acknowledged',
  'resolved',
  'suppressed',
] as const;
export type IotAlertStatus = (typeof IOT_ALERT_STATUS)[number];

@Entity('iot_alerts')
@Check(
  "CHK_iot_alert_status",
  "status IN ('open','acknowledged','resolved','suppressed')",
)
@Index('IDX_iot_alert_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_iot_alert_device', ['device_id'])
@Index('IDX_iot_alert_rule', ['alert_rule_id'])
@Index('IDX_iot_alert_severity', ['organization_id', 'severity', 'created_at'])
export class IotAlert {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column()
  device_id: string;

  @Column({ nullable: true })
  alert_rule_id: string | null;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'varchar', length: 20, default: 'medium' })
  severity: IotAlertSeverity;

  @Column({ type: 'varchar', length: 24, default: 'open' })
  status: IotAlertStatus;

  @Column({ type: 'simple-json', default: '{}' })
  trigger_data: Record<string, unknown>;

  @Column({ type: 'text', default: '' })
  acknowledged_by: string;

  @Column({ nullable: true })
  acknowledged_at: Date | null;

  @Column({ type: 'text', default: '' })
  resolution_note: string;

  @Column({ nullable: true })
  resolved_at: Date | null;

  @Column({ nullable: true })
  resolved_by: string | null;

  @Column({ default: 0 })
  escalation_level: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
