import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/** A line the requester added to a punchout basket. */
@Entity('punchout_basket_items')
@Check('CHK_punchout_item_qty', 'quantity > 0')
@Check('CHK_punchout_item_price', 'unit_price >= 0')
@Index('UQ_punchout_item_line', ['organization_id', 'session_id', 'supplier_part_id'], {
  unique: true,
})
@Index('IDX_punchout_item_session', ['organization_id', 'session_id'])
export class PunchoutBasketItem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  session_id: string;

  @Column({ length: 80 })
  supplier_part_id: string;

  @Column({ length: 80, default: '' })
  supplier_part_aux_id: string;

  @Column({ length: 240, default: '' })
  description: string;

  @Column({ length: 40, default: 'EA' })
  unit: string;

  @Column({ type: 'numeric', precision: 14, scale: 3 })
  quantity: number;

  @Column({ type: 'numeric', precision: 16, scale: 2 })
  unit_price: number;

  @Column({ length: 8, default: 'INR' })
  currency: string;

  /** Buyer's internal SKU, echoed back on the return message. */
  @Column({ length: 80, default: '' })
  buyer_part_id: string;

  @Column({ type: 'text', default: '' })
  notes: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}