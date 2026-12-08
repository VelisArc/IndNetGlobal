import {
  ProductCategory,
  DataCarrier,
} from '../entities/product-passport.entity';

export class CreatePassportDto {
  passport_number: string;
  product_name: string;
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
  valid_until?: string | null;
}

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

export type PartialType<T> = {
  [P in keyof T]?: T[P];
};
