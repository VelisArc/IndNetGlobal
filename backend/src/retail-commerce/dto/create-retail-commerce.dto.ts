import { IsString, IsOptional, IsEnum, IsObject, IsUUID, IsInt, Min, Max, IsNumber, IsArray, ValidateNested, IsDate, IsEmail, IsUrl, IsBoolean } from 'class-validator';
import { Type } from 'class-transformer';
import { ChannelType, OrderStatus, PaymentStatus, FulfillmentStatus, ReturnStatus, LoyaltyTier, PromotionType } from '../entities/retail-commerce.entity';

export class CreateChannelDto {
  @IsString()
  code: string;

  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(ChannelType)
  channelType: ChannelType;

  @IsOptional()
  @IsObject()
  configuration?: Record<string, any>;

  @IsOptional()
  @IsObject()
  integrationConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  fulfillmentConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  paymentConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  taxConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  shippingConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  returnConfig?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class CreateCustomerDto {
  @IsOptional()
  @IsString()
  firstName?: string;

  @IsOptional()
  @IsString()
  lastName?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @Type(() => Date)
  dateOfBirth?: Date;

  @IsOptional()
  @IsArray()
  addresses?: Record<string, any>[];

  @IsOptional()
  @IsObject()
  preferences?: Record<string, any>;

  @IsOptional()
  @IsObject()
  marketingConsent?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class CreateOrderDto {
  @IsOptional()
  @IsUUID()
  customerId?: string;

  @IsUUID()
  channelId: string;

  @ValidateNested({ each: true })
  @Type(() => CreateOrderItemDto)
  items: CreateOrderItemDto[];

  @IsOptional()
  @IsNumber()
  @Min(0)
  taxAmount?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  shippingAmount?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  discountAmount?: number;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class CreateOrderItemDto {
  @IsUUID()
  productId: string;

  @IsString()
  productName: string;

  @IsOptional()
  @IsString()
  productSku?: string;

  @IsNumber()
  @Min(0.001)
  quantity: number;

  @IsNumber()
  @Min(0)
  unitPrice: number;

  @IsOptional()
  @IsObject()
  variantAttributes?: Record<string, any>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class RecordPaymentDto {
  @IsUUID()
  orderId: string;

  @IsEnum(['credit_card', 'debit_card', 'paypal', 'apple_pay', 'google_pay', 'bank_transfer', 'cash', 'gift_card', 'store_credit', 'loyalty_points', 'other'])
  paymentMethod: string;

  @IsNumber()
  @Min(0.01)
  amount: number;

  @IsOptional()
  @IsString()
  currency?: string;

  @IsOptional()
  @IsObject()
  gatewayResponse?: Record<string, any>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class CreateFulfillmentDto {
  @IsUUID()
  orderId: string;

  @IsOptional()
  @IsString()
  trackingNumber?: string;

  @IsOptional()
  @IsString()
  carrier?: string;

  @IsOptional()
  @IsString()
  shippingMethod?: string;

  @IsOptional()
  @IsArray()
  items?: Record<string, any>[];

  @IsOptional()
  @IsObject()
  shippingAddress?: Record<string, any>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class CreateReturnDto {
  @IsUUID()
  orderId: string;

  @IsOptional()
  @IsUUID()
  customerId?: string;

  @IsOptional()
  @IsArray()
  items?: Record<string, any>[];

  @IsOptional()
  @IsString()
  reason?: string;

  @IsOptional()
  @IsEnum(['refund', 'exchange', 'store_credit', 'repair'])
  resolutionType?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class CreatePromotionDto {
  @IsString()
  code: string;

  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(PromotionType)
  promotionType: PromotionType;

  @IsOptional()
  @IsObject()
  configuration?: Record<string, any>;

  @IsOptional()
  @IsObject()
  conditions?: Record<string, any>;

  @IsOptional()
  @Type(() => Date)
  startDate?: Date;

  @IsOptional()
  @Type(() => Date)
  endDate?: Date;

  @IsOptional()
  @IsInt()
  @Min(1)
  usageLimit?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  applicableChannels?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  applicableProducts?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  applicableCustomers?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class UpdateInventoryDto {
  @IsUUID()
  productId: string;

  @IsUUID()
  locationId: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  quantityOnHand?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  quantityReserved?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  quantityOnOrder?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  reorderPoint?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  reorderQuantity?: number;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class TrackAnalyticsEventDto {
  @IsOptional()
  @IsUUID()
  customerId?: string;

  @IsString()
  sessionId: string;

  @IsString()
  eventType: string;

  @IsOptional()
  @IsObject()
  eventData?: Record<string, any>;

  @IsOptional()
  @IsObject()
  pageData?: Record<string, any>;

  @IsOptional()
  @IsObject()
  productData?: Record<string, any>;

  @IsOptional()
  @IsObject()
  cartData?: Record<string, any>;

  @IsOptional()
  @IsObject()
  orderData?: Record<string, any>;

  @IsOptional()
  @IsObject()
  deviceData?: Record<string, any>;

  @IsOptional()
  @IsObject()
  geoData?: Record<string, any>;
}

export class EarnLoyaltyPointsDto {
  @IsUUID()
  customerId: string;

  @IsNumber()
  @Min(0)
  amount: number;

  @IsOptional()
  @IsUUID()
  orderId?: string;

  @IsOptional()
  @IsString()
  description?: string;
}

export class RedeemLoyaltyPointsDto {
  @IsUUID()
  customerId: string;

  @IsInt()
  @Min(1)
  points: number;

  @IsOptional()
  @IsUUID()
  orderId?: string;

  @IsOptional()
  @IsString()
  description?: string;
}