import { LineageStatus, LineageType } from '../entities';

export interface DataLineageQueryDto {
  page?: number;
  limit?: number;
  status?: LineageStatus;
  lineage_type?: LineageType;
  source_asset_id?: string;
  target_asset_id?: string;
  search?: string;
}
