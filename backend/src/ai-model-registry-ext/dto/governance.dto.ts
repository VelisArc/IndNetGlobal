import {
  IsString,
  IsUUID,
  IsEnum,
  IsOptional,
  IsBoolean,
  IsObject,
  ValidateNested,
  IsArray,
  IsNumber,
  IsDate,
} from 'class-validator';
import { Type } from 'class-transformer';

import { ComplianceFramework, RiskLevel, ExplainabilityMethod } from '../entities/model-governance.entity';

export class CreateGovernanceRequirementsDto {
  @IsArray()
  @IsEnum(ComplianceFramework, { each: true })
  compliance_frameworks: ComplianceFramework[];

  @IsEnum(RiskLevel)
  risk_level: RiskLevel;

  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  fairness_requirements?: {
    bias_metrics_required: string[];
    protected_attributes: string[];
    fairness_threshold: number;
    audit_frequency_days: number;
  };

  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  explainability_config?: {
    required: boolean;
    methods: ExplainabilityMethod[];
    frequency: 'always' | 'on_demand' | 'never';
    output_format: 'json' | 'visualization' | 'report';
  };

  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  security_requirements?: {
    encryption_in_transit: boolean;
    encryption_at_rest: boolean;
    authentication_required: boolean;
    authorization_scopes: string[];
    audit_logging_enabled: boolean;
    data_retention_days: number;
  };

  @IsOptional()
  @IsBoolean()
  requires_manual_approval?: boolean;

  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  approval_workflow?: {
    required_roles: string[];
    review_period_hours: number;
    escalation_path: string[];
  };

  @IsOptional()
  @IsObject()
  custom_requirements?: Record<string, any>;
}

export class UpdateGovernanceRequirementsDto {
  @IsOptional()
  @IsArray()
  @IsEnum(ComplianceFramework, { each: true })
  compliance_frameworks?: ComplianceFramework[];

  @IsOptional()
  @IsEnum(RiskLevel)
  risk_level?: RiskLevel;

  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  fairness_requirements?: {
    bias_metrics_required: string[];
    protected_attributes: string[];
    fairness_threshold: number;
    audit_frequency_days: number;
  };

  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  explainability_config?: {
    required: boolean;
    methods: ExplainabilityMethod[];
    frequency: 'always' | 'on_demand' | 'never';
    output_format: 'json' | 'visualization' | 'report';
  };

  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  security_requirements?: {
    encryption_in_transit: boolean;
    encryption_at_rest: boolean;
    authentication_required: boolean;
    authorization_scopes: string[];
    audit_logging_enabled: boolean;
    data_retention_days: number;
  };

  @IsOptional()
  @IsBoolean()
  requires_manual_approval?: boolean;

  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  approval_workflow?: {
    required_roles: string[];
    review_period_hours: number;
    escalation_path: string[];
  };

  @IsOptional()
  @IsObject()
  custom_requirements?: Record<string, any>;
}

export class CreateComplianceAuditDto {
  @IsEnum(ComplianceFramework)
  audit_type: ComplianceFramework;

  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  audit_results?: {
    checks_passed: number;
    checks_failed: number;
    total_checks: number;
    failed_checks: Array<{
      check_name: string;
      severity: 'low' | 'medium' | 'high' | 'critical';
      description: string;
      remediation: string;
    }>;
  };

  @IsOptional()
  @IsString()
  auditor_name?: string;

  @IsOptional()
  @IsString()
  auditor_notes?: string;
}

export class GovernanceFiltersDto {
  @IsOptional()
  @IsArray()
  @IsEnum(ComplianceFramework, { each: true })
  frameworks?: ComplianceFramework[];

  @IsOptional()
  @IsEnum(RiskLevel)
  risk_level?: RiskLevel;

  @IsOptional()
  @IsBoolean()
  compliance_overdue?: boolean;
}

export class AuditFiltersDto {
  @IsOptional()
  @IsEnum(ComplianceFramework)
  audit_type?: ComplianceFramework;

  @IsOptional()
  @IsEnum(RiskLevel)
  risk_level?: RiskLevel;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  from?: Date;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  to?: Date;
}

export class LogModelAccessDto {
  @IsUUID()
  model_id: string;

  @IsString()
  action: string;

  @IsOptional()
  @IsUUID()
  resource_id?: string;

  @IsOptional()
  @IsObject()
  request_payload?: Record<string, any>;

  @IsOptional()
  @IsArray()
  error_samples?: string[];

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  access_time?: Date;
}