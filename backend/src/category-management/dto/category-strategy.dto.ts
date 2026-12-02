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
  StrategyStatus,
  StrategyApproach,
  SourcingStrategy,
} from '../entities/category-strategy.entity';

export class CreateCategoryStrategyDto {
  // Organization scope is set from the authenticated user by the controller.
  @IsOptional()
  @IsUUID()
  organizationId?: string;

  @IsUUID()
  categoryId: string;

  @IsString()
  @Length(1, 200)
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(StrategyStatus)
  status?: StrategyStatus;

  @IsOptional()
  @IsEnum(StrategyApproach)
  approach?: StrategyApproach;

  @IsOptional()
  @IsEnum(SourcingStrategy)
  sourcingStrategy?: SourcingStrategy;

  @IsOptional()
  @IsString()
  fiscalYear?: string;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  effectiveDate?: Date;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  expiryDate?: Date;

  @IsOptional()
  @IsNumber()
  @Min(0)
  annualSpend?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  savingsTarget?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  costAvoidanceTarget?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  budgetAllocated?: number;

  @IsOptional()
  @IsObject()
  objectives?: {
    primary?: string[];
    secondary?: string[];
    kpis?: Array<{ name: string; target: number; current: number; unit: string }>;
    successCriteria?: string[];
  };

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateInitiativeDto)
  keyInitiatives?: CreateInitiativeDto[];

  @IsOptional()
  @IsObject()
  supplierStrategy?: any;

  @IsOptional()
  @IsObject()
  marketStrategy?: any;

  @IsOptional()
  @IsObject()
  negotiationStrategy?: any;

  @IsOptional()
  @IsObject()
  riskManagement?: any;

  @IsOptional()
  @IsObject()
  changeManagement?: any;

  @IsOptional()
  @IsObject()
  sustainability?: any;

  @IsOptional()
  @IsObject()
  digitalTransformation?: any;

  @IsOptional()
  @IsUUID()
  ownerId?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => StakeholderDto)
  stakeholders?: StakeholderDto[];

  @IsOptional()
  @IsObject()
  executiveSponsor?: {
    userId: string;
    name: string;
    title: string;
    commitmentLevel: string;
  };

  @IsOptional()
  @IsObject()
  approvalWorkflow?: any;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @IsOptional()
  @IsObject()
  customFields?: Record<string, any>;
}

export class CreateInitiativeDto {
  @IsString()
  @Length(1, 200)
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(StrategyApproach)
  type: StrategyApproach;

  @IsOptional()
  @IsString()
  priority?: string;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  startDate?: Date;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  endDate?: Date;

  @IsOptional()
  @IsNumber()
  @Min(0)
  budget?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  expectedSavings?: number;

  @IsOptional()
  @IsObject()
  scope?: any;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DeliverableDto)
  deliverables?: DeliverableDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => KPIDto)
  kpis?: KPIDto[];

  @IsOptional()
  @IsObject()
  resources?: any;

  @IsOptional()
  @IsObject()
  dependencies?: any;

  @IsOptional()
  @IsObject()
  assumptions?: any;

  @IsOptional()
  @IsObject()
  constraints?: any;

  @IsOptional()
  @IsObject()
  executionPlan?: any;
}

export class DeliverableDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsString()
  type: string;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  dueDate?: Date;

  @IsOptional()
  @IsUUID()
  ownerId?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  acceptanceCriteria?: string[];
}

export class KPIDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsNumber()
  @Min(0)
  target: number;

  @IsOptional()
  @IsNumber()
  current?: number = 0;

  @IsString()
  unit: string;

  @IsString()
  frequency: string;

  @IsString()
  dataSource: string;

  @IsOptional()
  @IsString()
  formula?: string;

  @IsOptional()
  @IsNumber()
  baseline?: number;
}

export class StakeholderDto {
  @IsUUID()
  userId: string;

  @IsString()
  role: string;

  @IsString()
  influence: string;

  @IsString()
  interest: string;

  @IsOptional()
  @IsString()
  engagementLevel?: string;
}

export class UpdateCategoryStrategyDto {
  @IsOptional()
  @IsString()
  @Length(1, 200)
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(StrategyStatus)
  status?: StrategyStatus;

  @IsOptional()
  @IsEnum(StrategyApproach)
  approach?: StrategyApproach;

  @IsOptional()
  @IsEnum(SourcingStrategy)
  sourcingStrategy?: SourcingStrategy;

  @IsOptional()
  @IsNumber()
  @Min(0)
  annualSpend?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  savingsTarget?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  savingsAchieved?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  progressPercentage?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  costAvoidanceTarget?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  costAvoidanceAchieved?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  budgetAllocated?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  budgetConsumed?: number;

  @IsOptional()
  @IsObject()
  objectives?: any;

  @IsOptional()
  @IsObject()
  keyInitiatives?: any;

  @IsOptional()
  @IsObject()
  supplierStrategy?: any;

  @IsOptional()
  @IsObject()
  marketStrategy?: any;

  @IsOptional()
  @IsObject()
  negotiationStrategy?: any;

  @IsOptional()
  @IsObject()
  riskManagement?: any;

  @IsOptional()
  @IsObject()
  changeManagement?: any;

  @IsOptional()
  @IsObject()
  sustainability?: any;

  @IsOptional()
  @IsObject()
  digitalTransformation?: any;

  @IsOptional()
  @IsObject()
  performance?: any;

  @IsOptional()
  @IsObject()
  benchmarks?: any;

  @IsOptional()
  @IsObject()
  versioning?: {
    action: 'create_version' | 'rollback' | 'activate';
    version?: string;
    changelog?: string;
  };

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => StakeholderDto)
  stakeholders?: StakeholderDto[];

  @IsOptional()
  @IsObject()
  executiveSponsor?: any;

  @IsOptional()
  @IsObject()
  approvalWorkflow?: any;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @IsOptional()
  @IsObject()
  customFields?: Record<string, any>;
}

export class CategoryStrategyQueryDto {
  @IsOptional()
  @IsUUID()
  organizationId?: string;

  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsEnum(StrategyStatus)
  status?: StrategyStatus;

  @IsOptional()
  @IsEnum(StrategyApproach)
  approach?: StrategyApproach;

  @IsOptional()
  @IsString()
  fiscalYear?: string;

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
  pageSize?: number = 20;

  @IsOptional()
  @IsString()
  sortBy?: string = 'createdAt';

  @IsOptional()
  @IsString()
  sortOrder?: 'ASC' | 'DESC' = 'DESC';
}
