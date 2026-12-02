import {
  IsString,
  IsOptional,
  IsObject,
  IsArray,
  IsEnum,
  IsUUID,
  IsDecimal,
  IsDateString,
  IsInt,
  Min,
  Max,
  ValidateNested,
  IsBoolean,
  Type,
} from 'class-validator';
import { Type as TransformType } from 'class-transformer';
import {
  CustomerStatus,
  CustomerTier,
  InteractionType,
  InteractionDirection,
  HealthStatus,
} from '../entities';

export class CreateCustomer360ProfileDto {
  @IsString()
  firstName: string;

  @IsString()
  lastName: string;

  @IsString()
  email: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  company?: string;

  @IsOptional()
  @IsString()
  jobTitle?: string;

  @IsOptional()
  @IsEnum(CustomerStatus)
  status?: CustomerStatus;

  @IsOptional()
  @IsEnum(CustomerTier)
  tier?: CustomerTier;

  @IsOptional()
  @IsObject()
  address?: Record<string, any>;

  @IsOptional()
  @IsObject()
  demographics?: Record<string, any>;

  @IsOptional()
  @IsObject()
  preferences?: Record<string, any>;

  @IsOptional()
  @IsObject()
  socialProfiles?: Record<string, any>;

  @IsOptional()
  @Type(() => Number)
  @IsDecimal()
  lifetimeValue?: number;

  @IsOptional()
  @Type(() => Number)
  @IsDecimal()
  totalOrders?: number;

  @IsOptional()
  @IsString()
  acquiredChannel?: string;

  @IsOptional()
  @IsObject()
  customAttributes?: Record<string, any>;
}

export class UpdateCustomer360ProfileDto {
  @IsOptional()
  @IsString()
  firstName?: string;

  @IsOptional()
  @IsString()
  lastName?: string;

  @IsOptional()
  @IsString()
  email?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  company?: string;

  @IsOptional()
  @IsEnum(CustomerStatus)
  status?: CustomerStatus;

  @IsOptional()
  @IsEnum(CustomerTier)
  tier?: CustomerTier;

  @IsOptional()
  @IsObject()
  address?: Record<string, any>;

  @IsOptional()
  @IsObject()
  demographics?: Record<string, any>;

  @IsOptional()
  @IsObject()
  preferences?: Record<string, any>;

  @IsOptional()
  @IsObject()
  customAttributes?: Record<string, any>;
}

export class Customer360ProfileResponseDto {
  id: string;
  organizationId: string;
  customerId: string;
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  company?: string;
  jobTitle?: string;
  status: CustomerStatus;
  tier: CustomerTier;
  lifetimeValue: number;
  totalOrders: number;
  totalInteractions: number;
  openSupportTickets: number;
  healthScore: number;
  healthStatus: HealthStatus;
  lastOrderDate?: Date;
  lastInteractionDate?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export class ListCustomer360ProfilesDto {
  @IsOptional()
  @IsString()
  status?: CustomerStatus;

  @IsOptional()
  @IsString()
  tier?: CustomerTier;

  @IsOptional()
  @IsString()
  healthStatus?: HealthStatus;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

export class CreateCustomerInteractionDto {
  @IsEnum(InteractionType)
  interactionType: InteractionType;

  @IsEnum(InteractionDirection)
  direction: InteractionDirection;

  @IsString()
  subject: string;

  @IsString()
  description: string;

  @IsOptional()
  @IsString()
  outcome?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @IsOptional()
  @IsObject()
  attachments?: Record<string, any>[];

  @IsOptional()
  @IsDateString()
  interactionDate?: Date;

  @IsOptional()
  @IsString()
  handledBy?: string;

  @IsOptional()
  @IsString()
  followUpRequired?: string;

  @IsOptional()
  @IsDateString()
  followUpDate?: Date;
}

export class CustomerInteractionResponseDto {
  id: string;
  customerId: string;
  interactionId: string;
  interactionType: InteractionType;
  direction: InteractionDirection;
  subject: string;
  description: string;
  outcome?: string;
  interactionDate?: Date;
  handledBy?: string;
  createdAt: Date;
  updatedAt: Date;
}

export class CustomerHealthScoreResponseDto {
  id: string;
  customerId: string;
  scoreId: string;
  score: number;
  healthStatus: HealthStatus;
  factors?: Record<string, any>;
  trend?: string;
  recommendations?: string;
  calculatedAt: Date;
}

export class CalculateHealthScoreDto {
  @IsUUID()
  customerId: string;
}

export class CustomerSegmentDto {
  id: string;
  organizationId: string;
  segmentId: string;
  name: string;
  description: string;
  criteria: Record<string, any>;
  customerCount: number;
  isDynamic: boolean;
  lastCalculatedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export class CreateCustomerSegmentDto {
  @IsString()
  name: string;

  @IsString()
  description: string;

  @IsObject()
  criteria: Record<string, any>;

  @IsOptional()
  @IsBoolean()
  isDynamic?: boolean;
}

export class Customer360StatsDto {
  totalCustomers: number;
  activeCustomers: number;
  inactiveCustomers: number;
  prospectCustomers: number;
  churnedCustomers: number;
  blockedCustomers: number;
  platinumCustomers: number;
  goldCustomers: number;
  silverCustomers: number;
  bronzeCustomers: number;
  totalInteractions: number;
  openSupportTickets: number;
  averageHealthScore: number;
  healthyCustomers: number;
  atRiskCustomers: number;
  criticalCustomers: number;
  totalLifetimeValue: number;
  customersByStatus: Record<CustomerStatus, number>;
  customersByTier: Record<CustomerTier, number>;
  customersByHealth: Record<HealthStatus, number>;
  recentCustomers: Customer360ProfileResponseDto[];
}
