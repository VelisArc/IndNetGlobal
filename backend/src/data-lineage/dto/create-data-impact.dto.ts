import { ImpactType, ImpactSeverity } from '../entities';

export interface CreateDataImpactDto {
  title: string;
  description?: string;
  impact_type: ImpactType;
  severity: ImpactSeverity;
  source_asset_id: string;
  source_asset_name?: string;
  downstream_assets?: Array<{
    asset_id: string;
    asset_name: string;
    impact_level: 'direct' | 'indirect';
  }>;
  affected_pipelines?: string[];
  affected_reports?: string[];
  mitigation_plan?: string;
  assigned_to?: string;
  assigned_to_name?: string;
  metadata?: Record<string, unknown>;
}
