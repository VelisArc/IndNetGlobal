import { IsString, IsOptional, IsEnum, IsNumber, IsDateString, IsUUID, IsObject, Min, ValidateNested, IsArray, ArrayMinSize, Max } from 'class-validator';
import { Type } from 'class-transformer';
import { RevenueLeakageType, RevenueLeakageStatus, RevenueLeakageSeverity } from '../entities/revenue-leakage-case.entity';
import { LeakageLineItemType } from '../entities/revenue-leakage-line-item.entity';

export class CreateRevenueLeakageCaseDto {
  @IsEnum(RevenueLeakageType)
  leakageType: RevenueLeakageType;

  @IsOptional()
  @IsEnum(RevenueLeakageStatus)
  status?: RevenueLeakageStatus;

  @IsOptional()
  @IsEnum(RevenueLeakageSeverity)
  severity?: RevenueLeakageSeverity;

  @IsString()
  title: string;

  @IsString()
  description: string;

  @IsNumber()
  @Min(0)
  estimatedLeakageAmount: number;

  @IsOptional()
  @IsString()
  customerId?: string;

  @IsOptional()
  @IsString()
  customerName?: string;

  @IsOptional()
  @IsString()
  contractId?: string;

  @IsOptional()
  @IsString()
  contractName?: string;

  @IsOptional()
  @IsString()
  invoiceId?: string;

  @IsOptional()
  @IsString()
  invoiceNumber?: string;

  @IsOptional()
  @IsString()
  currency?: string;

  @IsOptional()
  @IsUUID()
  ownerId?: string;

  @IsOptional()
  @IsUUID()
  assignedToId?: string;

  @IsOptional()
  @IsObject()
  evidence?: Record<string, any>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class UpdateRevenueLeakageCaseDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(RevenueLeakageType)
  leakageType?: RevenueLeakageType;

  @IsOptional()
  @IsEnum(RevenueLeakageStatus)
  status?: RevenueLeakageStatus;

  @IsOptional()
  @IsEnum(RevenueLeakageSeverity)
  severity?: RevenueLeakageSeverity;

  @IsOptional()
  @IsNumber()
  @Min(0)
  estimatedLeakageAmount?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  confirmedLeakageAmount?: number;

  @IsOptional()
  @IsString()
  customerId?: string;

  @IsOptional()
  @IsString()
  customerName?: string;

  @IsOptional()
  @IsString()
  contractId?: string;

  @IsOptional()
  @IsString()
  contractName?: string;

  @IsOptional()
  @IsString()
  invoiceId?: string;

  @IsOptional()
  @IsString()
  invoiceNumber?: string;

  @IsOptional()
  @IsString()
  currency?: string;

  @IsOptional()
  @IsUUID()
  ownerId?: string;

  @IsOptional()
  @IsUUID()
  assignedToId?: string;

  @IsOptional()
  @IsString()
  rootCause?: string;

  @IsOptional()
  @IsString()
  resolutionNotes?: string;

  @IsOptional()
  @IsObject()
  evidence?: Record<string, any>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class ListRevenueLeakageCasesDto {
  @IsOptional()
  @IsEnum(RevenueLeakageStatus)
  status?: RevenueLeakageStatus;

  @IsOptional()
  @IsEnum(RevenueLeakageType)
  leakageType?: RevenueLeakageType;

  @IsOptional()
  @IsEnum(RevenueLeakageSeverity)
  severity?: RevenueLeakageSeverity;

  @IsOptional()
  @IsString()
  customerId?: string;

  @IsOptional()
  @IsString()
  contractId?: string;

  @IsOptional()
  @IsUUID()
  ownerId?: string;

  @IsOptional()
  @IsUUID()
  assignedToId?: string;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @Type(() => Number)
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @Min(1)
  @Max(200)
  limit?: number = 20;
}

export class AddLeakageLineItemDto {
  @IsEnum(LeakageLineItemType)
  lineType: LeakageLineItemType;

  @IsString()
  description: string;

  @IsNumber()
  @Min(0)
  expectedAmount: number;

  @IsNumber()
  @Min(0)
  actualAmount: number;

  @IsOptional()
  @IsString()
  sourceDocumentId?: string;

  @IsOptional()
  @IsString()
  sourceDocumentNumber?: string;

  @IsOptional()
  @IsDateString()
  transactionDate?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class UpdateCaseStatusDto {
  @IsEnum(RevenueLeakageStatus)
  status: RevenueLeakageStatus;

  @IsOptional()
  @IsNumber()
  @Min(0)
  recoveredAmount?: number;

  @IsOptional()
  @IsString()
  rootCause?: string;

  @IsOptional()
  @IsString()
  resolutionNotes?: string;
}

export class RunLeakageDetectionDto {
  @IsOptional()
  @IsString()
  customerId?: string;

  @IsOptional()
  @IsString()
  contractId?: string;

  @IsOptional()
  @IsDateString()
  fromDate?: string;

  @IsOptional()
  @IsDateString()
  toDate?: string;

  @IsOptional()
  @Type(() => Boolean)
  autoCreateCases?: boolean;
}
