import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export const ACK_LINE_STATUSES = ['pending', 'confirmed', 'backordered', 'rejected'] as const;
export type AckLineStatus = (typeof ACK_LINE_STATUSES)[number];

@Entity('acknowledgement_lines')
@Check(
  'CHK_ack_line_status',
  "status IN ('pending','confirmed','backordered','rejected')",
)
@Check('CHK_ack_line_qty', 'ordered_qty > 0 AND confirmed_qty >= 0')
@Index('IDX_ack_line_ack', ['organization_id', 'acknowledgement_id'])
export class AcknowledgementLine {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  acknowledgement_id: string;

  @Column('uuid', { nullable: true })
  po_line_id: string | null;

  @Column({ length: 120 })
  product_sku: string;

  @Column({ length: 300, default: '' })
  product_name: string;

  @Column({ type: 'decimal', precision: 18, scale: 4 })
  ordered_qty: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  confirmed_qty: number;

  @Column({ type: Date, nullable: true })
  confirmed_date: string | null;

  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status: AckLineStatus;

  @Column({ type: 'text', default: '' })
  notes: string;

  @CreateDateColumn()
  created_at: Date;
}
