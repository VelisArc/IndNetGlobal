import {
  IsString,
  IsOptional,
  IsEnum,
  IsObject,
  ValidateNested,
  IsArray,
  IsBoolean,
  IsNumber,
  IsUUID,
  IsIn,
  IsDate,
  IsDecimal,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  PortalOrderStatus,
  PortalOrderPriority,
} from '../entities/supplier-portal-order.entity';
import { OrderLineStatus } from '../entities/supplier-portal-order-line.entity';

export class OrderLineDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  productId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  productSku?: string;

  @ApiProperty()
  @IsString()
  productName: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  productDescription?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  unitOfMeasure?: string;

  @ApiProperty()
  @IsNumber()
  @IsDecimal()
  orderedQuantity: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @IsDecimal()
  confirmedQuantity?: number;

  @ApiProperty()
  @IsNumber()
  @IsDecimal()
  unitPrice: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  currency?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  discountPercentage?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  requestedDeliveryDate?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  specifications?: Record<string, any>;
}

export class OrderAddressDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  company: string;

  @ApiProperty()
  @IsString()
  line1: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  line2?: string;

  @ApiProperty()
  @IsString()
  city: string;

  @ApiProperty()
  @IsString()
  state: string;

  @ApiProperty()
  @IsString()
  postalCode: string;

  @ApiProperty()
  @IsString()
  country: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  taxId?: string;
}

export class PaymentTermsDto {
  @ApiProperty({ enum: ['net_30', 'net_45', 'net_60', 'net_90', 'cod', 'prepaid', 'letter_of_credit'] })
  @IsIn(['net_30', 'net_45', 'net_60', 'net_90', 'cod', 'prepaid', 'letter_of_credit'])
  type: 'net_30' | 'net_45' | 'net_60' | 'net_90' | 'cod' | 'prepaid' | 'letter_of_credit';

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(365)
  netDays?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  discountPercentage?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(365)
  discountDays?: number;

  @ApiProperty()
  @IsString()
  currency: string;
}

export class CreateOrderDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  externalOrderNumber?: string;

  @ApiPropertyOptional({ enum: PortalOrderPriority })
  @IsOptional()
  @IsEnum(PortalOrderPriority)
  priority?: PortalOrderPriority;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  orderDate?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  requestedDeliveryDate?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => OrderAddressDto)
  shippingAddress?: OrderAddressDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => OrderAddressDto)
  billingAddress?: OrderAddressDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => PaymentTermsDto)
  paymentTerms?: PaymentTermsDto;

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OrderLineDto)
  lines: OrderLineDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  metadata?: {
    tags?: string[];
    source?: 'portal' | 'edi' | 'api' | 'email' | 'manual';
    ediTransactionId?: string;
    customFields?: Record<string, any>;
  };

  @ApiProperty()
  @IsUUID()
  supplierId: string;
}

export class UpdateOrderDto {
  @ApiPropertyOptional({ enum: PortalOrderStatus })
  @IsOptional()
  @IsEnum(PortalOrderStatus)
  status?: PortalOrderStatus;

  @ApiPropertyOptional({ enum: PortalOrderPriority })
  @IsOptional()
  @IsEnum(PortalOrderPriority)
  priority?: PortalOrderPriority;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  requestedDeliveryDate?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  confirmedDeliveryDate?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  supplierNotes?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => OrderAddressDto)
  shippingAddress?: OrderAddressDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => OrderAddressDto)
  billingAddress?: OrderAddressDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => PaymentTermsDto)
  paymentTerms?: PaymentTermsDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  metadata?: {
    tags?: string[];
    source?: 'portal' | 'edi' | 'api' | 'email' | 'manual';
    ediTransactionId?: string;
    customFields?: Record<string, any>;
  };
}

export class AcknowledgeOrderDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional({ enum: PortalOrderStatus })
  @IsOptional()
  @IsEnum(PortalOrderStatus)
  newStatus?: PortalOrderStatus;
}

export class UpdateOrderLineDto {
  @ApiPropertyOptional({ enum: OrderLineStatus })
  @IsOptional()
  @IsEnum(OrderLineStatus)
  status?: OrderLineStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @IsDecimal()
  confirmedQuantity?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  confirmedDeliveryDate?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  supplierNotes?: string;
}

export class OrderQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: PortalOrderStatus })
  @IsOptional()
  @IsEnum(PortalOrderStatus)
  status?: PortalOrderStatus;

  @ApiPropertyOptional({ enum: PortalOrderPriority })
  @IsOptional()
  @IsEnum(PortalOrderPriority)
  priority?: PortalOrderPriority;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  supplierId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  orderDateFrom?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  orderDateTo?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  deliveryDateFrom?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  deliveryDateTo?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortBy?: string = 'createdAt';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortOrder?: 'asc' | 'desc' = 'desc';
}
