import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const DETENTION_STATUSES = [
  'pending',
  'approved',
  'invoiced',
  'waived',
  'disputed',
  'paid',
] as const;
export type DetentionStatus = (typeof DETENTION_STATUSES)[number];

/** A chargeable free-time overrun for one trailer/container. */
@Entity('yd_detentions')
@Check(
  'CHK_detention_status',
  "status IN ('pending','approved','invoiced','waived','disputed','paid')",
)
@Check('CHK_detention_hours', 'free_time_hours >= 0 AND billable_hours >= 0')
@Check('CHK_detention_money', 'rate >= 0 AND amount >= 0')
@Index('UQ_detention_number', ['organization_id', 'detention_number'], {
  unique: true,
})
@Index('IDX_detention_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_detention_org_trailer', ['organization_id', 'trailer_no'])
@Index('IDX_detention_org_carrier', ['organization_id', 'carrier'])
export class DetentionEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  detention_number: string;

  @Column('uuid')
  warehouse_id: string;

  @Column({ length: 160, default: '' })
  carrier: string;

  @Column({ length: 60, default: '' })
  trailer_no: string;

  @Column({ length: 60, default: '' })
  container_no: string;

  @Column({ length: 60, default: '' })
  bol_number: string;

  @Column({ type: 'decimal', precision: 8, scale: 2, default: 0 })
  free_time_hours: number;

  @Column({ type: 'timestamptz', default: () => 'NOW()' })
  started_at: Date;

  @Column({ type: 'timestamptz', nullable: true })
  ended_at: Date | null;

  @Column({ type: 'decimal', precision: 8, scale: 2, default: 0 })
  billable_hours: number;

  @Column({ type: 'decimal', precision: 8, scale: 2, default: 0 })
  minimum_hours: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  rate: number;

  @Column({ length: 3, default: 'INR' })
  currency: string;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  amount: number;

  @Column({ type: 'varchar', length: 16, default: 'pending' })
  status: DetentionStatus;

  @Column({ type: 'text', default: '' })
  waiver_reason: string;

  @Column('uuid', { nullable: true })
  decided_by: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  decided_at: Date | null;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}