import {
  IsString,
  IsOptional,
  IsEnum,
  IsUUID,
  IsNumber,
  IsDateString,
  IsArray,
  ValidateNested,
  IsObject,
  Min,
  Max,
  IsBoolean,
  IsDecimal,
  IsInt,
} from 'class-validator';

import { Type } from 'class-transformer';
import {
  ComplianceRegulation,
  ScreeningType,
  ScreeningResult,
  LicenseType,
  LicenseStatus,
  CustomsEntryType,
  CustomsEntryStatus,
  OriginRuleType,
  TradeAgreementType,
  AuditType,
  AuditStatus,
  FindingSeverity,
  PreferenceClaimStatus,
} from '../entities/trade-compliance.entity';

// Sanctions List DTOs
export class CreateSanctionsListDto {
  @IsString()
  list_source: string;

  @IsString()
  list_version: string;

  @IsDateString()
  effective_date: Date;

  @IsString()
  entity_name: string;

  @IsOptional()
  @IsString()
  entity_type?: string;

  @IsOptional()
  @IsString()
  aliases?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsString()
  country?: string;

  @IsOptional()
  @IsString()
  identifiers?: string;

  @IsOptional()
  @IsString()
  remarks?: string;

  @IsOptional()
  @IsObject()
  raw_data?: Record<string, any>;
}

export class UpdateSanctionsListDto {
  @IsOptional()
  @IsString()
  list_source?: string;

  @IsOptional()
  @IsString()
  list_version?: string;

  @IsOptional()
  @IsDateString()
  effective_date?: Date;

  @IsOptional()
  @IsString()
  entity_name?: string;

  @IsOptional()
  @IsString()
  entity_type?: string;

  @IsOptional()
  @IsString()
  aliases?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsString()
  country?: string;

  @IsOptional()
  @IsString()
  identifiers?: string;

  @IsOptional()
  @IsString()
  remarks?: string;

  @IsOptional()
  @IsObject()
  raw_data?: Record<string, any>;
}

export class SanctionsListQueryDto {
  @IsOptional()
  @IsString()
  list_source?: string;

  @IsOptional()
  @IsString()
  entity_name?: string;

  @IsOptional()
  @IsString()
  entity_type?: string;

  @IsOptional()
  @IsString()
  country?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 50;

  @IsOptional()
  @IsInt()
  @Min(0)
  offset?: number = 0;
}

// Party Screening DTOs
export class CreatePartyScreeningDto {
  @IsEnum(ScreeningType)
  screening_type: ScreeningType;

  @IsString()
  screened_entity_type: string;

  @IsUUID()
  screened_entity_id: string;

  @IsString()
  screened_entity_name: string;

  @IsOptional()
  @IsString()
  screened_entity_address?: string;

  @IsOptional()
  @IsString()
  screened_entity_country?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class UpdatePartyScreeningDto {
  @IsOptional()
  @IsEnum(ScreeningResult)
  result?: ScreeningResult;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  match_score?: number;

  @IsOptional()
  @IsObject()
  match_details?: Record<string, any>;

  @IsOptional()
  @IsObject()
  matched_lists?: Record<string, any>;

  @IsOptional()
  @IsUUID()
  reviewed_by_id?: string;

  @IsOptional()
  @IsDateString()
  reviewed_at?: Date;

  @IsOptional()
  @IsString()
  review_notes?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class PartyScreeningQueryDto {
  @IsOptional()
  @IsEnum(ScreeningType)
  screening_type?: ScreeningType;

  @IsOptional()
  @IsString()
  screened_entity_type?: string;

  @IsOptional()
  @IsUUID()
  screened_entity_id?: string;

  @IsOptional()
  @IsEnum(ScreeningResult)
  result?: ScreeningResult;

  @IsOptional()
  @IsDateString()
  screened_at_from?: Date;

  @IsOptional()
  @IsDateString()
  screened_at_to?: Date;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 50;

  @IsOptional()
  @IsInt()
  @Min(0)
  offset?: number = 0;
}

export class BulkScreenDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreatePartyScreeningDto)
  screenings: CreatePartyScreeningDto[];
}

// Product Classification DTOs
export class CreateProductClassificationDto {
  @IsUUID()
  product_id: string;

  @IsString()
  hs_code: string;

  @IsOptional()
  @IsString()
  hs_description?: string;

  @IsOptional()
  @IsString()
  eccn?: string;

