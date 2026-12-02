import { AggregationAlgorithm } from '../entities';

export interface CreateAggregationJobDto {
  round_id: string;
  model_id?: string;
  model_name?: string;
  algorithm: AggregationAlgorithm;
  aggregation_config?: Record<string, unknown>;
  updates_required?: number;
  metadata?: Record<string, unknown>;
}
