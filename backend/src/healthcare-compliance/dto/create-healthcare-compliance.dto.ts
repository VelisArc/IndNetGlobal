import { IsString, IsOptional, IsEnum, IsObject, IsUUID, IsInt, Min, Max, IsArray, IsDate, IsNumber, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { HealthcareRegulation, ComplianceStatus, RiskLevel, DataClassification } from '../entities/healthcare-compliance.entity';

export class CreateComplianceProgramDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsArray()
  @IsEnum(HealthcareRegulation, { each: true })
  regulations: HealthcareRegulation[];

  @IsOptional()
  @IsObject()
  scope?: Record<string, any>;

  @IsOptional()
  @IsObject()
  organizationalContext?: Record<string, any>;

  @IsOptional()
  @Type(() => Date)
  assessmentDate?: Date;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class CreateControlDto {
  @IsString()
  controlId: string;

  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(HealthcareRegulation)
  regulation: HealthcareRegulation;

  @IsOptional()
  @IsString()
  regulationSection?: string;

  @IsOptional()
  @IsEnum(ComplianceStatus)
  status?: ComplianceStatus;

  @IsOptional()
  @IsEnum(RiskLevel)
  riskLevel?: RiskLevel;

  @IsOptional()
  @IsObject()
  implementationGuidance?: Record<string, any>;

  @IsOptional()
  @IsObject()
  testingProcedure?: Record<string, any>;

  @IsOptional()
  @IsObject()
  evidenceRequirements?: Record<string, any>;

  @IsOptional()
  @IsObject()
  automatedChecks?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  responsibleParties?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class CreateEvidenceDto {
  @IsString()
  title: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(['document', 'screenshot', 'log', 'configuration', 'test_result', 'policy', 'procedure', 'training_record', 'audit_report', 'other'])
  evidenceType: string;

  @IsOptional()
  @IsString()
  filePath?: string;

  @IsOptional()
  @IsString()
  externalUrl?: string;

  @IsOptional()
  @Type(() => Date)
  expiresAt?: Date;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class CreateRiskAssessmentDto {
  @IsString()
  title: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(RiskLevel)
  riskLevel: RiskLevel;

  @IsOptional()
  @IsObject()
  asset?: Record<string, any>;

  @IsOptional()
  @IsObject()
  threat?: Record<string, any>;

  @IsOptional()
  @IsObject()
  vulnerability?: Record<string, any>;

  @IsOptional()
  @IsObject()
  existingControls?: Record<string, any>;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  likelihood?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  impact?: number;

  @IsOptional()
  @IsObject()
  treatmentPlan?: Record<string, any>;

  @IsOptional()
  @IsUUID()
  ownerId?: string;

  @IsOptional()
  @Type(() => Date)
  reviewDate?: Date;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class CreateIncidentDto {
  @IsEnum(['privacy_breach', 'security_incident', 'data_loss', 'unauthorized_access', 'system_failure', 'compliance_violation', 'other'])
  incidentType: string;

  @IsOptional()
  @IsEnum(['critical', 'high', 'medium', 'low'])
  severity?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  affectedSystems?: string[];

  @IsOptional()
  @IsObject()
  affectedData?: Record<string, any>;

  @IsOptional()
  @IsInt()
  @Min(0)
  affectedIndividuals?: number;

  @IsOptional()
  @Type(() => Date)
  detectedAt?: Date;

  @IsOptional()
  @IsUUID()
  assignedToId?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class CreateDataInventoryDto {
  @IsString()
  dataElementName: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(DataClassification)
  dataClassification: DataClassification;

  @IsString()
  systemName: string;

  @IsOptional()
  @IsString()
  systemDescription?: string;

  @IsOptional()
  @IsObject()
  dataFlow?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  storageLocations?: string[];

  @IsOptional()
  @IsObject()
  accessControls?: Record<string, any>;

  @IsOptional()
  @IsObject()
  encryptionStatus?: Record<string, any>;

  @IsOptional()
  @IsObject()
  retentionPeriod?: Record<string, any>;

  @IsOptional()
  @IsObject()
  disposalMethod?: Record<string, any>;

  @IsOptional()
  @IsObject()
  businessPurpose?: Record<string, any>;

  @IsOptional()
  @IsObject()
  legalBasis?: Record<string, any>;

  @IsOptional()
  @IsObject()
  sharingAgreements?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class CreateBAADto {
  @IsString()
  vendorName: string;

  @IsOptional()
  @IsString()
  vendorDescription?: string;

  @IsEnum(['baa', 'subcontractor_baa', 'data_use_agreement', 'other'])
  baaType: string;

  @IsOptional()
  @IsString()
  agreementText?: string;

  @IsOptional()
  @IsString()
  filePath?: string;

  @IsOptional()
  @Type(() => Date)
  effectiveDate?: Date;

  @IsOptional()
  @Type(() => Date)
  expirationDate?: Date;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  permittedUses?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  prohibitedUses?: string[];

  @IsOptional()
  @IsObject()
  safeguardsRequired?: Record<string, any>;

  @IsOptional()
  @IsObject()
  breachNotificationRequirements?: Record<string, any>;

  @IsOptional()
  @IsObject()
  terminationProvisions?: Record<string, any>;

  @IsOptional()
  @IsUUID()
  reviewedById?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class CreateTrainingRecordDto {
  @IsUUID()
  userId: string;

  @IsEnum(['hipaa_privacy', 'hipaa_security', 'hitech', 'phishing_awareness', 'incident_response', 'role_based', 'custom'])
  trainingType: string;

  @IsString()
  trainingName: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @Type(() => Date)
  dueDate?: Date;

  @IsOptional()
  @IsObject()
  content?: Record<string, any>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class UpdateIncidentStatusDto {
  @IsEnum(['reported', 'investigating', 'contained', 'resolved', 'closed'])
  status: string;

  @IsOptional()
  @IsObject()
  rootCause?: Record<string, any>;

  @IsOptional()
  @IsObject()
  containmentActions?: Record<string, any>;

  @IsOptional()
  @IsObject()
  remediationActions?: Record<string, any>;

  @IsOptional()
  @IsObject()
  notificationsSent?: Record<string, any>;
}

export class AssessProgramDto {
  @IsObject()
  assessmentResults: Record<string, any>;

  @IsNumber()
  @Min(0)
  @Max(100)
  overallScore: number;

  @IsEnum(ComplianceStatus)
  status: ComplianceStatus;
}

export class TestControlDto {
  @IsObject()
  testResults: Record<string, any>;

  @IsEnum(ComplianceStatus)
  status: ComplianceStatus;
}

export class ReviewEvidenceDto {
  @IsEnum(['approved', 'rejected'])
  status: 'approved' | 'rejected';

  @IsOptional()
  @IsString()
  reviewNotes?: string;
}