  @IsOptional()
  @IsString()
  eccn_description?: string;

  @IsOptional()
  @IsString()
  usml_category?: string;

  @IsOptional()
  @IsString()
  eu_dual_use_code?: string;

  @IsOptional()
  @IsString()
  wassennaar_code?: string;

  @IsOptional()
  @IsString()
  customs_tariff_number?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  customs_duty_rate?: number;

  @IsOptional()
  @IsString()
  duty_currency?: string = 'USD';

  @IsOptional()
  @IsBoolean()
  is_duty_free?: boolean;

  @IsOptional()
  @IsObject()
  preferential_rates?: Record<string, any>;

  @IsOptional()
  @IsObject()
  export_controls?: Record<string, any>;

  @IsOptional()
  @IsObject()
  import_restrictions?: Record<string, any>;

  @IsOptional()
  @IsObject()
  license_requirements?: Record<string, any>;

  @IsOptional()
  @IsObject()
  documentation_requirements?: Record<string, any>;
}

export class UpdateProductClassificationDto {
  @IsOptional()
  @IsString()
  hs_code?: string;

  @IsOptional()
  @IsString()
  hs_description?: string;

  @IsOptional()
  @IsString()
  eccn?: string;

  @IsOptional()
  @IsString()
  eccn_description?: string;

  @IsOptional()
  @IsString()
  usml_category?: string;

  @IsOptional()
  @IsString()
  eu_dual_use_code?: string;

  @IsOptional()
  @IsString()
  wassennaar_code?: string;

  @IsOptional()
  @IsString()
  customs_tariff_number?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  customs_duty_rate?: number;

  @IsOptional()
  @IsString()
  duty_currency?: string;

  @IsOptional()
  @IsBoolean()
  is_duty_free?: boolean;

  @IsOptional()
  @IsObject()
  preferential_rates?: Record<string, any>;

  @IsOptional()
  @IsObject()
  export_controls?: Record<string, any>;

  @IsOptional()
  @IsObject()
  import_restrictions?: Record<string, any>;

  @IsOptional()
  @IsObject()
  license_requirements?: Record<string, any>;

  @IsOptional()
  @IsObject()
  documentation_requirements?: Record<string, any>;

  @IsOptional()
  @IsUUID()
  verified_by_id?: string;

  @IsOptional()
  @IsDateString()
  verified_at?: Date;
}

export class ProductClassificationQueryDto {
  @IsOptional()
  @IsUUID()
  product_id?: string;

  @IsOptional()
  @IsString()
  hs_code?: string;

  @IsOptional()
  @IsString()
  eccn?: string;

  @IsOptional()
  @IsString()
  usml_category?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 50;

  @IsOptional()
  @IsInt()
  @Min(0)
  offset?: number = 0;
}

// Export License DTOs
export class CreateExportLicenseDto {
  @IsEnum(LicenseType)
  license_type: LicenseType;

  @IsUUID()
  product_id: string;

  @IsOptional()
  @IsString()
  product_variant_id?: string;

  @IsNumber()
  @Min(0)
  quantity: number;

  @IsOptional()
  @IsString()
  unit_of_measure?: string = 'EA';

  @IsNumber()
  @Min(0)
  value: number;

  @IsOptional()
  @IsString()
  currency?: string = 'USD';

  @IsOptional()
  @IsUUID()
  end_user_id?: string;

  @IsOptional()
  @IsString()
  end_user_name?: string;

  @IsOptional()
  @IsString()
  end_user_address?: string;

  @IsOptional()
  @IsString()
  end_user_country?: string;

  @IsOptional()
  @IsString()
  end_use?: string;

  @IsOptional()
  @IsUUID()
  ultimate_consignee_id?: string;

  @IsOptional()
  @IsString()
  ultimate_consignee_name?: string;

  @IsOptional()
  @IsString()
  ultimate_consignee_address?: string;

  @IsDateString()
  issue_date: Date;

  @IsOptional()
  @IsDateString()
  expiration_date?: Date;

  @IsOptional()
  @IsObject()
  conditions?: Record<string, any>;

  @IsOptional()
  @IsObject()
  supporting_documents?: Record<string, any>;
}

export class UpdateExportLicenseDto {
  @IsOptional()
  @IsEnum(LicenseStatus)
  status?: LicenseStatus;

  @IsOptional()
  @IsNumber()
  @Min(0)
  quantity?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  value?: number;

