import { CatalogEntryType } from '../entities';

export interface DataCatalogQueryDto {
  page?: number;
  limit?: number;
  entry_type?: CatalogEntryType;
  search?: string;
  tag?: string;
  is_featured?: boolean;
  is_active?: boolean;
}
