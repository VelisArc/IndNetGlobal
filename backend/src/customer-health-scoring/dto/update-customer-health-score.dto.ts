import { HealthScoreBand, HealthTrend } from '../entities';

export interface UpdateCustomerHealthScoreDto {
  customer_id: string;
  customer_name?: string;
  overall_score?: number;
  adoption_score?: number;
  sentiment_score?: number;
  support_score?: number;
  financial_score?: number;
  engagement_score?: number;
  score_band?: HealthScoreBand;
  trend?: HealthTrend;
  dimensions?: Record<string, { score: number; weight: number; trend: HealthTrend; factors: string[] }>;
  risk_factors?: string[];
  opportunities?: string[];
  recommended_actions?: string[];
  churn_probability?: number;
  csm_id?: string;
  csm_name?: string;
  metadata?: Record<string, unknown>;
}
