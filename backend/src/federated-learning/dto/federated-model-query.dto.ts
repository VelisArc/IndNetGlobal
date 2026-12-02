import { ModelStatus, ModelType } from '../entities';

export interface FederatedModelQueryDto {
  page?: number;
  limit?: number;
  status?: ModelStatus;
  model_type?: ModelType;
  search?: string;
  tag?: string;
  is_active?: boolean;
}
