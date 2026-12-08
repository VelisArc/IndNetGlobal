import {
  IsString,
  IsOptional,
  IsEnum,
  IsUUID,
  IsNumber,
  IsBoolean,
  IsObject,
  IsArray,
  ValidateNested,
  Min,
  Max,
  Length,
  IsDate,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  DataProductStatus,
  DataProductType,
  DataContractStatus,
  DataDomainStatus,
  AccessRequestStatus,
  DataQualityDimension,
} from '../entities/data-mesh.entity';

export class CreateDomainDto {
  @IsString()
  @Length(1, 100)
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  displayName?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @IsOptional()
  @IsEnum(DataDomainStatus)
  status?: DataDomainStatus;

  @IsOptional()
  @IsObject()
  ownership?: Record<string, any>;

  @IsOptional()
  @IsObject()
  governance?: Record<string, any>;

  @IsOptional()
  @IsObject()
  sla?: Record<string, any>;
}

export class UpdateDomainDto {
  @IsOptional()
  @IsString()
  @Length(1, 100)
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  displayName?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @IsOptional()
  @IsEnum(DataDomainStatus)
  status?: DataDomainStatus;

  @IsOptional()
  @IsObject()
  ownership?: Record<string, any>;

  @IsOptional()
  @IsObject()
  governance?: Record<string, any>;

  @IsOptional()
  @IsObject()
  sla?: Record<string, any>;
}

export class DomainFilterDto {
  @IsOptional()
  @IsEnum(DataDomainStatus)
  status?: DataDomainStatus;

  @IsOptional()
  @IsUUID()
  ownerId?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @IsOptional()
  @IsString()
  sortBy?: string = 'createdAt';

  @IsOptional()
  @IsString()
  sortOrder?: 'ASC' | 'DESC' = 'DESC';
}

export class CreateDataProductDto {
  @IsString()
  @Length(1, 100)
  name: string;

  @IsString()
  @Length(1, 255)
  displayName: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(DataProductType)
  productType: DataProductType;

  @IsOptional()
  @IsEnum(DataProductStatus)
  status?: DataProductStatus;

  @IsOptional()
  @IsString()
  @Length(1, 50)
  version?: string;

  @IsOptional()
  @IsObject()
  schema?: Record<string, any>;

  @IsOptional()
  @IsObject()
  sampleData?: Record<string, any>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsObject()
  documentation?: Record<string, any>;

  @IsOptional()
  @IsObject()
  accessInfo?: Record<string, any>;

  @IsOptional()
  @IsObject()
  pricing?: Record<string, any>;

  @IsOptional()
  @IsObject()
  sla?: Record<string, any>;

  @IsOptional()
  @IsObject()
  qualityMetrics?: Record<string, any>;

  @IsOptional()
  @IsObject()
  lineage?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  dependencies?: Record<string, any>[];

  @IsUUID()
  domainId: string;
}

export class UpdateDataProductDto {
  @IsOptional()
  @IsString()
  @Length(1, 100)
  name?: string;

  @IsOptional()
  @IsString()
  @Length(1, 255)
  displayName?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(DataProductStatus)
  status?: DataProductStatus;

  @IsOptional()
  @IsString()
  @Length(1, 50)
  version?: string;

  @IsOptional()
  @IsObject()
  schema?: Record<string, any>;

  @IsOptional()
  @IsObject()
  sampleData?: Record<string, any>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsObject()
  documentation?: Record<string, any>;

  @IsOptional()
  @IsObject()
  accessInfo?: Record<string, any>;

  @IsOptional()
  @IsObject()
  pricing?: Record<string, any>;

  @IsOptional()
  @IsObject()
  sla?: Record<string, any>;

  @IsOptional()
  @IsObject()
  qualityMetrics?: Record<string, any>;

  @IsOptional()
  @IsObject()
  lineage?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  dependencies?: Record<string, any>[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  consumers?: Record<string, any>[];
}

export class DataProductFilterDto {
  @IsOptional()
  @IsEnum(DataProductStatus)
  status?: DataProductStatus;

  @IsOptional()
  @IsEnum(DataProductType)
  productType?: DataProductType;

  @IsOptional()
  @IsUUID()
  domainId?: string;

  @IsOptional()
  @IsUUID()
  ownerId?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @Type(() => Date)
  startDate?: Date;

  @IsOptional()
  @Type(() => Date)
  endDate?: Date;

  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @IsOptional()
  @IsString()
  sortBy?: string = 'createdAt';

