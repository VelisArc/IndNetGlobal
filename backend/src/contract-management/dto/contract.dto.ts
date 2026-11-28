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
  IsDate,
  Min,
  Max,
  IsDecimal,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ContractType,
  ContractStatus,
  ContractRiskLevel,
  RenewalType,
} from '../entities/contract.entity';

export class ContractPartyDto {
  @ApiProperty({ enum: ['buyer', 'seller', 'partner', 'counterparty'] })
  @IsString()
  role: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  organizationId?: string;

  @ApiProperty()
  @IsString()
  organizationName: string;

  @ApiProperty()
  @IsString()
  legalEntityName: string;

  @ApiProperty()
  @ValidateNested()
  @Type(() => Object)
  address: {
    line1: string;
    line2?: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
  };

  @ApiProperty()
  @ValidateNested()
  @Type(() => Object)
  contactPerson: {
    name: string;
    title: string;
    email: string;
    phone?: string;
  };

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  signatory?: {
    name: string;
    title: string;
    email: string;
  };

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  taxId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  registrationNumber?: string;
}

export class PaymentTermsDto {
  @ApiPropertyOptional({ enum: ['monthly', 'quarterly', 'semi_annual', 'annual', 'milestone', 'custom'] })
  @IsOptional()
  @IsString()
  schedule?: string;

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
  depositPercentage?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  retentionPercentage?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  lateFeePercentage?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  currency?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  invoiceRequirements?: string[];
}

export class DeliverableDto {
  @ApiProperty()
  @IsString()
  id: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  description: string;

  @ApiProperty()
  @IsDate()
  @Type(() => Date)
  dueDate: Date;

  @ApiProperty()
  @IsString()
  acceptanceCriteria: string;

  @ApiProperty({ enum: ['pending', 'in_progress', 'delivered', 'accepted', 'rejected'] })
  @IsString()
  status: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  milestoneValue?: number;
}

export class MilestoneDto {
  @ApiProperty()
  @IsString()
  id: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  description: string;

  @ApiProperty()
  @IsDate()
  @Type(() => Date)
  dueDate: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  value?: number;

  @ApiProperty({ enum: ['pending', 'completed', 'delayed', 'cancelled'] })
  @IsString()
  status: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  dependencies?: string[];
}

export class SLAMetricDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsNumber()
  target: number;

  @ApiProperty()
  @IsString()
  unit: string;

  @ApiProperty({ enum: ['daily', 'weekly', 'monthly', 'quarterly'] })
  @IsString()
  measurementFrequency: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  penalty?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  reward?: number;
}

export class SLAEscalationContactDto {
  @ApiProperty()
  @IsNumber()
  @Min(1)
  level: number;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  email: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  responseTimeHours: number;
}

export class SLADto {
  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SLAMetricDto)
  metrics: SLAMetricDto[];

  @ApiProperty({ enum: ['weekly', 'monthly', 'quarterly'] })
  @IsString()
  reportingFrequency: string;

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SLAEscalationContactDto)
  escalationContacts: SLAEscalationContactDto[];
}

export class TermsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  governingLaw?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  jurisdiction?: string;

  @ApiPropertyOptional({ enum: ['negotiation', 'mediation', 'arbitration', 'litigation'] })
  @IsOptional()
  @IsString()
  disputeResolution?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  arbitrationRules?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  forceMajeure?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  forceMajeureClause?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  limitationOfLiability?: {
    type: 'cap' | 'multiple' | 'uncapped';
    value?: number;
    description?: string;
  };

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  indemnification?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  confidentiality?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  ipOwnership?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  termination?: {
    noticePeriodDays: number;
    terminationForCause?: boolean;
    terminationForConvenience?: boolean;
    curePeriodDays?: number;
  };

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  insuranceRequirements?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  complianceRequirements?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  dataProtection?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  exportControl?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  antiCorruption?: boolean;
}

export class RenewalTermsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  maxRenewals?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  renewalCount?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  priceAdjustment?: {
    type: 'fixed' | 'percentage' | 'cpi' | 'negotiated';
    value?: number;
    cap?: number;
  };

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  termsChanges?: string;
}

export class ContractMetadataDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  department?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  costCenter?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  projectId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  parentContractId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  relatedContracts?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  externalReference?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sourceSystem?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  customFields?: Record<string, any>;
}

export class CreateContractDto {
  @ApiProperty()
  @IsString()
  title: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: ContractType })
  @IsEnum(ContractType)
  type: ContractType;

  @ApiPropertyOptional({ enum: ContractStatus })
  @IsOptional()
  @IsEnum(ContractStatus)
  status?: ContractStatus;

  @ApiPropertyOptional({ enum: ContractRiskLevel })
  @IsOptional()
  @IsEnum(ContractRiskLevel)
  riskLevel?: ContractRiskLevel;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @IsDecimal()
  value?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  currency?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  effectiveDate?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  expirationDate?: Date;

  @ApiPropertyOptional({ enum: RenewalType })
  @IsOptional()
  @IsEnum(RenewalType)
  renewalType?: RenewalType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(365)
  renewalNoticeDays?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  autoRenewalPeriodMonths?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => RenewalTermsDto)
  renewalTerms?: RenewalTermsDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => PaymentTermsDto)
  paymentTerms?: PaymentTermsDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DeliverableDto)
  deliverables?: DeliverableDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MilestoneDto)
  milestones?: MilestoneDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => SLADto)
  sla?: SLADto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => TermsDto)
  terms?: TermsDto;

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ContractPartyDto)
  parties: ContractPartyDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ContractMetadataDto)
  metadata?: ContractMetadataDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  supplierId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  ownerId?: string;
}

export class UpdateContractDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: ContractType })
  @IsOptional()
  @IsEnum(ContractType)
  type?: ContractType;

  @ApiPropertyOptional({ enum: ContractStatus })
  @IsOptional()
  @IsEnum(ContractStatus)
  status?: ContractStatus;

  @ApiPropertyOptional({ enum: ContractRiskLevel })
  @IsOptional()
  @IsEnum(ContractRiskLevel)
  riskLevel?: ContractRiskLevel;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @IsDecimal()
  value?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  effectiveDate?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  expirationDate?: Date;

  @ApiPropertyOptional({ enum: RenewalType })
  @IsOptional()
  @IsEnum(RenewalType)
  renewalType?: RenewalType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(365)
  renewalNoticeDays?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  autoRenewalPeriodMonths?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => RenewalTermsDto)
  renewalTerms?: RenewalTermsDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => PaymentTermsDto)
  paymentTerms?: PaymentTermsDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DeliverableDto)
  deliverables?: DeliverableDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MilestoneDto)
  milestones?: MilestoneDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => SLADto)
  sla?: SLADto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => TermsDto)
  terms?: TermsDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ContractPartyDto)
  parties?: ContractPartyDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ContractMetadataDto)
  metadata?: ContractMetadataDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  ownerId?: string;
}

export class ContractQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: ContractType })
  @IsOptional()
  @IsEnum(ContractType)
  type?: ContractType;

  @ApiPropertyOptional({ enum: ContractStatus })
  @IsOptional()
  @IsEnum(ContractStatus)
  status?: ContractStatus;

  @ApiPropertyOptional({ enum: ContractRiskLevel })
  @IsOptional()
  @IsEnum(ContractRiskLevel)
  riskLevel?: ContractRiskLevel;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  supplierId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  ownerId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  effectiveFrom?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  effectiveTo?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  expirationFrom?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  expirationTo?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  expiringSoon?: boolean;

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