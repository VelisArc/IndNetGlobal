import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const CUSTOMER_PORTAL_ORDER_STATUS = [
  'draft',
  'submitted',
  'confirmed',
  'processing',
  'shipped',
  'delivered',
  'cancelled',
  'returned',
] as const;
export type CustomerPortalOrderStatus = (typeof CUSTOMER_PORTAL_ORDER_STATUS)[number];

@Entity('customer_portal_orders')
@Check(
  "CHK_customer_portal_order_status",
  "status IN ('draft','submitted','confirmed','processing','shipped','delivered','cancelled','returned')",
)
@Index('UQ_customer_portal_order_number', ['organization_id', 'order_number'], {
  unique: true,
})
@Index('IDX_customer_portal_order_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_customer_portal_order_customer', ['customer_id'])
@Index('IDX_customer_portal_order_po', ['customer_po_number'])
export class CustomerPortalOrder {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  customer_id: string;

  @Column({ length: 60 })
  order_number: string;

  @Column({ length: 60, default: '' })
  customer_po_number: string;

  @Column({ type: 'varchar', length: 24, default: 'draft' })
  status: CustomerPortalOrderStatus;

  @Column({ type: Date, nullable: true })
  order_date: string | null;

  @Column({ type: Date, nullable: true })
  required_date: string | null;

  @Column({ type: Date, nullable: true })
  promised_date: string | null;

  @Column({ length: 40, default: 'INR' })
  currency: string;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  subtotal: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  tax_amount: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  shipping_amount: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  grand_total: number;

  @Column({ type: 'simple-json', default: '[]' })
  line_items: Array<{
    sku: string;
    product_name: string;
    description: string;
    quantity: number;
    unit: string;
    unit_price: number;
    total_amount: number;
    required_date?: string;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  shipping_address: Record<string, unknown>;

  @Column({ type: 'simple-json', default: '{}' })
  billing_address: Record<string, unknown>;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column({ default: 1 })
  version: number;

  @Column({ type: 'text', default: '' })
  submitted_by: string;

  @Column({ nullable: true })
  confirmed_at: Date | null;

  @Column({ nullable: true })
  shipped_at: Date | null;

  @Column({ nullable: true })
  delivered_at: Date | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
