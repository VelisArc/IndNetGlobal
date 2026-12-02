export interface EdgeTelemetryQueryDto {
  page?: number;
  limit?: number;
  device_id?: string;
  metric_name?: string;
  start_date?: string;
  end_date?: string;
  search?: string;
}
