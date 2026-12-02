import { ImpactStatus, ImpactSeverity, ImpactType } from '../entities';

export interface DataImpactQueryDto {
  page?: number;
  limit?: number;
  status?: ImpactStatus;
  severity?: ImpactSeverity;
  impact_type?: ImpactType;
  source_asset_id?: string;
  assigned_to?: string;
  search?: string;
}
