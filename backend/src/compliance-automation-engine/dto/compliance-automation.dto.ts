import { IsString, IsOptional, IsEnum, IsUUID, IsObject, ValidateNested, IsArray, IsNumber, Min, Max, IsBoolean, IsDate, IsInt } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ComplianceFramework,
  ComplianceStatus,
  ControlStatus,
  EvidenceType,
  AssessmentType,
} from '../entities/compliance-automation.entity';

export class ComplianceScopeDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  entities?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  locations?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  dataTypes?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  exclusions?: string[];
}

export class ComplianceConfigurationDto {
  @ApiProperty()
  @IsString()
  assessmentFrequency: string;

  @ApiProperty()
  @IsInt()
  @Min(1)
  evidenceRetentionDays: number;

  @ApiProperty()
  @IsBoolean()
  autoEvidenceCollection: boolean;

  @ApiProperty()
  @IsBoolean()
  continuousMonitoring: boolean;

  @ApiProperty()
  @IsEnum(['low', 'medium', 'high', 'critical'])
  riskThreshold: 'low' | 'medium' | 'high' | 'critical';

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  notificationChannels?: string[];
}

export class ComplianceMetadataDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  owner?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  team?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  businessContext?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  certificationBody?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  certificationExpiry?: Date;
}

export class CreateComplianceProgramDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: ComplianceFramework })
  @IsEnum(ComplianceFramework)
  framework: ComplianceFramework;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  version?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ComplianceScopeDto)
  scope?: ComplianceScopeDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ComplianceConfigurationDto)
  configuration?: ComplianceConfigurationDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ComplianceMetadataDto)
  metadata?: ComplianceMetadataDto;
}

export class UpdateComplianceProgramDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: ComplianceFramework })
  @IsOptional()
  @IsEnum(ComplianceFramework)
  framework?: ComplianceFramework;

  @ApiPropertyOptional({ enum: ComplianceStatus })
  @IsOptional()
  @IsEnum(ComplianceStatus)
  status?: ComplianceStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ComplianceScopeDto)
  scope?: ComplianceScopeDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ComplianceConfigurationDto)
  configuration?: ComplianceConfigurationDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ComplianceMetadataDto)
  metadata?: ComplianceMetadataDto;
}

export class ControlImplementationDto {
  @ApiProperty()
  @IsString()
  description: string;

  @ApiProperty()
  @IsString()
  responsibleParty: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  implementationDate?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  reviewDate?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  evidenceReferences?: string[];

  @ApiProperty()
  @IsEnum(['manual', 'semi_automated', 'fully_automated'])
  automationStatus: 'manual' | 'semi_automated' | 'fully_automated';

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  automationDetails?: Record<string, any>;
}

export class ControlTestingDto {
  @ApiProperty()
  @IsEnum(['continuous', 'daily', 'weekly', 'monthly', 'quarterly', 'annually', 'ad_hoc'])
  frequency: 'continuous' | 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'annually' | 'ad_hoc';

  @ApiProperty()
  @IsString()
  testProcedure: string;

  @ApiProperty()
  @IsString()
  expectedResult: string;
}

export class ControlRiskDto {
  @ApiProperty()
  @IsEnum(['very_low', 'low', 'medium', 'high', 'very_high'])
  likelihood: 'very_low' | 'low' | 'medium' | 'high' | 'very_high';

  @ApiProperty()
  @IsEnum(['negligible', 'minor', 'moderate', 'major', 'severe'])
  impact: 'negligible' | 'minor' | 'moderate' | 'major' | 'severe';

  @ApiProperty()
  @IsNumber()
  @Min(1)
  @Max(25)
  riskScore: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  mitigation?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(25)
  residualRisk?: number;
}

export class ControlMetadataDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(['low', 'medium', 'high', 'critical'])
  priority?: 'low' | 'medium' | 'high' | 'critical';

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  regulatoryReferences?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  relatedControls?: string[];
}

export class CreateControlDto {
  @ApiProperty()
  @IsUUID()
  programId: string;

  @ApiProperty()
  @IsString()
  controlId: string;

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
  category?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  subCategory?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ControlImplementationDto)
  implementation?: ControlImplementationDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ControlTestingDto)
  testing?: ControlTestingDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ControlRiskDto)
  risk?: ControlRiskDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ControlMetadataDto)
  metadata?: ControlMetadataDto;
}

export class UpdateControlDto {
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
  category?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  subCategory?: string;

  @ApiPropertyOptional({ enum: ControlStatus })
  @IsOptional()
  @IsEnum(ControlStatus)
  status?: ControlStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ControlImplementationDto)
  implementation?: ControlImplementationDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ControlTestingDto)
  testing?: ControlTestingDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ControlRiskDto)
  risk?: ControlRiskDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ControlMetadataDto)
  metadata?: ControlMetadataDto;
}

export class AssessmentScopeDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  controlIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  entities?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  samplingMethod?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  sampleSize?: number;
}

