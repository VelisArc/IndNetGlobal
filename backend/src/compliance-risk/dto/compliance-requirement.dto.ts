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
  IsIn,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  RequirementType,
  RequirementCategory,
  RequirementPriority,
} from '../entities/compliance-requirement.entity';

export class EvidenceRequirementDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  description: string;

  @ApiProperty({ enum: ['document', 'certificate', 'report', 'log', 'screenshot', 'attestation', 'third_party'] })
  @IsIn(['document', 'certificate', 'report', 'log', 'screenshot', 'attestation', 'third_party'])
  type: 'document' | 'certificate' | 'report' | 'log' | 'screenshot' | 'attestation' | 'third_party';

  @ApiProperty({ enum: ['one_time', 'annual', 'semi_annual', 'quarterly', 'monthly', 'continuous'] })
  @IsIn(['one_time', 'annual', 'semi_annual', 'quarterly', 'monthly', 'continuous'])
  frequency: 'one_time' | 'annual' | 'semi_annual' | 'quarterly' | 'monthly' | 'continuous';

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  retentionPeriodYears?: number;
}

export class ImplementationStepDto {
  @ApiProperty()
  @IsNumber()
  @Min(1)
  order: number;

  @ApiProperty()
  @IsString()
  description: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  responsibleRole?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  estimatedEffortDays?: number;
}

export class ImplementationGuidanceDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ImplementationStepDto)
  steps?: ImplementationStepDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  bestPractices?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  commonPitfalls?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  relatedRequirements?: string[];
}

export class RiskImpactDto {
  @ApiProperty({ enum: ['rare', 'unlikely', 'possible', 'likely', 'almost_certain'] })
  @IsIn(['rare', 'unlikely', 'possible', 'likely', 'almost_certain'])
  likelihood: 'rare' | 'unlikely' | 'possible' | 'likely' | 'almost_certain';

  @ApiProperty({ enum: ['insignificant', 'minor', 'moderate', 'major', 'catastrophic'] })
  @IsIn(['insignificant', 'minor', 'moderate', 'major', 'catastrophic'])
  impact: 'insignificant' | 'minor' | 'moderate' | 'major' | 'catastrophic';

  @ApiProperty()
  @IsNumber()
  @Min(1)
  @Max(25)
  riskScore: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  consequences?: string[];
}

export class CreateRequirementDto {
  @ApiProperty()
  @IsString()
  requirementId: string;

  @ApiProperty()
  @IsString()
  title: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: RequirementType })
  @IsOptional()
  @IsEnum(RequirementType)
  type?: RequirementType;

  @ApiProperty({ enum: RequirementCategory })
  @IsEnum(RequirementCategory)
  category: RequirementCategory;

  @ApiPropertyOptional({ enum: RequirementPriority })
  @IsOptional()
  @IsEnum(RequirementPriority)
  priority?: RequirementPriority;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  legalReference?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  applicability?: {
    jurisdictions?: string[];
    industries?: string[];
    entitySizes?: string[];
    dataTypes?: string[];
    businessActivities?: string[];
    conditions?: Record<string, any>;
  };

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => EvidenceRequirementDto)
  evidenceRequirements?: EvidenceRequirementDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ImplementationGuidanceDto)
  implementationGuidance?: ImplementationGuidanceDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => RiskImpactDto)
  riskImpact?: RiskImpactDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  metadata?: {
    tags?: string[];
    version?: string;
    lastReviewedAt?: Date;
    nextReviewDate?: Date;
    customFields?: Record<string, any>;
  };

  @ApiProperty()
  @IsUUID()
  frameworkId: string;
}

export class UpdateRequirementDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: RequirementType })
  @IsOptional()
  @IsEnum(RequirementType)
  type?: RequirementType;

  @ApiPropertyOptional({ enum: RequirementCategory })
  @IsOptional()
  @IsEnum(RequirementCategory)
  category?: RequirementCategory;

  @ApiPropertyOptional({ enum: RequirementPriority })
  @IsOptional()
  @IsEnum(RequirementPriority)
  priority?: RequirementPriority;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  legalReference?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  applicability?: {
    jurisdictions?: string[];
    industries?: string[];
    entitySizes?: string[];
    dataTypes?: string[];
    businessActivities?: string[];
    conditions?: Record<string, any>;
  };

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => EvidenceRequirementDto)
  evidenceRequirements?: EvidenceRequirementDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ImplementationGuidanceDto)
  implementationGuidance?: ImplementationGuidanceDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => RiskImpactDto)
  riskImpact?: RiskImpactDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  metadata?: {
    tags?: string[];
    version?: string;
    lastReviewedAt?: Date;
    nextReviewDate?: Date;
    customFields?: Record<string, any>;
  };
}

export class RequirementQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: RequirementType })
  @IsOptional()
  @IsEnum(RequirementType)
  type?: RequirementType;

  @ApiPropertyOptional({ enum: RequirementCategory })
  @IsOptional()
  @IsEnum(RequirementCategory)
  category?: RequirementCategory;

  @ApiPropertyOptional({ enum: RequirementPriority })
  @IsOptional()
  @IsEnum(RequirementPriority)
  priority?: RequirementPriority;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  frameworkId?: string;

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
