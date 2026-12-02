import { ModelType, PrivacyLevel } from '../entities';

export interface CreateFederatedModelDto {
  name: string;
  description?: string;
  model_code: string;
  model_type: ModelType;
  algorithm?: string;
  hyperparameters?: Record<string, unknown>;
  architecture?: Record<string, unknown>;
  privacy_level?: PrivacyLevel;
  privacy_config?: Record<string, unknown>;
  tags?: string[];
  metadata?: Record<string, unknown>;
}
