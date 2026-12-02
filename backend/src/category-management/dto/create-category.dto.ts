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
  CategoryStatus,
  CategoryType,
  CategoryCriticality,
  SpendVisibility,
} from '../entities/category.entity';

export class CreateCategoryDto {
  // Organization scope is set from the authenticated user by the controller.
  @IsOptional()
  @IsUUID()
  organizationId?: string;

  @IsString()
  @Length(1, 200)
  name: string;

  @IsString()
  @Length(1, 100)
  code: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(CategoryType)
  type?: CategoryType;

  @IsOptional()
  @IsEnum(CategoryStatus)
  status?: CategoryStatus;

  @IsOptional()
  @IsEnum(CategoryCriticality)
  criticality?: CategoryCriticality;

  @IsOptional()
  @IsEnum(SpendVisibility)
  spendVisibility?: SpendVisibility;

  @IsOptional()
  @IsUUID()
  parentId?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  annualSpend?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  forecastedSpend?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  savingsTargetPercentage?: number;

  @IsOptional()
  @IsUUID()
  categoryManagerId?: string;

  @IsOptional()
  @IsUUID()
  categoryLeadId?: string;

  @IsOptional()
  @IsObject()
  strategy?: {
    approach?: string;
    objectives?: string[];
    keyInitiatives?: string[];
    timeline?: { startDate: string; endDate: string; milestones: any[] };
    budget?: number;
    ownerId?: string;
    stakeholders?: string[];
    riskAppetite?: string;
    sourcingStrategy?: string;
    negotiationStrategy?: string;
    supplierStrategy?: string;
    sustainabilityGoals?: string[];
    diversityGoals?: string[];
  };

  @IsOptional()
  @IsObject()
  marketAnalysis?: {
    marketSize?: number;
    marketGrowthRate?: number;
    keyTrends?: string[];
    competitiveLandscape?: any;
    priceTrends?: any;
    technologyTrends?: string[];
    regulatoryEnvironment?: string[];
    supplyRiskFactors?: string[];
    demandDrivers?: string[];
    lastUpdated?: string;
    dataSources?: string[];
  };

  @IsOptional()
  @IsObject()
  supplierLandscape?: {
    totalSuppliers?: number;
    tier1Suppliers?: number;
    tier2Suppliers?: number;
    strategicSuppliers?: number;
    preferredSuppliers?: number;
    approvedSuppliers?: number;
    geographicalDistribution?: Record<string, number>;
    concentrationRisk?: number;
    hhiIndex?: number;
    topSupplierShare?: number;
    alternativeSources?: number;
  };

  @IsOptional()
  @IsObject()
  categoryTree?: {
    unspcsCode?: string;
    unspscVersion?: string;
    gpcCode?: string;
    customCodes?: Record<string, string>;
    attributes?: Record<string, any>;
    specifications?: Record<string, any>;
    complianceRequirements?: string[];
    certificationsRequired?: string[];
  };

  @IsOptional()
  @IsObject()
  governance?: {
    approvalWorkflowId?: string;
    policyIds?: string[];
    complianceFrameworks?: string[];
    auditFrequency?: string;
    lastAuditDate?: string;
    nextAuditDate?: string;
    auditStatus?: string;
    policyExceptions?: any[];
  };

  @IsOptional()
  @IsObject()
  budget?: {
    fiscalYear?: string;
    allocatedBudget?: number;
    committedSpend?: number;
    approvals?: any[];
  };

  @IsOptional()
  @IsObject()
  classification?: {
    unspscCode?: string;
    unspscDescription?: string;
    gpcCode?: string;
    gpcDescription?: string;
    customHierarchy?: string[];
    tags?: string[];
    keywords?: string[];
    synonyms?: string[];
    relatedCategories?: string[];
  };

  @IsOptional()
  @IsObject()
  collaboration?: {
    stakeholders?: string[];
    crossFunctionalTeam?: string[];
    executiveSponsor?: string;
    steeringCommittee?: string[];
    meetingCadence?: string;
    communicationChannels?: string[];
    sharedResources?: string[];
  };

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @IsOptional()
  @IsObject()
  customFields?: Record<string, any>;
}

export class UpdateCategoryDto {
  @IsOptional()
  @IsString()
  @Length(1, 200)
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(CategoryType)
  type?: CategoryType;

  @IsOptional()
  @IsEnum(CategoryStatus)
  status?: CategoryStatus;

  @IsOptional()
  @IsEnum(CategoryCriticality)
  criticality?: CategoryCriticality;

  @IsOptional()
  @IsEnum(SpendVisibility)
  spendVisibility?: SpendVisibility;

  @IsOptional()
  @IsUUID()
  parentId?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  annualSpend?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  forecastedSpend?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  savingsTargetPercentage?: number;

  @IsOptional()
  @IsUUID()
  categoryManagerId?: string;

  @IsOptional()
  @IsUUID()
  categoryLeadId?: string;

  @IsOptional()
  @IsObject()
  strategy?: any;

  @IsOptional()
  @IsObject()
  marketAnalysis?: any;

  @IsOptional()
  @IsObject()
  supplierLandscape?: any;

  @IsOptional()
  @IsObject()
  categoryTree?: any;

  @IsOptional()
  @IsObject()
  governance?: any;

  @IsOptional()
  @IsObject()
  kpis?: any;

  @IsOptional()
  @IsObject()
  budget?: any;

  @IsOptional()
  @IsObject()
  classification?: any;

  @IsOptional()
  @IsObject()
  collaboration?: any;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @IsOptional()
  @IsObject()
  customFields?: Record<string, any>;
}

export class CategoryQueryDto {
  @IsOptional()
  @IsUUID()
  organizationId?: string;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsEnum(CategoryType)
  type?: CategoryType;

  @IsOptional()
  @IsEnum(CategoryStatus)
  status?: CategoryStatus;

  @IsOptional()
  @IsEnum(CategoryCriticality)
  criticality?: CategoryCriticality;

  @IsOptional()
  @IsUUID()
  parentId?: string;

  @IsOptional()
  @IsUUID()
  categoryManagerId?: string;

  @IsOptional()
  @IsBoolean()
  includeChildren?: boolean;

  @IsOptional()
  @IsBoolean()
  includeTree?: boolean;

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
  sortBy?: string = 'name';

  @IsOptional()
  @IsString()
  sortOrder?: 'ASC' | 'DESC' = 'ASC';
}

export class CategoryTreeDto {
  @IsOptional()
  @IsUUID()
  organizationId?: string;

  @IsOptional()
  @IsUUID()
  rootId?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(10)
  maxDepth?: number = 5;

  @IsOptional()
  @IsBoolean()
  includeSpend?: boolean = true;

  @IsOptional()
  @IsBoolean()
  includeMetrics?: boolean = true;
}

export class BulkCategoryOperationDto {
  @IsArray()
  @IsUUID('4', { each: true })
  categoryIds: string[];

  @IsEnum(CategoryStatus)
  status: CategoryStatus;

  @IsOptional()
  @IsString()
  reason?: string;
}

export class CategoryImportDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateCategoryDto)
  categories: CreateCategoryDto[];

  @IsOptional()
  @IsBoolean()
  updateExisting?: boolean = false;

  @IsOptional()
  @IsString()
  matchField?: 'code' | 'name' = 'code';
}
