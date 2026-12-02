import {
  IsString,
  IsOptional,
  IsEnum,
  IsUUID,
  IsNumber,
  IsBoolean,
  IsDate,
  IsArray,
  ValidateNested,
  IsObject,
  Min,
  Max,
  Length,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  SupplierLifecycleStage,
  SupplierTier,
  SupplierStatus,
} from '../entities/supplier-lifecycle.entity';

export class CreateSupplierLifecycleDto {
  @IsUUID()
  organizationId: string;

  @IsUUID()
  supplierId: string;

  @IsString()
  @Length(1, 200)
  supplierName: string;

  @IsOptional()
  @IsEnum(SupplierLifecycleStage)
  stage?: SupplierLifecycleStage;

  @IsOptional()
  @IsEnum(SupplierStatus)
  status?: SupplierStatus;

  @IsOptional()
  @IsEnum(SupplierTier)
  tier?: SupplierTier;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsObject()
  classification?: any;

  @IsOptional()
  @IsObject()
  contactInfo?: any;

  @IsOptional()
  @IsObject()
  financialProfile?: any;

  @IsOptional()
  @IsObject()
  operationalProfile?: any;

  @IsOptional()
  @IsUUID()
  relationshipManagerId?: string;

  @IsOptional()
  @IsUUID()
  executiveSponsorId?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @IsOptional()
  @IsObject()
  customFields?: Record<string, any>;
}

export class UpdateSupplierLifecycleDto {
  @IsOptional()
  @IsEnum(SupplierLifecycleStage)
  stage?: SupplierLifecycleStage;

  @IsOptional()
  @IsEnum(SupplierStatus)
  status?: SupplierStatus;

  @IsOptional()
  @IsEnum(SupplierTier)
  tier?: SupplierTier;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsObject()
  classification?: any;

  @IsOptional()
  @IsObject()
  contactInfo?: any;

  @IsOptional()
  @IsObject()
  financialProfile?: any;

  @IsOptional()
  @IsObject()
  operationalProfile?: any;

  @IsOptional()
  @IsObject()
  activeData?: any;

  @IsOptional()
  @IsObject()
  strategicData?: any;

  @IsOptional()
  @IsObject()
  phasingOutData?: any;

  @IsOptional()
  @IsObject()
  kpis?: any;

  @IsOptional()
  @IsObject()
  riskProfile?: any;

  @IsOptional()
  @IsObject()
  complianceStatus?: any;

  @IsOptional()
  @IsUUID()
  relationshipManagerId?: string;

  @IsOptional()
  @IsUUID()
  executiveSponsorId?: string;

  @IsOptional()
  @IsObject()
  stakeholderMap?: any;

  @IsOptional()
  @IsObject()
  communicationPlan?: any;

  @IsOptional()
  @IsObject()
  developmentPlan?: any;

  @IsOptional()
  @IsObject()
  innovationProgram?: any;

  @IsOptional()
  @IsObject()
  contractSummary?: any;

  @IsOptional()
  @IsObject()
  governance?: any;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @IsOptional()
  @IsObject()
  customFields?: Record<string, any>;
}

export class SupplierLifecycleQueryDto {
  @IsOptional()
  @IsUUID()
  organizationId?: string;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsEnum(SupplierLifecycleStage)
  stage?: SupplierLifecycleStage;

  @IsOptional()
  @IsEnum(SupplierStatus)
  status?: SupplierStatus;

  @IsOptional()
  @IsEnum(SupplierTier)
  tier?: SupplierTier;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsUUID()
  relationshipManagerId?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  pageSize?: number = 20;

  @IsOptional()
  @IsString()
  sortBy?: string = 'createdAt';

  @IsOptional()
  @IsString()
  sortOrder?: 'ASC' | 'DESC' = 'DESC';
}

export class AdvanceStageDto {
  @IsEnum(SupplierLifecycleStage)
  targetStage: SupplierLifecycleStage;

  @IsOptional()
  @IsString()
  reason?: string;

  @IsOptional()
  @IsObject()
  data?: any;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  approvals?: string[];
}

export class BulkStageAdvanceDto {
  @IsArray()
  @IsUUID('4', { each: true })
  lifecycleIds: string[];

  @IsEnum(SupplierLifecycleStage)
  targetStage: SupplierLifecycleStage;

  @IsOptional()
  @IsString()
  reason?: string;
}