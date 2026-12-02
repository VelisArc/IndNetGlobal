import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToMany,
  Index,
  Unique,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Product } from '../../catalog/entities/product.entity';

export enum ChannelType {
  ONLINE = 'online',
  POS = 'pos',
  MARKETPLACE = 'marketplace',
  SOCIAL = 'social',
  MOBILE_APP = 'mobile_app',
  CALL_CENTER = 'call_center',
  WHOLESALE = 'wholesale',
}

export enum OrderStatus {
  PENDING = 'pending',
  CONFIRMED = 'confirmed',
  PROCESSING = 'processing',
  SHIPPED = 'shipped',
  DELIVERED = 'delivered',
  CANCELLED = 'cancelled',
  RETURNED = 'returned',
  REFUNDED = 'refunded',
  PARTIALLY_SHIPPED = 'partially_shipped',
  PARTIALLY_RETURNED = 'partially_returned',
}

export enum PaymentStatus {
  PENDING = 'pending',
  AUTHORIZED = 'authorized',
  CAPTURED = 'captured',
  PARTIALLY_REFUNDED = 'partially_refunded',
  REFUNDED = 'refunded',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

export enum FulfillmentStatus {
  PENDING = 'pending',
  PICKING = 'picking',
  PACKED = 'packed',
  SHIPPED = 'shipped',
  PARTIALLY_SHIPPED = 'partially_shipped',
  DELIVERED = 'delivered',
  CANCELLED = 'cancelled',
  EXCEPTION = 'exception',
}

export enum ReturnStatus {
  REQUESTED = 'requested',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  RECEIVED = 'received',
  INSPECTED = 'inspected',
  PROCESSED = 'processed',
  REFUNDED = 'refunded',
  EXCHANGED = 'exchanged',
}

export enum LoyaltyTier {
  BRONZE = 'bronze',
  SILVER = 'silver',
  GOLD = 'gold',
  PLATINUM = 'platinum',
  DIAMOND = 'diamond',
}

export enum PromotionType {
  PERCENTAGE_OFF = 'percentage_off',
  FIXED_AMOUNT_OFF = 'fixed_amount_off',
  BUY_X_GET_Y = 'buy_x_get_y',
  FREE_SHIPPING = 'free_shipping',
  GIFT_WITH_PURCHASE = 'gift_with_purchase',
  BUNDLE_DISCOUNT = 'bundle_discount',
  LOYALTY_POINTS = 'loyalty_points',
  TIERED_DISCOUNT = 'tiered_discount',
}

@Entity('retail_channels')
@Index(['organizationId', 'code'], { unique: true })
@Index(['organizationId', 'channelType'])
export class RetailChannel {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100 })
  code: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ChannelType })
  channelType: ChannelType;

  @Column({ type: 'enum', enum: ['active', 'inactive', 'maintenance'], default: 'active' })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  configuration: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  integrationConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  fulfillmentConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  paymentConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  taxConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  shippingConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  returnConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @OneToMany(() => RetailOrder, (order) => order.channel)
  orders: RetailOrder[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('retail_customers')
@Index(['organizationId', 'email'], { unique: true })
@Index(['organizationId', 'phone'], { unique: true })
@Index(['organizationId', 'loyaltyTier'])
@Index(['organizationId', 'status'])
export class RetailCustomer {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 255, nullable: true })
  customerNumber: string;

  @Column({ length: 255, nullable: true })
  firstName: string;

  @Column({ length: 255, nullable: true })
  lastName: string;

  @Column({ length: 255, nullable: true })
  email: string;

  @Column({ length: 50, nullable: true })
  phone: string;

  @Column({ type: Date, nullable: true })
  dateOfBirth: Date;

  @Column({ type: 'enum', enum: ['active', 'inactive', 'blocked', 'deleted'], default: 'active' })
  status: string;

  @Column({ type: 'enum', enum: LoyaltyTier, default: LoyaltyTier.BRONZE })
  loyaltyTier: LoyaltyTier;

  @Column({ type: 'int', default: 0 })
  loyaltyPoints: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  lifetimeValue: number;

  @Column({ type: 'int', default: 0 })
  totalOrders: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  totalSpent: number;

  @Column({ type: 'timestamp with time zone', nullable: true })
  lastOrderAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  addresses: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  preferences: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  marketingConsent: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @OneToMany(() => RetailOrder, (order) => order.customer)
  orders: RetailOrder[];

  @OneToMany(() => RetailCustomerSegment, (segment) => segment.customer)
  segments: RetailCustomerSegment[];

  @OneToMany(() => RetailLoyaltyTransaction, (txn) => txn.customer)
  loyaltyTransactions: RetailLoyaltyTransaction[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('retail_customer_segments')
@Index(['organizationId', 'name'], { unique: true })
@Index(['customerId', 'segmentId'], { unique: true })
export class RetailCustomerSegment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb', nullable: true })
  criteria: Record<string, any>;

  @Column({ type: 'enum', enum: ['static', 'dynamic'], default: 'dynamic' })
  segmentType: string;

  @Column({ type: 'int', default: 0 })
  customerCount: number;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'timestamp with time zone', nullable: true })
  lastCalculatedAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @ManyToOne(() => RetailCustomer, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'customer_id' })
  customer: RetailCustomer;

  @Column({ type: 'uuid' })
  customerId: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('retail_orders')
