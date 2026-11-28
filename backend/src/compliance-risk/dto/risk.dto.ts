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
  Min,
  Max,
  IsDecimal,
  IsIn,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  RiskCategory,
  RiskStatus,
  RiskAppetite,
  Likelihood,
  Impact,
} from '../entities/risk.entity';

export class InherentRiskDto {
  @ApiProperty({ enum: Likelihood })
  @IsEnum(Likelihood)
  likelihood: Likelihood;

  @ApiProperty({ enum: Impact })
  @IsEnum(Impact)
  impact: Impact;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  @Max(25)
  riskScore: number;

  @ApiProperty()
  @IsString()
  rationale: string;
}

export class CurrentControlDto {
  @ApiProperty()
  @IsUUID()
  controlId: string;

  @ApiProperty()
  @IsString()
  controlName: string;

  @ApiProperty({ enum: ['ineffective', 'partially_effective', 'effective', 'highly_effective'] })
  @IsIn(['ineffective', 'partially_effective', 'effective', 'highly_effective'])
  effectiveness: 'ineffective' | 'partially_effective' | 'effective' | 'highly_effective';

  @ApiProperty()
  @IsString()
  testingFrequency: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  lastTestedAt?: Date;
}

export class ResidualRiskDto {
  @ApiProperty({ enum: Likelihood })
  @IsEnum(Likelihood)
  likelihood: Likelihood;

  @ApiProperty({ enum: Impact })
  @IsEnum(Impact)
  impact: Impact;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  @Max(25)
  riskScore: number;

  @ApiProperty()
  @IsString()
  rationale: string;
}

export class TargetRiskDto {
  @ApiProperty({ enum: Likelihood })
  @IsEnum(Likelihood)
  likelihood: Likelihood;

  @ApiProperty({ enum: Impact })
  @IsEnum(Impact)
  impact: Impact;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  @Max(25)
  riskScore: number;

  @ApiProperty()
  @IsDate()
  @Type(() => Date)
  targetDate: Date;
}

export class RiskSourceDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  internal?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  external?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  emerging?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  relatedRisks?: string[];
}

export class FinancialImpactDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @IsDecimal()
  estimatedMin?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @IsDecimal()
  estimatedMax?: number;

  @ApiProperty()
  @IsString()
  currency: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  confidenceLevel?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  calculationMethod?: string;
}

export class KriDto {
  @ApiProperty()
  @IsString()
  indicatorId: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsNumber()
  currentValue: number;

  @ApiProperty()
  @IsNumber()
  threshold: number;

  @ApiProperty({ enum: ['improving', 'stable', 'deteriorating'] })
  @IsIn(['improving', 'stable', 'deteriorating'])
  trend: 'improving' | 'stable' | 'deteriorating';

  @ApiProperty()
  @IsDate()
  @Type(() => Date)
  lastUpdatedAt: Date;
}

export class CreateRiskDto {
  @ApiProperty()
  @IsString()
  title: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: RiskCategory })
  @IsEnum(RiskCategory)
  category: RiskCategory;

  @ApiPropertyOptional({ enum: RiskStatus })
  @IsOptional()
  @IsEnum(RiskStatus)
  status?: RiskStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => RiskSourceDto)
  riskSource?: RiskSourceDto;

  @ApiProperty()
  @ValidateNested()
  @Type(() => InherentRiskDto)
  inherentRisk: InherentRiskDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CurrentControlDto)
  currentControls?: CurrentControlDto[];

  @ApiProperty()
  @ValidateNested()
  @Type(() => ResidualRiskDto)
  residualRisk: ResidualRiskDto;

  @ApiProperty()
  @ValidateNested()
  @Type(() => TargetRiskDto)
  targetRisk: TargetRiskDto;

  @ApiPropertyOptional({ enum: RiskAppetite })
  @IsOptional()
  @IsEnum(RiskAppetite)
  riskAppetite?: RiskAppetite;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  riskAppetiteJustification?: {
    withinAppetite: boolean;
    rationale: string;
    approvedById?: string;
    approvedAt?: Date;
  };

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => FinancialImpactDto)
  financialImpact?: FinancialImpactDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => KriDto)
  keyRiskIndicators?: KriDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  identifiedAt?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  nextReviewDate?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  metadata?: {
    tags?: string[];
    subCategory?: string;
    businessUnit?: string;
    process?: string;
    system?: string;
    projectId?: string;
    customFields?: Record<string, any>;
  };

  @ApiProperty()
  @IsUUID()
  ownerId: string;
}

export class UpdateRiskDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: RiskCategory })
  @IsOptional()
  @IsEnum(RiskCategory)
  category?: RiskCategory;

  @ApiPropertyOptional({ enum: RiskStatus })
  @IsOptional()
  @IsEnum(RiskStatus)
  status?: RiskStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => RiskSourceDto)
  riskSource?: RiskSourceDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => InherentRiskDto)
  inherentRisk?: InherentRiskDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CurrentControlDto)
  currentControls?: CurrentControlDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ResidualRiskDto)
  residualRisk?: ResidualRiskDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => TargetRiskDto)
  targetRisk?: TargetRiskDto;

  @ApiPropertyOptional({ enum: RiskAppetite })
  @IsOptional()
  @IsEnum(RiskAppetite)
  riskAppetite?: RiskAppetite;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  riskAppetiteJustification?: {
    withinAppetite: boolean;
    rationale: string;
    approvedById?: string;
    approvedAt?: Date;
  };

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => FinancialImpactDto)
  financialImpact?: FinancialImpactDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => KriDto)
  keyRiskIndicators?: KriDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  nextReviewDate?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  metadata?: {
    tags?: string[];
    subCategory?: string;
    businessUnit?: string;
    process?: string;
    system?: string;
    projectId?: string;
    customFields?: Record<string, any>;
  };

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  ownerId?: string;
}

export class RiskQueryDto {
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

  @ApiPropertyOptional({ enum: RiskAppetite })
  @IsOptional()
  @IsEnum(RiskAppetite)
  riskAppetite?: RiskAppetite;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  ownerId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  nextReviewDateFrom?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  nextReviewDateTo?: Date;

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