  @IsOptional()
  @IsString()
  sortOrder?: 'ASC' | 'DESC' = 'DESC';
}

export class CreateDataProductVersionDto {
  @IsString()
  @Length(1, 50)
  version: string;

  @IsOptional()
  @IsObject()
  schema?: Record<string, any>;

  @IsOptional()
  @IsString()
  changelog?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  breakingChanges?: Record<string, any>[];

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class CreateDataContractDto {
  @IsString()
  @Length(1, 255)
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(DataContractStatus)
  status?: DataContractStatus;

  @IsOptional()
  @IsString()
  @Length(1, 50)
  version?: string;

  @IsObject()
  schema: Record<string, any>;

  @IsOptional()
  @IsObject()
  semantics?: Record<string, any>;

  @IsOptional()
  @IsObject()
  qualityRequirements?: Record<string, any>;

  @IsOptional()
  @IsObject()
  sla?: Record<string, any>;

  @IsOptional()
  @IsObject()
  accessPolicy?: Record<string, any>;

  @IsOptional()
  @IsObject()
  pricing?: Record<string, any>;

  @IsOptional()
  @IsObject()
  terms?: Record<string, any>;

  @IsUUID()
  dataProductId: string;

  @IsUUID()
  consumerId: string;

  @IsOptional()
  @Type(() => Date)
  effectiveFrom?: Date;

  @IsOptional()
  @Type(() => Date)
  effectiveTo?: Date;
}

export class UpdateDataContractDto {
  @IsOptional()
  @IsString()
  @Length(1, 255)
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(DataContractStatus)
  status?: DataContractStatus;

  @IsOptional()
  @IsString()
  @Length(1, 50)
  version?: string;

  @IsOptional()
  @IsObject()
  schema?: Record<string, any>;

  @IsOptional()
  @IsObject()
  semantics?: Record<string, any>;

  @IsOptional()
  @IsObject()
  qualityRequirements?: Record<string, any>;

  @IsOptional()
  @IsObject()
  sla?: Record<string, any>;

  @IsOptional()
  @IsObject()
  accessPolicy?: Record<string, any>;

  @IsOptional()
  @IsObject()
  pricing?: Record<string, any>;

  @IsOptional()
  @IsObject()
  terms?: Record<string, any>;

  @IsOptional()
  @Type(() => Date)
  effectiveFrom?: Date;

  @IsOptional()
  @Type(() => Date)
  effectiveTo?: Date;
}

export class SignDataContractDto {
  @IsUUID()
  signedBy: string;

  @IsOptional()
  @IsBoolean()
  asProvider?: boolean = false;
}

export class DataContractFilterDto {
  @IsOptional()
  @IsEnum(DataContractStatus)
  status?: DataContractStatus;

  @IsOptional()
  @IsUUID()
  dataProductId?: string;

  @IsOptional()
  @IsUUID()
  providerId?: string;

  @IsOptional()
  @IsUUID()
  consumerId?: string;

  @IsOptional()
  @Type(() => Date)
  startDate?: Date;

  @IsOptional()
  @Type(() => Date)
  endDate?: Date;

  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @IsOptional()
  @IsString()
  sortBy?: string = 'createdAt';

  @IsOptional()
  @IsString()
  sortOrder?: 'ASC' | 'DESC' = 'DESC';
}

export class CreateAccessRequestDto {
  @IsString()
  @Length(1, 255)
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsString()
  justification: string;

  @IsOptional()
  @IsObject()
  requestedAccess?: Record<string, any>;

  @IsUUID()
  dataProductId: string;

  @IsOptional()
  @Type(() => Date)
  expiresAt?: Date;
}

export class ReviewAccessRequestDto {
  @IsUUID()
  reviewerId: string;

  @IsEnum(AccessRequestStatus)
  status: AccessRequestStatus;

  @IsOptional()
  @IsString()
  reviewNotes?: string;

  @IsOptional()
  @IsObject()
  grantedAccess?: Record<string, any>;
}

export class AccessRequestFilterDto {
  @IsOptional()
  @IsEnum(AccessRequestStatus)
  status?: AccessRequestStatus;

  @IsOptional()
  @IsUUID()
  dataProductId?: string;

  @IsOptional()
  @IsUUID()
  requesterId?: string;

  @IsOptional()
  @Type(() => Date)
  startDate?: Date;

  @IsOptional()
  @Type(() => Date)
  endDate?: Date;

  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @IsOptional()
  @IsString()
  sortBy?: string = 'createdAt';