@Index(['organizationId', 'orderNumber'], { unique: true })
@Index(['organizationId', 'status'])
@Index(['organizationId', 'customerId'])
@Index(['organizationId', 'channelId'])
@Index(['organizationId', 'createdAt'])
export class RetailOrder {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100 })
  orderNumber: string;

  @Column({ type: 'uuid', nullable: true })
  customerId: string;

  @ManyToOne(() => RetailCustomer, { nullable: true })
  @JoinColumn({ name: 'customer_id' })
  customer: RetailCustomer;

  @Column({ type: 'uuid' })
  channelId: string;

  @ManyToOne(() => RetailChannel)
  @JoinColumn({ name: 'channel_id' })
  channel: RetailChannel;

  @Column({ type: 'enum', enum: OrderStatus, default: OrderStatus.PENDING })
  status: OrderStatus;

  @Column({ type: 'enum', enum: PaymentStatus, default: PaymentStatus.PENDING })
  paymentStatus: PaymentStatus;

  @Column({ type: 'enum', enum: FulfillmentStatus, default: FulfillmentStatus.PENDING })
  fulfillmentStatus: FulfillmentStatus;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  subtotal: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  discountAmount: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  taxAmount: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  shippingAmount: number;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  total: number;

  @Column({ length: 3, default: 'USD' })
  currency: string;

  @Column({ type: 'jsonb', nullable: true })
  billingAddress: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  shippingAddress: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  appliedPromotions: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  loyaltyPointsEarned: number;

  @Column({ type: 'jsonb', nullable: true })
  loyaltyPointsRedeemed: number;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @OneToMany(() => RetailOrderItem, (item) => item.order)
  items: RetailOrderItem[];

  @OneToMany(() => RetailPayment, (payment) => payment.order)
  payments: RetailPayment[];

  @OneToMany(() => RetailFulfillment, (fulfillment) => fulfillment.order)
  fulfillments: RetailFulfillment[];

  @OneToMany(() => RetailReturn, (returnOrder) => returnOrder.order)
  returns: RetailReturn[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('retail_order_items')
@Index(['orderId', 'productId'])
export class RetailOrderItem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  orderId: string;

  @ManyToOne(() => RetailOrder, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'order_id' })
  order: RetailOrder;

  @Column({ type: 'uuid' })
  productId: string;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ length: 255 })
  productName: string;

  @Column({ length: 100, nullable: true })
  productSku: string;

  @Column({ type: 'decimal', precision: 10, scale: 3 })
  quantity: number;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  unitPrice: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  discountAmount: number;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  total: number;

  @Column({ type: 'jsonb', nullable: true })
  variantAttributes: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  appliedPromotions: Record<string, any>[];

  @Column({ type: 'decimal', precision: 10, scale: 3, default: 0 })
  quantityFulfilled: number;

  @Column({ type: 'int', default: 0 })
  quantityReturned: number;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('retail_payments')
