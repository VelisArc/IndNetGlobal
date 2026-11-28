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
  Min,
  Max,
  IsDate,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  RiskCategory,
  RiskStatus,
  RiskProbability,
  RiskImpact,
  RiskResponseStrategy,
} from '../entities/project-risk.entity';

export class RiskActionDto {
  @ApiProperty()
  @IsString()
  id: string;

  @ApiProperty()
  @IsString()
  description: string;

  @ApiProperty()
  @IsUUID()
  ownerId: string;

  @ApiProperty()
  @IsDate()
  @Type(() => Date)
  dueDate: Date;

  @ApiProperty({ enum: ['pending', 'in_progress', 'completed', 'cancelled'] })
  @IsString()
  status: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  cost?: number;

  @ApiPropertyOptional({ enum: ['low', 'medium', 'high'] })
  @IsOptional()
  @IsString()
  effectiveness?: string;
}

export class RiskMonitoringIndicatorDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  threshold: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  currentValue?: string;

  @ApiProperty({ enum: ['green', 'yellow', 'red'] })
  @IsString()
  status: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  lastCheckedAt?: Date;
}

export class RiskMitigationPlanDto {
  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RiskActionDto)
  actions: RiskActionDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  contingencyPlan?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  fallbackPlan?: string;

  @ApiPropertyOptional({ enum: RiskProbability })
  @IsOptional()
  @IsString()
  residualProbability?: string;

  @ApiPropertyOptional({ enum: RiskImpact })
  @IsOptional()
  @IsString()
  residualImpact?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  residualScore?: number;
}

export class RiskMonitoringDto {
  @ApiProperty({ enum: ['daily', 'weekly', 'biweekly', 'monthly', 'quarterly'] })
  @IsString()
  frequency: string;

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RiskMonitoringIndicatorDto)
  indicators: RiskMonitoringIndicatorDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  lastReviewedAt?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  nextReviewAt?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  reviewedById?: string;
}

export class QuantitativeAnalysisDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  expectedMonetaryValue?: number;

  @ApiPropertyOptional({ enum: ['uniform', 'normal', 'triangular', 'pert', 'beta'] })
  @IsOptional()
  @IsString()
  probabilityDistribution?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  minImpact?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  mostLikelyImpact?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  maxImpact?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  confidenceLevel?: number;
}

export class CreateProjectRiskDto {
  @ApiProperty({ enum: RiskCategory })
  @IsEnum(RiskCategory)
  category: RiskCategory;

  @ApiPropertyOptional({ enum: RiskStatus })
  @IsOptional()
  @IsEnum(RiskStatus)
  status?: RiskStatus;

  @ApiProperty({ enum: RiskProbability })
  @IsEnum(RiskProbability)
  probability: RiskProbability;

  @ApiProperty({ enum: RiskImpact })
  @IsEnum(RiskImpact)
  impact: RiskImpact;

  @ApiPropertyOptional({ enum: RiskResponseStrategy })
  @IsOptional()
  @IsEnum(RiskResponseStrategy)
  responseStrategy?: RiskResponseStrategy;

  @ApiProperty()
  @IsString()
  title: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  cause?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  consequence?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  triggers?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => RiskMitigationPlanDto)
  mitigationPlan?: RiskMitigationPlanDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => RiskMonitoringDto)
  monitoring?: RiskMonitoringDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => QuantitativeAnalysisDto)
  quantitativeAnalysis?: QuantitativeAnalysisDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: {
    tags?: string[];
    source?: string;
    identifiedById?: string;
    identifiedAt?: Date;
    escalationLevel?: number;
    escalatedToId?: string;
    escalatedAt?: Date;
    relatedRisks?: string[];
    customFields?: Record<string, any>;
  };

  @ApiProperty()
  @IsUUID()
  ownerId: string;
}

export class UpdateProjectRiskDto {
  @ApiPropertyOptional({ enum: RiskCategory })
  @IsOptional()
  @IsEnum(RiskCategory)
  category?: RiskCategory;

  @ApiPropertyOptional({ enum: RiskStatus })
  @IsOptional()
  @IsEnum(RiskStatus)
  status?: RiskStatus;

  @ApiPropertyOptional({ enum: RiskProbability })
  @IsOptional()
  @IsEnum(RiskProbability)
  probability?: RiskProbability;

  @ApiPropertyOptional({ enum: RiskImpact })
  @IsOptional()
  @IsEnum(RiskImpact)
  impact?: RiskImpact;

  @ApiPropertyOptional({ enum: RiskResponseStrategy })
  @IsOptional()
  @IsEnum(RiskResponseStrategy)
  responseStrategy?: RiskResponseStrategy;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  cause?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  consequence?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  triggers?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => RiskMitigationPlanDto)
  mitigationPlan?: RiskMitigationPlanDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => RiskMonitoringDto)
  monitoring?: RiskMonitoringDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => QuantitativeAnalysisDto)
  quantitativeAnalysis?: QuantitativeAnalysisDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: {
    tags?: string[];
    source?: string;
    identifiedById?: string;
    identifiedAt?: Date;
    escalationLevel?: number;
    escalatedToId?: string;
    escalatedAt?: Date;
    relatedRisks?: string[];
    customFields?: Record<string, any>;
  };

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  ownerId?: string;
}

export class AssessRiskDto {
  @ApiProperty({ enum: RiskProbability })
  @IsEnum(RiskProbability)
  probability: RiskProbability;

  @ApiProperty({ enum: RiskImpact })
  @IsEnum(RiskImpact)
  impact: RiskImpact;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  assessmentNotes?: string;
}

export class UpdateRiskStatusDto {
  @ApiProperty({ enum: RiskStatus })
  @IsEnum(RiskStatus)
  status: RiskStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;
}

export class ProjectRiskQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: RiskCategory })
  @IsOptional()
  @IsEnum(RiskCategory)
  category?: RiskCategory;

  @ApiPropertyOptional({ enum: RiskStatus })
  @IsOptional()
  @IsEnum(RiskStatus)
  status?: RiskStatus;

  @ApiPropertyOptional({ enum: RiskProbability })
  @IsOptional()
  @IsEnum(RiskProbability)
  probability?: RiskProbability;

  @ApiPropertyOptional({ enum: RiskImpact })
  @IsOptional()
  @IsEnum(RiskImpact)
  impact?: RiskImpact;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  projectId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  ownerId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  createdAtFrom?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  createdAtTo?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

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