export interface RecordEdgeTelemetryDto {
  device_id: string;
  device_name?: string;
  metric_name: string;
  value: number;
  unit?: string;
  dimensions?: Record<string, string>;
  metadata?: Record<string, unknown>;
  timestamp?: Date;
}
