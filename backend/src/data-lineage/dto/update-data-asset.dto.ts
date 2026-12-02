export interface UpdateDataAssetDto {
  name?: string;
  description?: string;
  location?: string;
  schema?: Record<string, unknown>;
  properties?: Record<string, unknown>;
  tags?: string[];
  owners?: Array<{ user_id: string; user_name: string; role: string }>;
  stewards?: Array<{ user_id: string; user_name: string; role: string }>;
  metadata?: Record<string, unknown>;
}