export class AssessmentTeamDto {
  @ApiProperty()
  @IsString()
  leadAssessor: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  assessors?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  reviewers?: string[];
}

export class AssessmentScheduleDto {
  @ApiProperty()
  @IsDate()
  @Type(() => Date)
  plannedStart: Date;

  @ApiProperty()
  @IsDate()
  @Type(() => Date)
  plannedEnd: Date;
}

export class CreateAssessmentDto {
  @ApiProperty()
  @IsUUID()
  programId: string;

  @ApiProperty({ enum: AssessmentType })
  @IsEnum(AssessmentType)
  type: AssessmentType;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => AssessmentScopeDto)
  scope?: AssessmentScopeDto;

  @ApiProperty()
  @ValidateNested()
  @Type(() => AssessmentTeamDto)
  team: AssessmentTeamDto;

  @ApiProperty()
  @ValidateNested()
  @Type(() => AssessmentScheduleDto)
  schedule: AssessmentScheduleDto;
}

export class CreateEvidenceDto {
  @ApiProperty()
  @IsUUID()
  programId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  controlId?: string;

  @ApiProperty()
  @IsString()
  title: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: EvidenceType })
  @IsEnum(EvidenceType)
  type: EvidenceType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  content?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  collection?: {
    method: 'manual' | 'automated' | 'scheduled' | 'api' | 'integration';
    source: string;
    collectorId: string;
    collectorName: string;
    collectedAt: Date;
    validationStatus?: 'pending' | 'validated' | 'rejected';
    validatedBy?: string;
    validatedAt?: Date;
  };

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: {
    tags?: string[];
    confidentialityLevel?: 'public' | 'internal' | 'confidential' | 'restricted';
  };
}

export class EvidenceCollectionDto {
  @ApiProperty()
  @IsUUID()
  programId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  controlId?: string;

  @ApiProperty()
  @IsString()
  title: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: EvidenceType })
  @IsEnum(EvidenceType)
  type: EvidenceType;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  content?: Record<string, any>;

  @ApiProperty()
  @ValidateNested()
  @Type(() => Object)
  collection: {
    method: 'manual' | 'automated' | 'scheduled' | 'api' | 'integration';
    source: string;
    collectorId: string;
    collectorName: string;
    collectedAt: Date;
  };
}

export class FindingRemediationDto {
  @ApiProperty()
  @IsString()
  plan: string;

  @ApiProperty()
  @IsString()
  responsibleParty: string;

  @ApiProperty()
  @IsDate()
  @Type(() => Date)
  targetDate: Date;

  @ApiProperty()
  @IsString()
  verificationMethod: string;
}

export class FindingRiskAcceptanceDto {
  @ApiProperty()
  @IsBoolean()
  accepted: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  acceptedBy?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  justification?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  expiryDate?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  compensatingControls?: string[];
}

export class CreateFindingDto {
  @ApiProperty()
  @IsUUID()
  programId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  assessmentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  controlId?: string;

  @ApiProperty()
  @IsString()
  title: string;

  @ApiProperty()
  @IsString()
  description: string;

  @ApiProperty()
  @IsEnum(['critical', 'high', 'medium', 'low', 'informational'])
  severity: 'critical' | 'high' | 'medium' | 'low' | 'informational';

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => FindingRemediationDto)
  remediation?: FindingRemediationDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => FindingRiskAcceptanceDto)
  riskAcceptance?: FindingRiskAcceptanceDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: {
    tags?: string[];
    cweIds?: string[];
    cvssScore?: number;
    affectedSystems?: string[];
  };
}

export class AutomatedCheckDefinitionDto {
  @ApiProperty()
  @IsEnum(['query', 'api', 'script', 'configuration', 'log_analysis'])
  type: 'query' | 'api' | 'script' | 'configuration' | 'log_analysis';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  query?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  apiEndpoint?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  apiMethod?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  script?: string;

  @ApiProperty()
  @IsObject()
  expectedResult: any;

  @ApiProperty()
  @IsEnum(['equals', 'not_equals', 'contains', 'not_contains', 'greater_than', 'less_than', 'regex_match'])
  comparisonOperator: 'equals' | 'not_equals' | 'contains' | 'not_contains' | 'greater_than' | 'less_than' | 'regex_match';

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  parameters?: Record<string, any>;
}

export class AutomatedCheckScheduleDto {
  @ApiProperty()
  @IsString()
  frequency: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  timezone?: string;

  @ApiProperty()
  @IsBoolean()
  enabled: boolean;
}

export class CreateAutomatedCheckDto {
  @ApiProperty()
  @IsUUID()
  programId: string;

  @ApiProperty()
  @IsUUID()
  controlId: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @ValidateNested()
  @Type(() => AutomatedCheckDefinitionDto)
  checkDefinition: AutomatedCheckDefinitionDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => AutomatedCheckScheduleDto)
  schedule?: AutomatedCheckScheduleDto;
}