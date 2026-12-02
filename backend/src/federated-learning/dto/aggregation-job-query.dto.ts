import { AggregationStatus } from '../entities';

export interface AggregationJobQueryDto {
  page?: number;
  limit?: number;
  status?: AggregationStatus;
  round_id?: string;
  model_id?: string;
  search?: string;
}
