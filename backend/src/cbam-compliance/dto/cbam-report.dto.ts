import {
  CbamGoodsCategory,
  CbamReportStatus,
  CbamEmissionSource,
  CbamEmbeddedEmission,
  CbamInstallation,
} from '../entities';

export class CreateCbamReportDto {
  report_reference: string;
  reporting_period: string; // YYYY-MM
  goods_category: CbamGoodsCategory;
  installations?: CbamInstallation[];
  embedded_emissions?: CbamEmbeddedEmission[];
}

export class UpdateCbamReportDto {
  report_reference?: string;
  reporting_period?: string;
  goods_category?: CbamGoodsCategory;
  installations?: CbamInstallation[];
  embedded_emissions?: CbamEmbeddedEmission[];
  status?: CbamReportStatus;
  correction_notes?: string;
}

export class AddMeasurementDto {
  goods_category: CbamGoodsCategory;
  source: CbamEmissionSource;
  installation_id: string;
  measurement_date: string;
  quantity: number;
  unit: string;
  emission_factor: number;
  default_value_used?: boolean;
  measured_value_used?: boolean;
  measurement_method?: string;
  supporting_documents?: string[];
}

export class SupplierDeclarationDto {
  supplier_id?: string;
  supplier_name: string;
  goods_category: CbamGoodsCategory;
  embedded_emissions_tonnes_per_tonne: number;
  unit: string;
  declaration_reference?: string;
  valid_from: string;
  valid_until?: string;
  supporting_documents?: string[];
}

export class CbamReportQueryDto {
  status?: CbamReportStatus;
  goods_category?: CbamGoodsCategory;
  reporting_period?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export class CbamSummaryDto {
  total_reports: number;
  by_status: Record<string, number>;
  by_category: Record<string, number>;
  total_co2e_tonnes: number;
  pending_submission: number;
  accepted: number;
  rejected: number;
}
