import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { CloudEnvironment, CloudProvider } from '../entities/cloud-cost-record.entity';
import { CloudBudgetPeriod, CloudBudgetScope } from '../entities/cloud-budget.entity';
import {
  OptimizationConfidence,
  OptimizationEffort,
  OptimizationType,
} from '../entities/cloud-optimization-recommendation.entity';
import { CommitmentTerm, CommitmentType } from '../entities/cloud-commitment.entity';

export class CreateCostRecordDto {
  @IsOptional() @IsEnum(CloudProvider) provider?: CloudProvider;
  @IsOptional() @IsString() accountId?: string;
  @IsString() service: string;
  @IsOptional() @IsString() region?: string;
  @IsOptional() @IsString() costCenter?: string;
  @IsOptional() @IsString() team?: string;
  @IsOptional() @IsEnum(CloudEnvironment) environment?: CloudEnvironment;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) usageAmount?: number;
  @IsOptional() @IsString() usageUnit?: string;
  @Type(() => Number) @IsNumber() @Min(0) costAmount: number;
  @IsOptional() @IsString() currency?: string;
  @IsOptional() @IsDateString() billingDate?: string;
  @IsOptional() @IsObject() tags?: Record<string, string>;
}

export class IngestCostsDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateCostRecordDto)
  records: CreateCostRecordDto[];
}

export class ListCostRecordsDto {
  @IsOptional() @IsString() search?: string;
  @IsOptional() @IsEnum(CloudProvider) provider?: CloudProvider;
  @IsOptional() @IsString() service?: string;
  @IsOptional() @IsString() team?: string;
  @IsOptional() @IsString() costCenter?: string;
  @IsOptional() @IsEnum(CloudEnvironment) environment?: CloudEnvironment;
  @IsOptional() @IsDateString() fromDate?: string;
  @IsOptional() @IsDateString() toDate?: string;
  @IsOptional() @IsBoolean() anomaliesOnly?: boolean;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(200) limit?: number;
}

export class CreateBudgetDto {
  @IsString() name: string;
  @IsOptional() @IsEnum(CloudBudgetScope) scope?: CloudBudgetScope;
  @IsOptional() @IsString() scopeValue?: string;
  @IsOptional() @IsEnum(CloudBudgetPeriod) period?: CloudBudgetPeriod;
  @Type(() => Number) @IsNumber() @Min(0) amount: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(1) @Max(200) thresholdPercent?: number;
  @IsOptional() @IsArray() alertEmails?: string[];
  @IsOptional() @IsDateString() startDate?: string;
  @IsOptional() @IsDateString() endDate?: string;
}

export class UpdateBudgetDto {
  @IsOptional() @IsString() name?: string;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) amount?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(1) @Max(200) thresholdPercent?: number;
  @IsOptional() @IsArray() alertEmails?: string[];
  @IsOptional() @IsBoolean() active?: boolean;
}

export class CreateRecommendationDto {
  @IsEnum(OptimizationType) type: OptimizationType;
  @IsString() resourceId: string;
  @IsString() service: string;
  @IsOptional() @IsString() region?: string;
  @IsOptional() @IsString() team?: string;
  @Type(() => Number) @IsNumber() @Min(0) currentMonthlyCost: number;
  @IsOptional() @IsEnum(OptimizationConfidence) confidence?: OptimizationConfidence;
  @IsOptional() @IsEnum(OptimizationEffort) effort?: OptimizationEffort;
  @IsOptional() @IsString() rationale?: string;
  @IsOptional() @IsObject() action?: Record<string, any>;
  @IsOptional() @IsString() owner?: string;
}

export class UpdateRecommendationDto {
  @IsOptional() @IsEnum(OptimizationConfidence) confidence?: OptimizationConfidence;
  @IsOptional() @IsEnum(OptimizationEffort) effort?: OptimizationEffort;
  @IsOptional() @IsString() owner?: string;
  @IsOptional() @IsString() rationale?: string;
}

export class CreateCommitmentDto {
  @IsEnum(CommitmentType) type: CommitmentType;
  @IsOptional() @IsEnum(CloudProvider) provider?: CloudProvider;
  @IsString() service: string;
  @IsOptional() @IsString() region?: string;
  @IsOptional() @IsEnum(CommitmentTerm) term?: CommitmentTerm;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) upfrontCost?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) monthlyCost?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(100) coveragePercent?: number;
  @IsOptional() @IsDateString() startDate?: string;
  @IsOptional() @IsDateString() endDate?: string;
}

export class UpdateCommitmentDto {
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(100) coveragePercent?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(100) utilizationPercent?: number;
  @IsOptional() @IsDateString() endDate?: string;
}

export class ForecastQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(365) days?: number;
  @IsOptional() @IsString() service?: string;
}
