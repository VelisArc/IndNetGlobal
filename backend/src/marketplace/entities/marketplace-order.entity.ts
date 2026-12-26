import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export type MarketplaceOrderStatus =
  | 'awaiting_shipping_quote'
  | 'pending_payment'
  | 'confirmed'
  | 'processing'
  | 'shipped'
  | 'delivered'
  | 'cancelled'
  | 'refunded';

export type MarketplaceShippingMode = 'self' | 'third_party';

export type MarketplacePaymentStatus =
  | 'unpaid'
  | 'created'
  | 'paid'
  | 'failed'
  | 'refunded';

/**
 * A one-time marketplace purchase. This is deliberately separate from the
 * procurement purchase-order flow: a personal account or a company can buy a
 * listed product directly, without a quote, approval chain or connection.
 *
 * The product name, SKU, price and both organisation names are snapshotted so
 * later catalogue or profile edits cannot rewrite an order's history.
 */
@Entity('marketplace_orders')
@Index(['order_number'], { unique: true })
@Index(['buyer_org_id', 'created_at'])
@Index(['seller_org_id', 'created_at'])
@Index(['buyer_user_id'])
@Index(['status'])
@Index('UQ_marketplace_order_request', ['buyer_org_id', 'client_request_id'], { unique: true })
export class MarketplaceOrder {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 40 })
  order_number: string;

  @Column()
  buyer_org_id: string;

  @Column({ length: 36, nullable: true })
  client_request_id: string | null;

  @Column({ length: 64, nullable: true, select: false })
  request_fingerprint: string | null;

  @Column()
  buyer_user_id: string;

  @Column({ length: 200 })
  buyer_name: string;

  @Column({ length: 255 })
  buyer_email: string;

  @Column({ length: 30, nullable: true })
  buyer_phone: string;

  @Column()
  seller_org_id: string;

  @Column({ length: 200 })
  seller_name: string;

  @Column()
  product_id: string;

  @Column({ length: 300 })
  product_name: string;

  @Column({ length: 120, nullable: true })
  product_sku: string;

  @Column({ nullable: true })
  variant_id: string | null;

  @Column({ length: 150, nullable: true })
  variant_name: string | null;

  @Column('int')
  quantity: number;

  @Column('decimal', { precision: 15, scale: 2 })
  unit_price: number;

  @Column('decimal', { precision: 15, scale: 2 })
  subtotal: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  shipping_amount: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  tax_amount: number;

  @Column('decimal', { precision: 15, scale: 2 })
  total_amount: number;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column('varchar', { length: 30, default: 'pending_payment' })
  status: MarketplaceOrderStatus;

  /** Snapshot of the listing's fulfilment model at purchase time. */
  @Column({ length: 20, default: 'self' })
  shipping_mode: MarketplaceShippingMode;

  @Column({ length: 200, nullable: true })
  shipping_provider_name: string;

  @Column({ length: 120, nullable: true })
  shipping_tracking_number: string;

  @Column({ length: 30, default: 'cod' })
  payment_method: 'online' | 'cod';

  @Column('varchar', { length: 30, default: 'unpaid' })
  payment_status: MarketplacePaymentStatus;

  @Column({ length: 30, nullable: true })
  payment_provider: string;

  @Column({ length: 120, nullable: true })
  payment_order_id: string;

  @Column({ length: 120, nullable: true })
  payment_id: string;

  /**
   * Snapshot of the seller's own collection details (UPI id / payment link /
   * instructions) at purchase time. Online product payments settle directly
   * between buyer and seller; the platform does not process them.
   */
  @Column({ type: 'simple-json', nullable: true })
  seller_payment_details: {
    upi_id?: string | null;
    link?: string | null;
    notes?: string | null;
  } | null;

  @Column({ type: 'simple-json', nullable: true })
  shipping_address: {
    name: string;
    phone: string;
    address_line_1: string;
    address_line_2?: string;
    city: string;
    state?: string;
    country: string;
    pin_code?: string;
  };

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'text', nullable: true })
  seller_note: string;

  @Column({ nullable: true })
  paid_at: Date;

  @Column({ nullable: true })
  delivered_at: Date;

  @Column({ nullable: true })
  cancelled_at: Date;

  @Column({ nullable: true })
  cancelled_by: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