@Index(['orderId', 'status'])
@Index(['transactionId'], { unique: true, where: '"transactionId" IS NOT NULL' })
export class RetailPayment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  orderId: string;

  @ManyToOne(() => RetailOrder, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'order_id' })
  order: RetailOrder;

  @Column({ length: 100, nullable: true, unique: true })
  transactionId: string;

  @Column({ type: 'enum', enum: ['credit_card', 'debit_card', 'paypal', 'apple_pay', 'google_pay', 'bank_transfer', 'cash', 'gift_card', 'store_credit', 'loyalty_points', 'other'] })
  paymentMethod: string;

  @Column({ type: 'enum', enum: PaymentStatus, default: PaymentStatus.PENDING })
  status: PaymentStatus;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  amount: number;

  @Column({ length: 3, default: 'USD' })
  currency: string;

  @Column({ type: 'jsonb', nullable: true })
  gatewayResponse: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  failureReason: string;

  @Column({ type: 'timestamp with time zone', nullable: true })
  processedAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('retail_fulfillments')
@Index(['orderId', 'status'])
@Index(['trackingNumber'])
export class RetailFulfillment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  orderId: string;

  @ManyToOne(() => RetailOrder, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'order_id' })
  order: RetailOrder;

  @Column({ type: 'enum', enum: FulfillmentStatus, default: FulfillmentStatus.PENDING })
  status: FulfillmentStatus;

  @Column({ type: 'text', nullable: true })
  trackingNumber: string;

  @Column({ type: 'text', nullable: true })
  carrier: string;

  @Column({ type: 'text', nullable: true })
  shippingMethod: string;

  @Column({ type: 'jsonb', nullable: true })
  items: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  shippingAddress: Record<string, any>;

  @Column({ type: 'timestamp with time zone', nullable: true })
  shippedAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  deliveredAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('retail_returns')
@Index(['organizationId', 'returnNumber'], { unique: true })
@Index(['orderId', 'status'])
export class RetailReturn {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100 })
  returnNumber: string;

  @Column({ type: 'uuid' })
  orderId: string;

  @ManyToOne(() => RetailOrder, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'order_id' })
  order: RetailOrder;

  @Column({ type: 'uuid', nullable: true })
  customerId: string;

  @ManyToOne(() => RetailCustomer, { nullable: true })
  @JoinColumn({ name: 'customer_id' })
  customer: RetailCustomer;

  @Column({ type: 'enum', enum: ReturnStatus, default: ReturnStatus.REQUESTED })
  status: ReturnStatus;

  @Column({ type: 'jsonb', nullable: true })
  items: Record<string, any>[];

  @Column({ type: 'text', nullable: true })
  reason: string;

  @Column({ type: 'enum', enum: ['refund', 'exchange', 'store_credit', 'repair'], default: 'refund' })
  resolutionType: string;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  refundAmount: number;

  @Column({ type: 'text', nullable: true })
  restockingFee: string;

  @Column({ type: 'jsonb', nullable: true })
  inspectionResults: Record<string, any>;

  @Column({ type: 'timestamp with time zone', nullable: true })
  approvedAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  receivedAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  processedAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @OneToMany(() => RetailReturnItem, (item) => item.returnOrder)
  returnItems: RetailReturnItem[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('retail_return_items')
@Index(['returnId', 'productId'])
export class RetailReturnItem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  returnId: string;

  @ManyToOne(() => RetailReturn, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'return_id' })
  returnOrder: RetailReturn;

  @Column({ type: 'uuid' })
  productId: string;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'decimal', precision: 10, scale: 3 })
  quantity: number;

  @Column({ type: 'enum', enum: ['new', 'used', 'damaged', 'defective'], default: 'new' })
  condition: string;

  @Column({ type: 'text', nullable: true })
  disposition: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity('retail_promotions')
