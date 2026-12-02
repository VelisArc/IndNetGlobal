import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const PO_ACK_STATUS = ['pending', 'acknowledged', 'rejected'] as const;
export type PoAckStatus = (typeof PO_ACK_STATUS)[number];

@Entity('vendor_portal_po_acks')
@Check(
  "CHK_vendor_portal_po_ack_status",
  "status IN ('pending','acknowledged','rejected')",
)
@Index('UQ_vendor_portal_po_ack', ['organization_id', 'po_number'], {
  unique: true,
})
@Index('IDX_vendor_portal_po_ack_org_status', ['organization_id', 'status'])
@Index('IDX_vendor_portal_po_ack_supplier', ['supplier_id'])
export class VendorPortalPoAck {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  supplier_id: string;

  @Column({ length: 60 })
  po_number: string;

  @Column({ length: 40, default: '' })
  po_id: string;

  @Column({ type: 'varchar', length: 24, default: 'pending' })
  status: PoAckStatus;

  @Column({ type: Date, nullable: true })
  acknowledged_date: string | null;

  @Column({ type: Date, nullable: true })
  expected_delivery_date: string | null;

  @Column({ type: 'text', default: '' })
  acknowledgement_notes: string;

  @Column({ type: 'simple-json', default: '{}' })
  line_items_ack: Array<{
    po_line_id: string;
    sku: string;
    acknowledged_quantity: number;
    confirmed_delivery_date: string;
  }>;

  @Column({ type: 'text', default: '' })
  acknowledged_by: string;

  @Column({ nullable: true })
  acknowledged_at: Date | null;

  @Column({ default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
