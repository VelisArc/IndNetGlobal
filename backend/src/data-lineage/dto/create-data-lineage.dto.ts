import { LineageType, TransformationType } from '../entities';

export interface CreateDataLineageDto {
  source_asset_id: string;
  source_asset_name?: string;
  target_asset_id: string;
  target_asset_name?: string;
  lineage_type: LineageType;
  source_column?: string;
  target_column?: string;
  transformation_type?: TransformationType;
  transformation_logic?: string;
  transformation_config?: Record<string, unknown>;
  job_id?: string;
  job_name?: string;
  metadata?: Record<string, unknown>;
  is_automated?: boolean;
}
