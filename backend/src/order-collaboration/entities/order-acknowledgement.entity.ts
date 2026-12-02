import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const ACKNOWLEDGEMENT_STATUSES = ['pending', 'confirmed', 'rejected'] as const;
export type AcknowledgementStatus = (typeof ACKNOWLEDGEMENT_STATUSES)[number];

/** Supplier's binding response to a purchase order before goods move. */
@Entity('order_acknowledgements')
@Check('CHK_ack_status', "status IN ('pending','confirmed','rejected')")
@Index('UQ_ack_po', ['organization_id', 'purchase_order_id'], { unique: true })
@Index('IDX_ack_org_status', ['organization_id', 'status', 'created_at'])
export class OrderAcknowledgement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  acknowledgement_number: string;

  @Column('uuid')
  purchase_order_id: string;

  @Column({ length: 80, default: '' })
  po_number: string;

  @Column('uuid')
  supplier_id: string;

  @Column({ length: 240, default: '' })
  supplier_name: string;

  @Column({ type: 'varchar', length: 16, default: 'pending' })
  status: AcknowledgementStatus;

  @Column({ type: Date, nullable: true })
  confirmed_date: string | null;

  @Column({ type: 'simple-json', default: '{}' })
  reconciliation: Record<string, unknown>;

  @Column({ type: 'text', default: '' })
  reason: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @Column({ nullable: true })
  confirmed_at: Date | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
