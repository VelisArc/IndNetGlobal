// =============================================================================
// Retail Commerce Types - Industry-Grade Retail Operations
// =============================================================================

// ==================== Retail Channel Types ====================

export enum RetailChannelType {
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

// ==================== Retail Channel ====================

export interface RetailChannel {
  id: string;
  organizationId: string;
  name: string;
  channelType: RetailChannelType;
  status: string;
  code?: string;
  config?: Record<string, any>;
  url?: string;
  metadata?: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
}

// ==================== Retail Customer ====================

export interface RetailCustomer {
  id: string;
  organizationId: string;
  customerNumber: string;
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  address?: Record<string, any>;
  preferences?: Record<string, any>;
  loyaltyTier: LoyaltyTier;
  loyaltyPoints: number;
  lifetimeValue?: number;
  totalOrders?: number;
  totalSpent?: number;
  status: string;
  createdAt: Date;
  updatedAt: Date;
  lastOrderAt?: Date;
}

// ==================== Retail Order ====================

export interface RetailOrder {
  id: string;
  organizationId: string;
  orderNumber: string;
  customerId?: string;
  channelId?: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  fulfillmentStatus: FulfillmentStatus;
  subtotal: number;
  taxAmount?: number;
  shippingAmount?: number;
  discountAmount?: number;
  total: number;
  currency: string;
  notes?: string;
  billingAddress?: Record<string, any>;
  shippingAddress?: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
  items?: RetailOrderItem[];
  payments?: RetailPayment[];
  fulfillments?: RetailFulfillment[];
  returns?: RetailReturn[];
}

// ==================== Retail Order Item ====================

export interface RetailOrderItem {
  id: string;
  orderId: string;
  productId: string;
  productName?: string;
  quantity: number;
  unitPrice: number;
  total: number;
  status: string;
  quantityFulfilled?: number;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

// ==================== Retail Payment ====================

export interface RetailPayment {
  id: string;
  orderId: string;
  transactionId: string;
  paymentMethod: string;
  amount: number;
  currency: string;
  status: PaymentStatus;
  processedAt: Date;
  gatewayResponse?: Record<string, any>;
  provider?: string;
  createdAt: Date;
  updatedAt: Date;
}

// ==================== Retail Fulfillment ====================

export interface RetailFulfillment {
  id: string;
  orderId: string;
  trackingNumber?: string;
  carrier?: string;
  status: FulfillmentStatus;
  shippedAt?: Date;
  deliveredAt?: Date;
  estimatedDeliveryAt?: Date;
  itemsShippedQuantity: number;
  shippingAddress?: Record<string, any>;
  labelUrl?: string;
  createdAt: Date;
  updatedAt: Date;
}

// ==================== Retail Return ====================

export interface RetailReturn {
  id: string;
  organizationId: string;
  returnNumber: string;
  orderId: string;
  customerId?: string;
  status: ReturnStatus;
  reasonCode: string;
  reasonDescription?: string;
  items?: RetailReturnItem[];
  refundAmount?: number;
  refundMethod?: string;
  shippingCost?: number;
  initiatedAt?: Date;
  approvedAt?: Date;
  processedAt?: Date;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

// ==================== Retail Return Item ====================

export interface RetailReturnItem {
  id: string;
  returnId: string;
  orderId: string;
  orderItemId: string;
  productId: string;
  quantity: number;
  reasonCode: string;
  reasonDescription?: string;
  status: string;
  refundAmount?: number;
  createdAt: Date;
  updatedAt: Date;
}

// ==================== Retail Promotion ====================

export interface RetailPromotion {
  id: string;
  organizationId: string;
  code: string;
  name: string;
  description?: string;
  promotionType: PromotionType;
  status: string;
  startDate: Date;
  endDate?: Date;
  usageCount: number;
  usageLimit?: number;
  configuration?: Record<string, any>;
  priority: number;
  createdAt: Date;
  updatedAt: Date;
}

// ==================== Retail Inventory ====================

export interface RetailInventory {
  id: string;
  organizationId: string;
  productId: string;
  locationId: string;
  quantityOnHand: number;
  quantityReserved: number;
  quantityOnOrder: number;
  quantityAvailable: number;
  reorderPoint: number;
  safetyStock: number;
  leadTimeDays?: number;
  supplierId?: string;
  lastUpdatedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

// ==================== Retail Loyalty Transaction ====================

export interface RetailLoyaltyTransaction {
  id: string;
  customerId: string;
  type: 'earned' | 'redeemed';
  points: number;
  monetaryValue: number;
  description: string;
  orderId?: string;
  redeemedAt?: Date;
  createdAt: Date;
}

// ==================== Retail Analytics Event ====================

export interface RetailAnalyticsEvent {
  id: string;
  organizationId: string;
  customerId?: string;
  sessionId?: string;
  eventType: string;
  eventData?: Record<string, any>;
  timestamp: Date;
  properties?: Record<string, any>;
}

// ==================== Sales Analytics ====================

export interface SalesAnalytics {
  totalRevenue: number;
  totalOrders: number;
  avgOrderValue: number;
  byChannel: Record<string, { revenue: number; orders: number }>;
  byProduct: Record<string, { revenue: number; orders: number }>;
  byDate: Array<{ date: string; revenue: number; orders: number }>;
  startDate: Date;
  endDate: Date;
}

// ==================== List Filters ====================

export interface RetailOrderListFilters {
  status?: OrderStatus;
  paymentStatus?: PaymentStatus;
  customerId?: string;
  channelId?: string;
  startDate?: Date;
  endDate?: Date;
  search?: string;
  page?: number;
  limit?: number;
}

export interface RetailCustomerListFilters {
  email?: string;
  phone?: string;
  loyaltyTier?: LoyaltyTier;
  status?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export interface RetailInventoryListFilters {
  productId?: string;
  locationId?: string;
  lowStock?: boolean;
  search?: string;
  page?: number;
  limit?: number;
}

// ==================== Create DTOs ====================

export interface CreateChannelDto {
  name: string;
  channelType: RetailChannelType;
  code?: string;
  status?: string;
  config?: Record<string, any>;
  url?: string;
  metadata?: Record<string, any>;
}

export interface CreateOrderDto {
  customerId?: string;
  channelId?: string;
  items: Array<{
    productId: string;
    quantity: number;
    unitPrice: number;
    total?: number;
  }>;
  taxAmount?: number;
  shippingAmount?: number;
  discountAmount?: number;
  billingAddress?: Record<string, any>;
  shippingAddress?: Record<string, any>;
  notes?: string;
}

export interface CreateCustomerDto {
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  address?: Record<string, any>;
  preferences?: Record<string, any>;
}

export interface CreatePromotionDto {
  code: string;
  name: string;
  description?: string;
  promotionType: PromotionType;
  startDate: Date;
  endDate?: Date;
  usageLimit?: number;
  configuration?: Record<string, any>;
  priority?: number;
}

export interface UpdateInventoryDto {
  productId: string;
  locationId: string;
  quantityOnHand?: number;
  quantityReserved?: number;
  quantityOnOrder?: number;
}

export interface EarnLoyaltyPointsDto {
  customerId: string;
  amount: number;
  orderId?: string;
  description?: string;
}

export interface RedeemLoyaltyPointsDto {
  customerId: string;
  points: number;
  orderId?: string;
  description?: string;
}

export interface CreateReturnDto {
  orderId: string;
  customerId?: string;
  reasonCode: string;
  reasonDescription?: string;
  items: Array<{
    orderItemId: string;
    quantity: number;
    reasonCode?: string;
    reasonDescription?: string;
  }>;
}

export interface RecordPaymentDto {
  orderId: string;
  amount: number;
  paymentMethod: string;
  currency?: string;
  gatewayResponse?: Record<string, any>;
  provider?: string;
}

export interface CreateFulfillmentDto {
  orderId: string;
  trackingNumber?: string;
  carrier?: string;
  estimatedDeliveryAt?: Date;
  items?: Array<{
    orderItemId: string;
    quantity: number;
  }>;
  shippingAddress?: Record<string, any>;
}

export interface TrackAnalyticsEventDto {
  eventType: string;
  customerId?: string;
  sessionId?: string;
  eventData?: Record<string, any>;
  properties?: Record<string, any>;
}

// ==================== Enums for UI ====================

export const getOrderStatuses = (): { value: OrderStatus; label: string; color: string }[] => [
  { value: OrderStatus.PENDING, label: 'Pending', color: 'blue' },
  { value: OrderStatus.CONFIRMED, label: 'Confirmed', color: 'cyan' },
  { value: OrderStatus.PROCESSING, label: 'Processing', color: 'orange' },
  { value: OrderStatus.SHIPPED, label: 'Shipped', color: 'purple' },
  { value: OrderStatus.DELIVERED, label: 'Delivered', color: 'green' },
  { value: OrderStatus.CANCELLED, label: 'Cancelled', color: 'red' },
  { value: OrderStatus.RETURNED, label: 'Returned', color: 'yellow' },
  { value: OrderStatus.REFUNDED, label: 'Refunded', color: 'gray' },
  { value: OrderStatus.PARTIALLY_SHIPPED, label: 'Partially Shipped', color: 'orange' },
  { value: OrderStatus.PARTIALLY_RETURNED, label: 'Partially Returned', color: 'orange' },
];

export const getPaymentStatuses = (): { value: PaymentStatus; label: string; color: string }[] => [
  { value: PaymentStatus.PENDING, label: 'Pending', color: 'blue' },
  { value: PaymentStatus.AUTHORIZED, label: 'Authorized', color: 'cyan' },
  { value: PaymentStatus.CAPTURED, label: 'Captured', color: 'green' },
  { value: PaymentStatus.PARTIALLY_REFUNDED, label: 'Partially Refunded', color: 'yellow' },
  { value: PaymentStatus.REFUNDED, label: 'Refunded', color: 'gray' },
  { value: PaymentStatus.FAILED, label: 'Failed', color: 'red' },
  { value: PaymentStatus.CANCELLED, label: 'Cancelled', color: 'gray' },
];

export const getFulfillmentStatuses = (): { value: FulfillmentStatus; label: string; color: string }[] => [
  { value: FulfillmentStatus.PENDING, label: 'Pending', color: 'blue' },
  { value: FulfillmentStatus.PICKING, label: 'Picking', color: 'orange' },
  { value: FulfillmentStatus.PACKED, label: 'Packed', color: 'orange' },
  { value: FulfillmentStatus.PARTIALLY_SHIPPED, label: 'Partially shipped', color: 'purple' },
  { value: FulfillmentStatus.SHIPPED, label: 'Shipped', color: 'purple' },
  { value: FulfillmentStatus.DELIVERED, label: 'Delivered', color: 'green' },
  { value: FulfillmentStatus.CANCELLED, label: 'Cancelled', color: 'red' },
  { value: FulfillmentStatus.EXCEPTION, label: 'Exception', color: 'red' },
];

export const getReturnStatuses = (): { value: ReturnStatus; label: string; color: string }[] => [
  { value: ReturnStatus.REQUESTED, label: 'Requested', color: 'blue' },
  { value: ReturnStatus.APPROVED, label: 'Approved', color: 'green' },
  { value: ReturnStatus.REJECTED, label: 'Rejected', color: 'red' },
  { value: ReturnStatus.RECEIVED, label: 'Received', color: 'cyan' },
  { value: ReturnStatus.INSPECTED, label: 'Inspected', color: 'blue' },
  { value: ReturnStatus.PROCESSED, label: 'Processed', color: 'green' },
  { value: ReturnStatus.REFUNDED, label: 'Refunded', color: 'yellow' },
  { value: ReturnStatus.EXCHANGED, label: 'Exchanged', color: 'cyan' },
];

export const getLoyaltyTiers = (): { value: LoyaltyTier; label: string; color: string }[] => [
  { value: LoyaltyTier.BRONZE, label: 'Bronze', color: '#cd7f32' },
  { value: LoyaltyTier.SILVER, label: 'Silver', color: '#c0c0c0' },
  { value: LoyaltyTier.GOLD, label: 'Gold', color: '#ffd700' },
  { value: LoyaltyTier.PLATINUM, label: 'Platinum', color: '#e5e4e2' },
  { value: LoyaltyTier.DIAMOND, label: 'Diamond', color: '#b9f2ff' },
];

export const getPromotionTypes = (): { value: PromotionType; label: string }[] => [
  { value: PromotionType.PERCENTAGE_OFF, label: 'Percentage Off' },
  { value: PromotionType.FIXED_AMOUNT_OFF, label: 'Fixed Amount Off' },
  { value: PromotionType.BUY_X_GET_Y, label: 'Buy X Get Y' },
  { value: PromotionType.FREE_SHIPPING, label: 'Free Shipping' },
  { value: PromotionType.GIFT_WITH_PURCHASE, label: 'Gift With Purchase' },
  { value: PromotionType.BUNDLE_DISCOUNT, label: 'Bundle Discount' },
  { value: PromotionType.LOYALTY_POINTS, label: 'Loyalty Points' },
  { value: PromotionType.TIERED_DISCOUNT, label: 'Tiered Discount' },
];

export const getChannelTypes = (): { value: RetailChannelType; label: string }[] => [
  { value: RetailChannelType.ONLINE, label: 'Online' },
  { value: RetailChannelType.POS, label: 'Point of Sale' },
  { value: RetailChannelType.MARKETPLACE, label: 'Marketplace' },
  { value: RetailChannelType.SOCIAL, label: 'Social Commerce' },
  { value: RetailChannelType.MOBILE_APP, label: 'Mobile App' },
  { value: RetailChannelType.CALL_CENTER, label: 'Call Center' },
  { value: RetailChannelType.WHOLESALE, label: 'Wholesale' },
];
