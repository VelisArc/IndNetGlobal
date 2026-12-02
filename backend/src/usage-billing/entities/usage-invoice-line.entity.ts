import {
  Check, Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn,
} from 'typeorm';

export const INVOICE_LINE_STATUSES = ['draft', 'issued', 'void'] as const;
export type InvoiceLineStatus = (typeof INVOICE_LINE_STATUSES)[number];

@Entity('usage_invoice_lines')
@Check('CHK_usage_line_status', "status IN ('draft','issued','void')")
@Check('CHK_usage_line_amounts', 'quantity >= 0 AND amount >= 0 AND unit_price >= 0')
@Index('UQ_usage_line_aggregate', ['organization_id', 'aggregate_id'], { unique: true })
@Index('UQ_usage_line_number', ['organization_id', 'line_number'], { unique: true })
export class UsageInvoiceLine {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  line_number: string;

  @Column('uuid')
  aggregate_id: string;

  @Column('uuid')
  meter_id: string;

  @Column({ length: 24, default: 'organization' })
  subject_type: string;

  @Column('uuid')
  subject_id: string;

  @Column({ length: 40, default: '' })
  period_label: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  quantity: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  unit_price: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  amount: number;

  @Column({ length: 3, default: 'INR' })
  currency: string;

  @Column({ type: 'varchar', length: 12, default: 'draft' })
  status: InvoiceLineStatus;

  @Column('uuid', { nullable: true })
  issued_by: string | null;

  @Column({ type: Date, nullable: true })
  issued_at: Date | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
