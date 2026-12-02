import { MetricType, AggregationPeriod } from '../entities';

export interface RecordHealthMetricDto {
  customer_id: string;
  customer_name?: string;
  metric_type: MetricType;
  metric_name: string;
  value: number;
  unit?: string;
  aggregation_period: AggregationPeriod;
  period_start: Date;
  period_end: Date;
  dimensions?: Record<string, string>;
  metadata?: Record<string, unknown>;
  recorded_at?: Date;
}
