import {
  ProductCategory,
  DataCarrier,
} from '../entities/product-passport.entity';

export class UpdatePassportDto {
  product_name?: string;
  product_category?: ProductCategory;
  gtin?: string | null;
  model_number?: string | null;
  serial_number?: string | null;
  manufacturer_name?: string | null;
  facility_location?: string | null;
  country_of_origin?: string | null;
  compliance_frameworks?: string[];
  recycled_content_pct?: number;
  carbon_footprint_kgco2e?: number;
  durability_score?: number;
  repairability_score?: number;
  recyclability_score?: number;
  status?: 'draft' | 'active' | 'suspended' | 'archived';
  data_carrier?: DataCarrier;
  passport_url?: string | null;
  valid_until?: string | null;
}

export class AddEventDto {
  event_type: 'manufacture' | 'sale' | 'repair' | 'refurbish' | 'resale' | 'transfer' | 'maintenance' | 'recycle' | 'dispose' | 'inspection';
  description?: string | null;
  location?: string | null;
  actor_name?: string | null;
  occurred_at?: string | null;
  event_data?: Record<string, unknown>;
}

export class GrantAccessDto {
  passport_id: string;
  tier: 'public' | 'partner' | 'authority' | 'internal';
  grantee: string;
  scopes?: string[];
  expires_at?: string | null;
}

export class PassportQueryDto {
  status?: string;
  category?: string;
  search?: string;
  page?: number;
  limit?: number;
}