  @IsOptional()
  @IsString()
  currency?: string;

  @IsOptional()
  @IsString()
  end_user_name?: string;

  @IsOptional()
  @IsString()
  end_user_address?: string;

  @IsOptional()
  @IsString()
  end_user_country?: string;

  @IsOptional()
  @IsString()
  end_use?: string;

  @IsOptional()
  @IsDateString()
  expiration_date?: Date;

  @IsOptional()
  @IsObject()
  conditions?: Record<string, any>;

  @IsOptional()
  @IsObject()
  supporting_documents?: Record<string, any>;

  @IsOptional()
  @IsUUID()
  approved_by_id?: string;

  @IsOptional()
  @IsDateString()
  approved_at?: Date;

  @IsOptional()
  @IsUUID()
  denied_by_id?: string;

  @IsOptional()
  @IsDateString()
  denied_at?: Date;

  @IsOptional()
  @IsString()
  denial_reason?: string;
}

export class ExportLicenseQueryDto {
  @IsOptional()
  @IsEnum(LicenseType)
  license_type?: LicenseType;

  @IsOptional()
  @IsEnum(LicenseStatus)
  status?: LicenseStatus;

  @IsOptional()
  @IsUUID()
  product_id?: string;

  @IsOptional()
  @IsUUID()
  end_user_id?: string;

  @IsOptional()
  @IsDateString()
  expiration_date_from?: Date;

  @IsOptional()
  @IsDateString()
  expiration_date_to?: Date;

  @IsOptional()
  @IsBoolean()
  is_expired?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 50;

  @IsOptional()
  @IsInt()
  @Min(0)
  offset?: number = 0;
}

export class LicenseUsageDto {
  @IsDateString()
  usage_date: Date;

  @IsNumber()
  @Min(0)
  quantity_used: number;

  @IsNumber()
  @Min(0)
  value_used: number;

  @IsOptional()
  @IsUUID()
  shipment_id?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

// Customs Entry DTOs
export class CreateCustomsEntryDto {
  @IsEnum(CustomsEntryType)
  entry_type: CustomsEntryType;

  @IsOptional()
  @IsUUID()
  shipment_id?: string;

  @IsOptional()
  @IsUUID()
  purchase_order_id?: string;

  @IsOptional()
  @IsUUID()
  importer_id?: string;

  @IsOptional()
  @IsString()
  importer_name?: string;

  @IsOptional()
  @IsUUID()
  broker_id?: string;

  @IsOptional()
  @IsString()
  broker_name?: string;

  @IsDateString()
  entry_date: Date;

  @IsOptional()
  @IsDateString()
  arrival_date?: Date;

  @IsOptional()
  @IsString()
  port_of_entry?: string;

  @IsOptional()
  @IsString()
  country_of_origin?: string;

  @IsNumber()
  @Min(0)
  entered_value: number;

  @IsOptional()
  @IsString()
  currency?: string = 'USD';

  @IsOptional()
  @IsNumber()
  @Min(0)
  duty_amount?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  tax_amount?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  fee_amount?: number;

  @IsOptional()
  @IsObject()
  line_items?: Record<string, any>;

  @IsOptional()
  @IsObject()
  hs_codes?: Record<string, any>;

  @IsOptional()
  @IsObject()
  preferential_claims?: Record<string, any>;

  @IsOptional()
  @IsObject()
  documentation?: Record<string, any>;
}

export class UpdateCustomsEntryDto {
  @IsOptional()
  @IsEnum(CustomsEntryStatus)
  status?: CustomsEntryStatus;

  @IsOptional()
  @IsDateString()
  arrival_date?: Date;

  @IsOptional()
  @IsString()
  port_of_entry?: string;

  @IsOptional()
  @IsString()
  country_of_origin?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  entered_value?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  duty_amount?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  tax_amount?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  fee_amount?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  total_landed_cost?: number;

  @IsOptional()
  @IsObject()
  line_items?: Record<string, any>;

  @IsOptional()
  @IsObject()
  hs_codes?: Record<string, any>;

  @IsOptional()
  @IsObject()
  preferential_claims?: Record<string, any>;

  @IsOptional()
  @IsObject()
  documentation?: Record<string, any>;

  @IsOptional()
  @IsUUID()
  filed_by_id?: string;

  @IsOptional()
  @IsDateString()
  filed_at?: Date;

  @IsOptional()
  @IsDateString()
  accepted_at?: Date;

