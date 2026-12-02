import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const LOT_ALERT_TYPES = [
  'expiry_warning',
  'expiry_critical',
  'expired',
  'quarantine',
  'quality_failed',
  'blocked',
] as const;
export type LotAlertType = (typeof LOT_ALERT_TYPES)[number];

export const LOT_ALERT_STATUSES = [
  'open',
  'acknowledged',
  'dismissed',
  'resolved',
] as const;
export type LotAlertStatus = (typeof LOT_ALERT_STATUSES)[number];

/** A generated alert on a lot (expiry windows, quarantine, quality failure). */
@Entity('lot_alerts')
@Check('CHK_lot_alert_type', "alert_type IN ('expiry_warning','expiry_critical','expired','quarantine','quality_failed','blocked')")
@Check('CHK_lot_alert_status', "status IN ('open','acknowledged','dismissed','resolved')")
@Index('IDX_lot_alert_lot', ['organization_id', 'lot_id', 'status'])
@Index('IDX_lot_alert_org', ['organization_id', 'status', 'created_at'])
export class LotAlert {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  alert_number: string;

  @Column('uuid')
  lot_id: string;

  @Column({ length: 80 })
  lot_number: string;

  @Column({ type: 'varchar', length: 24 })
  alert_type: LotAlertType;

  @Column({ type: 'integer', nullable: true })
  days_to_expiry: number | null;

  @Column({ type: 'varchar', length: 16, default: 'open' })
  status: LotAlertStatus;

  @Column({ type: 'text', default: '' })
  message: string;

  @Column('uuid', { nullable: true })
  acknowledged_by: string | null;

  @Column({ type: Date, nullable: true })
  acknowledged_at: Date | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
