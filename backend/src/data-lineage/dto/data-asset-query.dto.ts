import { AssetStatus, AssetType, SensitivityLevel } from '../entities';

export interface DataAssetQueryDto {
  page?: number;
  limit?: number;
  status?: AssetStatus;
  asset_type?: AssetType;
  sensitivity_level?: SensitivityLevel;
  search?: string;
  tag?: string;
  owner?: string;
}