@Index(['organizationId', 'code'], { unique: true })
@Index(['organizationId', 'status'])
@Index(['organizationId', 'startDate', 'endDate'])
export class RetailPromotion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100 })
  code: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: PromotionType })
  promotionType: PromotionType;

  @Column({ type: 'jsonb', nullable: true })
  configuration: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  conditions: Record<string, any>;

  @Column({ type: 'enum', enum: ['active', 'inactive', 'scheduled', 'expired'], default: 'inactive' })
  status: string;

  @Column({ type: 'timestamp with time zone', nullable: true })
  startDate: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  endDate: Date;

  @Column({ type: 'int', nullable: true })
  usageLimit: number;

  @Column({ type: 'int', default: 0 })
  usageCount: number;

  @Column({ type: 'jsonb', nullable: true })
  applicableChannels: string[];

  @Column({ type: 'jsonb', nullable: true })
  applicableProducts: string[];

  @Column({ type: 'jsonb', nullable: true })
  applicableCustomers: string[];

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('retail_loyalty_transactions')
@Index(['customerId', 'type'])
@Index(['customerId', 'createdAt'])
export class RetailLoyaltyTransaction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  customerId: string;

  @ManyToOne(() => RetailCustomer, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'customer_id' })
  customer: RetailCustomer;

  @Column({ type: 'enum', enum: ['earned', 'redeemed', 'expired', 'adjusted', 'transferred'] })
  type: string;

  @Column({ type: 'int' })
  points: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  monetaryValue: number;

  @Column({ type: 'uuid', nullable: true })
  orderId: string;

  @ManyToOne(() => RetailOrder, { nullable: true })
  @JoinColumn({ name: 'order_id' })
  order: RetailOrder;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'timestamp with time zone', nullable: true })
  expiresAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity('retail_inventory_locations')
@Index(['organizationId', 'code'], { unique: true })
@Index(['organizationId', 'locationType'])
export class RetailInventoryLocation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100 })
  code: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'enum', enum: ['warehouse', 'store', 'distribution_center', 'pop_up', 'virtual', 'supplier'], default: 'warehouse' })
  locationType: string;

  @Column({ type: 'jsonb', nullable: true })
  address: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  capabilities: Record<string, any>;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('retail_inventory')
@Index(['organizationId', 'productId', 'locationId'], { unique: true })
@Index(['organizationId', 'productId'])
@Index(['organizationId', 'locationId'])
export class RetailInventory {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  productId: string;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'uuid' })
  locationId: string;

  @ManyToOne(() => RetailInventoryLocation)
  @JoinColumn({ name: 'location_id' })
  location: RetailInventoryLocation;

  @Column({ type: 'decimal', precision: 10, scale: 3, default: 0 })
  quantityOnHand: number;

  @Column({ type: 'decimal', precision: 10, scale: 3, default: 0 })
  quantityReserved: number;

  @Column({ type: 'decimal', precision: 10, scale: 3, default: 0 })
  quantityAvailable: number;

  @Column({ type: 'decimal', precision: 10, scale: 3, default: 0 })
  quantityOnOrder: number;

  @Column({ type: 'decimal', precision: 10, scale: 3, default: 0 })
  reorderPoint: number;

  @Column({ type: 'decimal', precision: 10, scale: 3, default: 0 })
  reorderQuantity: number;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('retail_analytics_events')
@Index(['organizationId', 'eventType'])
@Index(['organizationId', 'customerId'])
@Index(['organizationId', 'sessionId'])
@Index(['organizationId', 'timestamp'])
export class RetailAnalyticsEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  customerId: string;

  @ManyToOne(() => RetailCustomer, { nullable: true })
  @JoinColumn({ name: 'customer_id' })
  customer: RetailCustomer;

  @Column({ length: 100 })
  sessionId: string;

  @Column({ length: 100 })
  eventType: string;

  @Column({ type: 'jsonb', nullable: true })
  eventData: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  pageData: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  productData: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  cartData: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  orderData: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  deviceData: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  geoData: Record<string, any>;

  @Column({ type: 'timestamp with time zone' })
  timestamp: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
