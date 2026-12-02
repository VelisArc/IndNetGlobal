import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const PTP_STATUSES = ['active', 'fulfilled', 'breached', 'cancelled'] as const;
export type PtpStatus = (typeof PTP_STATUSES)[number];

/** A customer's committed payment date and amount against an open case. */
@Entity('promises_to_pay')
@Check('CHK_ptp_status', "status IN ('active','fulfilled','breached','cancelled')")
@Check(
  'CHK_ptp_amounts',
  'promised_amount > 0 AND fulfilled_amount >= 0',
)
@Index('UQ_ptp_number', ['organization_id', 'ptp_number'], { unique: true })
@Index('IDX_ptp_org_status', ['organization_id', 'status', 'promised_date'])
@Index('IDX_ptp_case', ['organization_id', 'case_id', 'status'])
export class PromiseToPay {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  ptp_number: string;

  @Column('uuid')
  case_id: string;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  promised_amount: number;

  @Column({ type: Date })
  promised_date: string;

  @Column({ type: 'varchar', length: 16, default: 'active' })
  status: PtpStatus;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  fulfilled_amount: number;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
