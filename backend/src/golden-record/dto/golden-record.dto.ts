import {
  GoldenRecordStatus,
  SurvivorshipStrategy,
  RecordSourceType,
  MatchStatus,
  DataQualityDimension,
  DataQualitySeverity,
} from '../golden-record-enums';

export interface CreateGoldenRecordDto {
  domain: string;
  record_key: string;
  golden_attributes?: Record<string, unknown>;
  survivorship_strategy?: SurvivorshipStrategy;
  source_record_ids?: string[];
  winning_source?: string;
}

export interface GoldenRecordQuery {
  domain?: string;
  status?: GoldenRecordStatus | 'all';
  record_key?: string;
  search?: string;
  page?: number;
  limit?: number;
  sort?: string;
  order?: 'ASC' | 'DESC';
}

export interface CreateSourceRecordDto {
  domain: string;
  source_type: RecordSourceType;
  source_system: string;
  source_id: string;
  attributes: Record<string, unknown>;
  quality_score?: number;
  is_trusted?: boolean;
}

export interface SourceRecordQuery {
  domain?: string;
  source_type?: RecordSourceType;
  source_system?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export interface MatchCandidateDto {
  golden_record_id: string;
  source_record_id: string;
  match_status: MatchStatus;
  confidence_score: number;
  match_reasons: string[];
  reviewed_by?: string;
}

export interface ReviewMatchDto {
  match_id: string;
  match_status: MatchStatus;
  reviewed_by: string;
  notes?: string;
}

export interface DataQualityIssueDto {
  domain: string;
  record_id: string;
  dimension: DataQualityDimension;
  severity: DataQualitySeverity;
  field: string;
  message: string;
  suggested_fix?: string;
}

export interface ResolveQualityIssueDto {
  issue_id: string;
  status: 'open' | 'resolved' | 'dismissed';
  resolved_by: string;
}

export interface QualityRuleDto {
  domain: string;
  dimension: DataQualityDimension;
  field: string;
  rule_type: 'required' | 'pattern' | 'range' | 'enum' | 'custom';
  rule_config: Record<string, unknown>;
  severity: DataQualitySeverity;
}

export interface MergeProposalDto {
  golden_record_id: string;
  candidate_record_ids: string[];
  proposed_attributes: Record<string, unknown>;
  created_by: string;
}

export interface ApproveMergeDto {
  proposal_id: string;
  approved_by: string;
  approved: boolean;
}

export interface QualityScore {
  record_id: string;
  domain: string;
  overall_score: number;
  dimension_scores: Record<DataQualityDimension, number>;
  issues: number;
}

export interface GoldenRecordView {
  id: string;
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

export interface SourceRecordView {
  id: string;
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

export interface DataQualitySummary {
  total_issues: number;
  by_severity: Record<DataQualitySeverity, number>;
  by_dimension: Record<DataQualityDimension, number>;
  by_status: Record<string, number>;
  open_critical: number;
}

export interface MasterDataSummary {
  total_golden_records: number;
  by_domain: Record<string, number>;
  total_source_records: number;
  pending_matches: number;
  total_quality_issues: number;
  open_quality_issues: number;
}