  @IsOptional()
  @IsDateString()
  released_at?: Date;

  @IsOptional()
  @IsDateString()
  liquidated_at?: Date;
}

export class CustomsEntryQueryDto {
  @IsOptional()
  @IsEnum(CustomsEntryType)
  entry_type?: CustomsEntryType;

  @IsOptional()
  @IsEnum(CustomsEntryStatus)
  status?: CustomsEntryStatus;

  @IsOptional()
  @IsUUID()
  shipment_id?: string;

  @IsOptional()
  @IsUUID()
  purchase_order_id?: string;

  @IsOptional()
  @IsUUID()
  importer_id?: string;

  @IsOptional()
  @IsString()
  port_of_entry?: string;

  @IsOptional()
  @IsDateString()
  entry_date_from?: Date;

  @IsOptional()
  @IsDateString()
  entry_date_to?: Date;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 50;

  @IsOptional()
  @IsInt()
  @Min(0)
  offset?: number = 0;
}

// Rule of Origin DTOs
export class CreateRuleOfOriginDto {
  @IsUUID()
  product_id: string;

  @IsString()
  hs_code: string;

  @IsString()
  agreement: string;

  @IsEnum(OriginRuleType)
  rule_type: OriginRuleType;

  @IsOptional()
  @IsString()
  rule_description?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  minimum_value_percentage?: number;

  @IsOptional()
  @IsObject()
  allowed_operations?: Record<string, any>;

  @IsOptional()
  @IsObject()
  excluded_materials?: Record<string, any>;

  @IsOptional()
  @IsObject()
  documentation_requirements?: Record<string, any>;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean = true;

  @IsOptional()
  @IsDateString()
  effective_date?: Date;

  @IsOptional()
  @IsDateString()
  expiration_date?: Date;
}

export class UpdateRuleOfOriginDto {
  @IsOptional()
  @IsString()
  hs_code?: string;

  @IsOptional()
  @IsString()
  agreement?: string;

  @IsOptional()
  @IsEnum(OriginRuleType)
  rule_type?: OriginRuleType;

  @IsOptional()
  @IsString()
  rule_description?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  minimum_value_percentage?: number;

  @IsOptional()
  @IsObject()
  allowed_operations?: Record<string, any>;

  @IsOptional()
  @IsObject()
  excluded_materials?: Record<string, any>;

  @IsOptional()
  @IsObject()
  documentation_requirements?: Record<string, any>;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  @IsOptional()
  @IsDateString()
  effective_date?: Date;

  @IsOptional()
  @IsDateString()
  expiration_date?: Date;
}

export class RuleOfOriginQueryDto {
  @IsOptional()
  @IsUUID()
  product_id?: string;

  @IsOptional()
  @IsString()
  hs_code?: string;

  @IsOptional()
  @IsString()
  agreement?: string;

  @IsOptional()
  @IsEnum(OriginRuleType)
  rule_type?: OriginRuleType;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 50;

  @IsOptional()
  @IsInt()
  @Min(0)
  offset?: number = 0;
}

// Trade Agreement DTOs
export class CreateTradeAgreementDto {
  @IsString()
  agreement_code: string;

  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(TradeAgreementType)
  agreement_type: TradeAgreementType;

  @IsString()
  partner_country: string;

  @IsDateString()
  effective_date: Date;

  @IsOptional()
  @IsDateString()
  expiration_date?: Date;

  @IsOptional()
  @IsObject()
  covered_products?: Record<string, any>;

  @IsOptional()
  @IsObject()
  tariff_schedule?: Record<string, any>;

  @IsOptional()
  @IsObject()
  rules_of_origin?: Record<string, any>;

  @IsOptional()
  @IsObject()
  documentation_requirements?: Record<string, any>;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean = true;
}

export class UpdateTradeAgreementDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(TradeAgreementType)
  agreement_type?: TradeAgreementType;

  @IsOptional()
  @IsString()
  partner_country?: string;

  @IsOptional()
  @IsDateString()
  effective_date?: Date;

  @IsOptional()
  @IsDateString()
  expiration_date?: Date;

  @IsOptional()
  @IsObject()
  covered_products?: Record<string, any>;

  @IsOptional()
  @IsObject()
  tariff_schedule?: Record<string, any>;

  @IsOptional()
  @IsObject()
  rules_of_origin?: Record<string, any>;

