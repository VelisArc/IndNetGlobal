export interface UpdateFederatedModelDto {
  name?: string;
  description?: string;
  algorithm?: string;
  hyperparameters?: Record<string, unknown>;
  architecture?: Record<string, unknown>;
  privacy_config?: Record<string, unknown>;
  tags?: string[];
  metadata?: Record<string, unknown>;
}
