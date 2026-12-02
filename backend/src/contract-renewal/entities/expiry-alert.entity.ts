import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export const EXPIRY_ALERT_TYPE = [
  'expiry_90d',
  'expiry_60d',
  'expiry_30d',
  'expiry_7d',
  'expired',
  'renewal_due',
] as const;
export type ExpiryAlertType = (typeof EXPIRY_ALERT_TYPE)[number];

export const EXPIRY_ALERT_SEVERITY = ['low', 'medium', 'high', 'critical'] as const;
export type ExpiryAlertSeverity = (typeof EXPIRY_ALERT_SEVERITY)[number];

export const EXPIRY_ALERT_STATUS = ['open', 'acknowledged', 'resolved', 'dismissed'] as const;
export type ExpiryAlertStatus = (typeof EXPIRY_ALERT_STATUS)[number];

@Entity('contract_expiry_alerts')
@Index(['organization_id'])
@Index(['contract_renewal_id'])
@Index(['contract_id'])
@Index(['alert_type'])
@Index(['status'])
@Index(['severity'])
export class ExpiryAlert {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 100, nullable: true })
  contract_renewal_id: string;

  @Column({ length: 100, nullable: true })
  contract_id: string;

  @Column({ length: 200, nullable: true })
  contract_name: string;

  @Column({
    type: 'enum',
    enum: EXPIRY_ALERT_TYPE,
  })
  alert_type: ExpiryAlertType;

  @Column({
    type: 'enum',
    enum: EXPIRY_ALERT_SEVERITY,
  })
  severity: ExpiryAlertSeverity;

  @Column({
    type: 'enum',
    enum: EXPIRY_ALERT_STATUS,
    default: 'open',
  })
  status: ExpiryAlertStatus;

  @Column({ type: 'text', nullable: true })
  message: string;

  @Column({ type: Date, nullable: true })
  expiry_date: Date;

  @Column({ type: 'simple-json', nullable: true })
  notified_to: string[];

  @Column({ type: Date, nullable: true })
  sent_at: Date;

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