  @IsOptional()
  @IsObject()
  documentation_requirements?: Record<string, any>;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class TradeAgreementQueryDto {
  @IsOptional()
  @IsString()
  agreement_code?: string;

  @IsOptional()
  @IsString()
  partner_country?: string;

  @IsOptional()
  @IsEnum(TradeAgreementType)
  agreement_type?: TradeAgreementType;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 50;

  @IsOptional()
  @IsInt()
  @Min(0)
  offset?: number = 0;
}

// Compliance Audit DTOs
export class CreateComplianceAuditDto {
  @IsString()
  title: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(AuditType)
  audit_type: AuditType;

  @IsDateString()
  planned_start_date: Date;

  @IsOptional()
  @IsDateString()
  planned_end_date?: Date;

  @IsOptional()
  @IsUUID()
  lead_auditor_id?: string;

  @IsOptional()
  @IsObject()
  audit_team?: Record<string, any>;

  @IsOptional()
  @IsObject()
  scope?: Record<string, any>;

  @IsOptional()
  @IsObject()
  criteria?: Record<string, any>;
}

export class UpdateComplianceAuditDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(AuditStatus)
  status?: AuditStatus;

  @IsOptional()
  @IsDateString()
  planned_start_date?: Date;

  @IsOptional()
  @IsDateString()
  planned_end_date?: Date;

  @IsOptional()
  @IsDateString()
  actual_start_date?: Date;

  @IsOptional()
  @IsDateString()
  actual_end_date?: Date;

  @IsOptional()
  @IsUUID()
  lead_auditor_id?: string;

  @IsOptional()
  @IsObject()
  audit_team?: Record<string, any>;

  @IsOptional()
  @IsObject()
  scope?: Record<string, any>;

  @IsOptional()
  @IsObject()
  criteria?: Record<string, any>;

  @IsOptional()
  @IsObject()
  findings?: Record<string, any>;

  @IsOptional()
  @IsObject()
  recommendations?: Record<string, any>;

  @IsOptional()
  @IsObject()
  corrective_actions?: Record<string, any>;

  @IsOptional()
  @IsUUID()
  approved_by_id?: string;

  @IsOptional()
  @IsDateString()
  approved_at?: Date;
}

export class ComplianceAuditQueryDto {
  @IsOptional()
  @IsEnum(AuditType)
  audit_type?: AuditType;

  @IsOptional()
  @IsEnum(AuditStatus)
  status?: AuditStatus;

  @IsOptional()
  @IsUUID()
  lead_auditor_id?: string;

  @IsOptional()
  @IsDateString()
  planned_start_date_from?: Date;

  @IsOptional()
  @IsDateString()
  planned_start_date_to?: Date;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 50;

  @IsOptional()
  @IsInt()
  @Min(0)
  offset?: number = 0;
}

export class AuditFindingDto {
  @IsString()
  finding_id: string;

  @IsString()
  title: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(FindingSeverity)
  severity: FindingSeverity;

  @IsOptional()
  @IsString()
  regulation?: string;

  @IsOptional()
  @IsObject()
  evidence?: Record<string, any>;

  @IsOptional()
  @IsObject()
  recommendation?: Record<string, any>;

  @IsOptional()
  @IsObject()
  corrective_action?: Record<string, any>;

  @IsOptional()
  @IsDateString()
  due_date?: Date;

  @IsOptional()
  @IsUUID()
  assigned_to_id?: string;
}

// Preference Claim DTOs
export class CreatePreferenceClaimDto {
  @IsUUID()
  trade_agreement_id: string;

  @IsUUID()
  product_id: string;

  @IsOptional()
  @IsString()
  hs_code?: string;

  @IsNumber()
  @Min(0)
  claimed_value: number;

  @IsNumber()
  @Min(0)
  mfn_rate: number;

  @IsNumber()
  @Min(0)
  preferential_rate: number;

  @IsOptional()
  @IsObject()
  origin_certificate?: Record<string, any>;

  @IsOptional()
  @IsObject()
  supporting_documents?: Record<string, any>;

  @IsOptional()
  @IsDateString()
  claim_date?: Date;
}

export class UpdatePreferenceClaimDto {
  @IsOptional()
  @IsEnum(PreferenceClaimStatus)
  status?: PreferenceClaimStatus;

  @IsOptional()
  @IsNumber()
  @Min(0)
  claimed_value?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  duty_saved?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  mfn_rate?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  preferential_rate?: number;

