import {
  IsArray, IsBoolean, IsDateString, IsEnum, IsInt, IsNumber, IsObject,
  IsOptional, IsString, Max, Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  DataPriceModel,
  DataProductDomain,
  DataProductFormat,
  DataProductStatus,
  DataSensitivity,
} from '../entities/data-product.entity';
import { DataAccessLevel, DataSubscriptionStatus } from '../entities/data-subscription.entity';
import { DataQualityMetricType } from '../entities/data-quality-metric.entity';

export class CreateDataProductDto {
  @IsString() name: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsEnum(DataProductDomain) domain?: DataProductDomain;
  @IsOptional() @IsEnum(DataProductFormat) format?: DataProductFormat;
  @IsOptional() @IsEnum(DataSensitivity) sensitivity?: DataSensitivity;
  @IsOptional() @IsString() ownerTeam?: string;
  @IsOptional() @IsString() steward?: string;
  @IsOptional() @IsArray() tags?: string[];
  @IsOptional() @IsObject() schema?: Record<string, any>;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) freshnessMinutes?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(100) slaUptimeTarget?: number;
  @IsOptional() @IsEnum(DataPriceModel) priceModel?: DataPriceModel;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) pricePerUse?: number;
}

export class UpdateDataProductDto {
  @IsOptional() @IsString() name?: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsEnum(DataProductDomain) domain?: DataProductDomain;
  @IsOptional() @IsEnum(DataProductFormat) format?: DataProductFormat;
  @IsOptional() @IsEnum(DataSensitivity) sensitivity?: DataSensitivity;
  @IsOptional() @IsString() ownerTeam?: string;
  @IsOptional() @IsString() steward?: string;
  @IsOptional() @IsArray() tags?: string[];
  @IsOptional() @IsObject() schema?: Record<string, any>;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) freshnessMinutes?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(100) slaUptimeTarget?: number;
  @IsOptional() @IsEnum(DataPriceModel) priceModel?: DataPriceModel;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) pricePerUse?: number;
}

export class ListDataProductsDto {
  @IsOptional() @IsString() search?: string;
  @IsOptional() @IsEnum(DataProductStatus) status?: DataProductStatus;
  @IsOptional() @IsEnum(DataProductDomain) domain?: DataProductDomain;
  @IsOptional() @IsEnum(DataProductFormat) format?: DataProductFormat;
  @IsOptional() @IsEnum(DataSensitivity) sensitivity?: DataSensitivity;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit?: number;
}

export class RequestSubscriptionDto {
  @IsString() subscriberTeam: string;
  @IsOptional() @IsString() subscriberUser?: string;
  @IsOptional() @IsString() purpose?: string;
  @IsOptional() @IsEnum(DataAccessLevel) accessLevel?: DataAccessLevel;
}

export class UpdateSubscriptionDto {
  @IsOptional() @IsEnum(DataSubscriptionStatus) status?: DataSubscriptionStatus;
  @IsOptional() @IsEnum(DataAccessLevel) accessLevel?: DataAccessLevel;
  @IsOptional() @IsDateString() expiresAt?: string;
}

export class RecordQualityMetricDto {
  @IsEnum(DataQualityMetricType) metricType: DataQualityMetricType;
  @Type(() => Number) @IsNumber() measuredValue: number;
  @Type(() => Number) @IsNumber() targetValue: number;
  @IsOptional() @IsDateString() measuredAt?: string;
  @IsOptional() @IsObject() details?: Record<string, any>;
}

export class AddReviewDto {
  @IsString() reviewer: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(5) rating: number;
  @IsOptional() @IsString() comment?: string;
}

export class RecordUsageDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) count?: number;
}
