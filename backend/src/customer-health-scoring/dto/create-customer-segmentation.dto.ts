import { SegmentationModel, SegmentTier } from '../entities';

export interface CreateCustomerSegmentationDto {
  customer_id: string;
  customer_name?: string;
  segment_name: string;
  model: SegmentationModel;
  model_version: string;
  tier: SegmentTier;
  rfm_scores?: {
    recency: number;
    frequency: number;
    monetary: number;
    recency_score: number;
    frequency_score: number;
    monetary_score: number;
  };
  clv?: number;
  clv_confidence?: number;
  behavioral_traits?: string[];
  characteristics?: Record<string, unknown>;
  recommended_offers?: string[];
}