  @IsOptional()
  @IsObject()
  origin_certificate?: Record<string, any>;

  @IsOptional()
  @IsObject()
  supporting_documents?: Record<string, any>;

  @IsOptional()
  @IsDateString()
  verification_date?: Date;

  @IsOptional()
  @IsUUID()
  verified_by_id?: string;

  @IsOptional()
  @IsString()
  denial_reason?: string;
}

export class PreferenceClaimQueryDto {
  @IsOptional()
  @IsUUID()
  trade_agreement_id?: string;

  @IsOptional()
  @IsUUID()
  product_id?: string;

  @IsOptional()
  @IsEnum(PreferenceClaimStatus)
  status?: PreferenceClaimStatus;

  @IsOptional()
  @IsDateString()
  claim_date_from?: Date;

  @IsOptional()
  @IsDateString()
  claim_date_to?: Date;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 50;

  @IsOptional()
  @IsInt()
  @Min(0)
  offset?: number = 0;
}

// Screening DTOs
export class ScreenPartyDto {
  @IsEnum(ScreeningType)
  screening_type: ScreeningType;

  @IsString()
  entity_type: string;

  @IsUUID()
  entity_id: string;

  @IsString()
  entity_name: string;

  @IsOptional()
  @IsString()
  entity_address?: string;

  @IsOptional()
  @IsString()
  entity_country?: string;
}

export class ScreenTransactionDto {
  @IsUUID()
  purchase_order_id: string;

  @IsOptional()
  @IsUUID()
  shipment_id?: string;
}

// Statistics DTOs
export class TradeComplianceStatsDto {
  @IsOptional()
  @IsDateString()
  date_from?: Date;

  @IsOptional()
  @IsDateString()
  date_to?: Date;
}

export class ScreeningStatsDto {
  @IsOptional()
  @IsDateString()
  date_from?: Date;

  @IsOptional()
  @IsDateString()
  date_to?: Date;
}

export class LicenseStatsDto {
  @IsOptional()
  @IsDateString()
  date_from?: Date;

  @IsOptional()
  @IsDateString()
  date_to?: Date;
}

export class CustomsStatsDto {
  @IsOptional()
  @IsDateString()
  date_from?: Date;

  @IsOptional()
  @IsDateString()
  date_to?: Date;
}

export class AuditStatsDto {
  @IsOptional()
  @IsDateString()
  date_from?: Date;

  @IsOptional()
  @IsDateString()
  date_to?: Date;
}

export class PreferenceStatsDto {
  @IsOptional()
  @IsDateString()
  date_from?: Date;

  @IsOptional()
  @IsDateString()
  date_to?: Date;
}

// Export/Import DTOs
export class ExportSanctionsListDto {
  @IsOptional()
  @IsEnum(['CSV', 'EXCEL', 'JSON'])
  format?: 'CSV' | 'EXCEL' | 'JSON' = 'CSV';

  @IsOptional()
  @ValidateNested()
  @Type(() => SanctionsListQueryDto)
  filters?: SanctionsListQueryDto;
}

export class ImportSanctionsListDto {
  @IsString()
  list_source: string;

  @IsString()
  list_version: string;

  @IsDateString()
  effective_date: Date;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateSanctionsListDto)
  entries: CreateSanctionsListDto[];
}

export class ExportProductClassificationsDto {
  @IsOptional()
  @IsEnum(['CSV', 'EXCEL', 'JSON'])
  format?: 'CSV' | 'EXCEL' | 'JSON' = 'CSV';

  @IsOptional()
  @ValidateNested()
  @Type(() => ProductClassificationQueryDto)
  filters?: ProductClassificationQueryDto;
}

export class ExportLicensesDto {
  @IsOptional()
  @IsEnum(['CSV', 'EXCEL', 'JSON'])
  format?: 'CSV' | 'EXCEL' | 'JSON' = 'CSV';

  @IsOptional()
  @ValidateNested()
  @Type(() => ExportLicenseQueryDto)
  filters?: ExportLicenseQueryDto;
}

export class ExportCustomsEntriesDto {
  @IsOptional()
  @IsEnum(['CSV', 'EXCEL', 'JSON'])
  format?: 'CSV' | 'EXCEL' | 'JSON' = 'CSV';

  @IsOptional()
  @ValidateNested()
  @Type(() => CustomsEntryQueryDto)
  filters?: CustomsEntryQueryDto;
}