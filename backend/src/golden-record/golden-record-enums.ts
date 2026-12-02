export enum GoldenRecordStatus {
  ACTIVE = 'active',
  PENDING = 'pending',
  MERGED = 'merged',
  RETIRED = 'retired',
  DUPLICATE = 'duplicate',
}

export enum RecordSourceType {
  ERP = 'erp',
  CRM = 'crm',
  MANUAL = 'manual',
  API = 'api',
  IMPORT = 'import',
  THIRD_PARTY = 'third_party',
}

export enum MatchStatus {
  POTENTIAL = 'potential',
  CONFIRMED = 'confirmed',
  REJECTED = 'rejected',
  REVIEW_REQUIRED = 'review_required',
}

export enum SurvivorshipStrategy {
  MOST_RECENT = 'most_recent',
  MOST_COMPLETE = 'most_complete',
  HIGHEST_QUALITY = 'highest_quality',
  TRUSTED_SOURCE = 'trusted_source',
  CUSTOM_RULE = 'custom_rule',
}

export enum DataQualityDimension {
  COMPLETENESS = 'completeness',
  ACCURACY = 'accuracy',
  CONSISTENCY = 'consistency',
  TIMELINESS = 'timeliness',
  UNIQUENESS = 'uniqueness',
  VALIDITY = 'validity',
}

export enum DataQualitySeverity {
  INFO = 'info',
  WARNING = 'warning',
  ERROR = 'error',
  CRITICAL = 'critical',
}

export interface GoldenRecord {
  id: string;
  organization_id: string;
  domain: string;
  record_key: string;
  status: GoldenRecordStatus;
  golden_attributes: Record<string, unknown>;
  source_records: string[];
  winning_source: string;
  survivorship_strategy: SurvivorshipStrategy;
  confidence_score: number;
  version: number;
  created_at: Date;
  updated_at: Date;
}

export interface SourceRecord {
  id: string;
  organization_id: string;
  domain: string;
  source_type: RecordSourceType;
  source_system: string;
  source_id: string;
  attributes: Record<string, unknown>;
  quality_score: number;
  is_trusted: boolean;
  created_at: Date;
  updated_at: Date;
}

export interface MatchCandidate {
  golden_record_id: string;
  source_record_id: string;
  match_status: MatchStatus;
  confidence_score: number;
  match_reasons: string[];
  reviewed_by?: string;
  reviewed_at?: Date;
}

export interface DataQualityIssue {
  id: string;
  organization_id: string;
  domain: string;
  record_id: string;
  dimension: DataQualityDimension;
  severity: DataQualitySeverity;
  field: string;
  message: string;
  suggested_fix?: string;
  status: 'open' | 'resolved' | 'dismissed';
  created_at: Date;
  resolved_at?: Date;
}

export interface QualityRule {
  id: string;
  organization_id: string;
  domain: string;
  dimension: DataQualityDimension;
  field: string;
  rule_type: 'required' | 'pattern' | 'range' | 'enum' | 'custom';
  rule_config: Record<string, unknown>;
  severity: DataQualitySeverity;
  is_active: boolean;
}

export interface MergeProposal {
  id: string;
  organization_id: string;
  golden_record_id: string;
  candidate_record_ids: string[];
  proposed_attributes: Record<string, unknown>;
  status: 'pending' | 'approved' | 'rejected' | 'applied';
  created_by: string;
  created_at: Date;
  applied_at?: Date;
}
