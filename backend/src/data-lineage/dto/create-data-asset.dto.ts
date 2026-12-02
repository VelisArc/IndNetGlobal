import { AssetType, SensitivityLevel } from '../entities';

export interface CreateDataAssetDto {
  name: string;
  description?: string;
  asset_type: AssetType;
  qualified_name: string;
  sensitivity_level?: SensitivityLevel;
  location?: string;
  schema?: Record<string, unknown>;
  properties?: Record<string, unknown>;
  tags?: string[];
  owners?: Array<{ user_id: string; user_name: string; role: string }>;
  stewards?: Array<{ user_id: string; user_name: string; role: string }>;
  metadata?: Record<string, unknown>;
}
