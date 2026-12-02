import { CatalogEntryType } from '../entities';

export interface CreateDataCatalogEntryDto {
  name: string;
  description?: string;
  entry_type: CatalogEntryType;
  asset_url?: string;
  schema?: Record<string, unknown>;
  sample_data?: unknown[];
  tags?: string[];
  business_terms?: string[];
  owners?: Array<{ user_id: string; user_name: string }>;
  metadata?: Record<string, unknown>;
  is_featured?: boolean;
}
