import {
  IsString,
  IsOptional,
  IsEnum,
  IsNumber,
  IsInt,
  IsDateString,
  IsArray,
  IsUUID,
  IsObject,
  Min,
  Max,
  ValidateNested,
  ArrayMinSize,
} from 'class-validator';
import { Type } from 'class-transformer';
import { WaterfallAnalysisStatus } from '../entities/price-waterfall-analysis.entity';
import { WaterfallStepType } from '../entities/price-waterfall-step.entity';
import { LeakageFindingStatus, LeakageSeverity, LeakageType } from '../entities/margin-leakage-finding.entity';
import { PriceOverrideStatus } from '../entities/price-override-audit.entity';

export class CreateWaterfallAnalysisDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  customerId?: string;

  @IsOptional()
  @IsString()
  customerName?: string;

  @IsOptional()
  @IsString()
  productId?: string;

  @IsOptional()
  @IsString()
  productName?: string;

  @IsOptional()
  @IsString()
  productCategory?: string;

  @IsDateString()
  periodStart: string;

  @IsDateString()
  periodEnd: string;

  @IsOptional()
  @IsString()
  currency?: string;

  @IsNumber()
  @Min(0)
  listPrice: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  targetMarginPct?: number;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class UpdateWaterfallAnalysisDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsDateString()
  periodStart?: string;

  @IsOptional()
  @IsDateString()
  periodEnd?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  listPrice?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  targetMarginPct?: number;

  @IsOptional()
  @IsEnum(WaterfallAnalysisStatus)
  status?: WaterfallAnalysisStatus;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class ListWaterfallAnalysesDto {
  @IsOptional()
  @IsEnum(WaterfallAnalysisStatus)
  status?: WaterfallAnalysisStatus;

  @IsOptional()
  @IsString()
  customerId?: string;

  @IsOptional()
  @IsString()
  productId?: string;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number = 20;
}

export class AddWaterfallStepDto {
  @IsEnum(WaterfallStepType)
  stepType: WaterfallStepType;

  @IsString()
  label: string;

  @IsOptional()
  @IsString()
  driver?: string;

  @IsOptional()
  @IsString()
  referenceDocument?: string;

  @IsNumber()
  @Min(0)
  amount: number;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class UpdateFindingStatusDto {
  @IsEnum(LeakageFindingStatus)
  status: LeakageFindingStatus;

  @IsOptional()
  @IsNumber()
  @Min(0)
  recoveredAmount?: number;

  @IsOptional()
  @IsString()
  rootCause?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class ListLeakageFindingsDto {
  @IsOptional()
  @IsEnum(LeakageType)
  leakageType?: LeakageType;

  @IsOptional()
  @IsEnum(LeakageSeverity)
  severity?: LeakageSeverity;

  @IsOptional()
  @IsEnum(LeakageFindingStatus)
  status?: LeakageFindingStatus;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number = 20;
}

export class CreatePriceOverrideDto {
  @IsString()
  productId: string;

  @IsOptional()
  @IsString()
  productName?: string;

  @IsOptional()
  @IsString()
  sku?: string;

  @IsOptional()
  @IsString()
  customerId?: string;

  @IsOptional()
  @IsString()
  customerName?: string;

  @IsNumber()
  @Min(0.01)
  listPrice: number;

  @IsNumber()
  @Min(0)
  overridePrice: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  quantity?: number;

  @IsString()
  reason: string;

  @IsOptional()
  @IsString()
  currency?: string;

  @IsOptional()
  @IsDateString()
  expiresAt?: string;
}

export class ReviewPriceOverrideDto {
  @IsEnum([PriceOverrideStatus.APPROVED, PriceOverrideStatus.REJECTED])
  decision: PriceOverrideStatus.APPROVED | PriceOverrideStatus.REJECTED;

  @IsOptional()
  @IsString()
  approvalNotes?: string;
}

export class ListPriceOverridesDto {
  @IsOptional()
  @IsEnum(PriceOverrideStatus)
  status?: PriceOverrideStatus;

  @IsOptional()
  @IsString()
  customerId?: string;

  @IsOptional()
  @IsString()
  productId?: string;

  @IsOptional()
  @IsUUID()
  requestedById?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number = 20;
}

export class BulkAddStepsDto {
  @IsArray()
  @ValidateNested({ each: true })
  @ArrayMinSize(1)
  @Type(() => AddWaterfallStepDto)
  steps: AddWaterfallStepDto[];
}