  @IsOptional()
  @IsString()
  sortOrder?: 'ASC' | 'DESC' = 'DESC';
}

export class CreateQualityCheckDto {
  @IsString()
  @Length(1, 100)
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(DataQualityDimension)
  dimension: DataQualityDimension;

  @IsObject()
  rule: Record<string, any>;

  @IsOptional()
  @IsObject()
  thresholds?: Record<string, any>;

  @IsUUID()
  dataProductId: string;
}

export class UpdateQualityCheckDto {
  @IsOptional()
  @IsString()
  @Length(1, 100)
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsObject()
  rule?: Record<string, any>;

  @IsOptional()
  @IsObject()
  thresholds?: Record<string, any>;
}

export class RunQualityChecksDto {
  @IsString()
  @Length(1, 100)
  name: string;

  @IsArray()
  @IsUUID('4', { each: true })
  checkIds: string[];
}

export class QualityCheckFilterDto {
  @IsOptional()
  @IsEnum(DataQualityDimension)
  dimension?: DataQualityDimension;

  @IsOptional()
  @IsUUID()
  dataProductId?: string;

  @IsOptional()
  @IsBoolean()
  passed?: boolean;

  @IsOptional()
  @Type(() => Date)
  startDate?: Date;

  @IsOptional()
  @Type(() => Date)
  endDate?: Date;

  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}

export class CreateLineageEdgeDto {
  @IsString()
  @Length(1, 100)
  sourceType: string;

  @IsString()
  @Length(1, 255)
  sourceId: string;

  @IsString()
  @Length(1, 100)
  targetType: string;

  @IsString()
  @Length(1, 255)
  targetId: string;

  @IsString()
  @Length(1, 50)
  edgeType: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @IsOptional()
  @IsObject()
  transformation?: Record<string, any>;

  @IsOptional()
  @Type(() => Date)
  validFrom?: Date;

  @IsOptional()
  @Type(() => Date)
  validTo?: Date;
}

export class LineageFilterDto {
  @IsOptional()
  @IsString()
  sourceType?: string;

  @IsOptional()
  @IsString()
  sourceId?: string;

  @IsOptional()
  @IsString()
  targetType?: string;

  @IsOptional()
  @IsString()
  targetId?: string;

  @IsOptional()
  @IsString()
  edgeType?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 100;
}

export class CreatePolicyDto {
  @IsString()
  @Length(1, 100)
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsString()
  @Length(1, 50)
  policyType: string;

  @IsObject()
  rules: Record<string, any>;

  @IsOptional()
  @IsBoolean()
  isEnabled?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0)
  priority?: number;

  @IsOptional()
  @IsUUID()
  domainId?: string;
}

export class UpdatePolicyDto {
  @IsOptional()
  @IsString()
  @Length(1, 100)
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsObject()
  rules?: Record<string, any>;

  @IsOptional()
  @IsBoolean()
  isEnabled?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0)
  priority?: number;
}

export class PolicyFilterDto {
  @IsOptional()
  @IsString()
  policyType?: string;

  @IsOptional()
  @IsBoolean()
  isEnabled?: boolean;

  @IsOptional()
  @IsUUID()
  domainId?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}

export class AnalyticsFilterDto {
  @IsOptional()
  @Type(() => Date)
  startDate?: Date;

  @IsOptional()
  @Type(() => Date)
  endDate?: Date;

  @IsOptional()
  @IsUUID()
  dataProductId?: string;
}

export class DomainResultDto {
  id: string;
  name: string;
  displayName?: string;
  description?: string;
  status: DataDomainStatus;
  productsCount: number;
  ownerId: string;
  createdAt: Date;
}

export class DataProductResultDto {
  id: string;
  name: string;
  displayName: string;
  productType: DataProductType;
  status: DataProductStatus;
  version: string;
  domainId: string;
  domainName: string;
  ownerId: string;
  tags?: string[];
  publishedAt?: Date;
  createdAt: Date;
}

export class DataContractResultDto {
  id: string;
  name: string;
  status: DataContractStatus;
  version: string;
  dataProductId: string;
  dataProductName: string;
  providerId: string;
  consumerId: string;
  effectiveFrom?: Date;
  effectiveTo?: Date;
  createdAt: Date;
}

export class AccessRequestResultDto {
  id: string;
  name: string;
  status: AccessRequestStatus;
  dataProductId: string;
  dataProductName: string;
  requesterId: string;
  createdAt: Date;
  reviewedAt?: Date;
}