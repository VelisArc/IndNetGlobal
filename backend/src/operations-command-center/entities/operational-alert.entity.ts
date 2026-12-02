import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export const OPERATIONAL_ALERT_SOURCE = [
  'procurement',
  'inventory',
  'quality',
  'shipment',
  'finance',
  'contract-renewal',
  'returns',
  'sales',
  'production',
  'platform',
] as const;
export type OperationalAlertSource = (typeof OPERATIONAL_ALERT_SOURCE)[number];

export const OPERATIONAL_ALERT_TYPE = [
  'low_stock',
  'overdue_po',
  'expiring_contract',
  'sla_breach',
  'quality_failure',
  'payment_overdue',
  'delayed_shipment',
  'stockout_risk',
  'budget_threshold',
  'system',
] as const;
export type OperationalAlertType = (typeof OPERATIONAL_ALERT_TYPE)[number];

export const OPERATIONAL_ALERT_SEVERITY = ['low', 'medium', 'high', 'critical'] as const;
export type OperationalAlertSeverity = (typeof OPERATIONAL_ALERT_SEVERITY)[number];

export const OPERATIONAL_ALERT_STATUS = ['open', 'acknowledged', 'resolved', 'dismissed'] as const;
export type OperationalAlertStatus = (typeof OPERATIONAL_ALERT_STATUS)[number];

@Entity('operational_alerts')
@Index(['organization_id'])
@Index(['source_module'])
@Index(['alert_type'])
@Index(['severity'])
@Index(['status'])
@Index(['created_at'])
export class OperationalAlert {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 50, nullable: true })
  source_module: OperationalAlertSource | null;

  @Column({ length: 100, nullable: true })
  source_id: string;

  @Column({
    type: 'enum',
    enum: OPERATIONAL_ALERT_TYPE,
  })
  alert_type: OperationalAlertType;

  @Column({
    type: 'enum',
    enum: OPERATIONAL_ALERT_SEVERITY,
  })
  severity: OperationalAlertSeverity;

  @Column({
    type: 'enum',
    enum: OPERATIONAL_ALERT_STATUS,
    default: 'open',
  })
  status: OperationalAlertStatus;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'text' })
  message: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  notified_to: string[];

  @Column({ type: Date, nullable: true })
  acknowledged_at: Date;

  @Column({ length: 100, nullable: true })
  acknowledged_by: string;

  @Column({ type: Date, nullable: true })
  resolved_at: Date;

  @Column({ length: 100, nullable: true })
  resolved_by: string;

  @Column({ type: 'text', nullable: true })
  resolution_note: string;

  @Column({ length: 100, nullable: true })
  created_by: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
