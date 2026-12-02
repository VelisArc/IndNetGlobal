import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const ALERT_SEVERITIES = ['low', 'medium', 'high', 'critical'] as const;
export const ALERT_STATUSES = ['triggered', 'acknowledged', 'in_progress', 'resolved', 'cancelled'] as const;
export const ALERT_TYPES = [
  'defect_threshold',
  'ncr_spike',
  'supplier_degradation',
  'process_capability',
  'inspection_failure',
  'trend_analysis',
  'custom_rule',
] as const;

export type AlertSeverity = (typeof ALERT_SEVERITIES)[number];
export type AlertStatus = (typeof ALERT_STATUSES)[number];
export type AlertType = (typeof ALERT_TYPES)[number];

@Index('IDX_quality_alerts_org_status', ['organization_id', 'status'])
@Index('IDX_quality_alerts_severity', ['organization_id', 'severity'])
@Index('IDX_quality_alerts_type', ['organization_id', 'type'])
@Entity('quality_alerts')
export class QualityAlert {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 50 })
  type: AlertType;

  @Column({ length: 20 })
  severity: AlertSeverity;

  @Column({ length: 50 })
  status: AlertStatus;

  @Column({ length: 300 })
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ nullable: true })
  threshold_value: number | null;

  @Column({ nullable: true })
  actual_value: number | null;

  @Column({ nullable: true })
  variance_percent: number | null;

  @Column({ length: 120, nullable: true })
  product_id: string | null;

  @Column({ length: 300, nullable: true })
  product_name: string | null;

  @Column({ length: 120, nullable: true })
  supplier_id: string | null;

  @Column({ length: 300, nullable: true })
  supplier_name: string | null;

  @Column({ nullable: true })
  inspection_id: string | null;

  @Column({ nullable: true })
  ncr_id: string | null;

  @Column('uuid', { nullable: true })
  triggered_by_user_id: string | null;

  @Column({ length: 200, nullable: true })
  triggered_by_user_name: string | null;

  @Column({ nullable: true })
  acknowledged_by_user_id: string | null;

  @Column({ length: 200, nullable: true })
  acknowledged_by_user_name: string | null;

  @Column({ nullable: true })
  resolved_by_user_id: string | null;

  @Column({ length: 200, nullable: true })
  resolved_by_user_name: string | null;

  @Column({ nullable: true })
  triggered_at: Date | null;

  @Column({ nullable: true })
  acknowledged_at: Date | null;

  @Column({ nullable: true })
  resolved_at: Date | null;

  @Column({ type: 'simple-json', nullable: true })
  rule_criteria: Record<string, any> | null;

  @Column({ type: 'simple-json', nullable: true })
  notification_targets: Record<string, any> | null;

  @Column({ nullable: true })
  expires_at: Date | null;

  @Column({ default: 0 })
  acknowledgment_count: number;

  @Column({ default: false })
  requires_manual_acknowledgment: boolean;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}