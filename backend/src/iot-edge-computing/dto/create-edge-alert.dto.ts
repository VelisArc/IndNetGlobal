import { AlertType, AlertSeverity } from '../entities';

export interface CreateEdgeAlertDto {
  device_id: string;
  device_name?: string;
  alert_type: AlertType;
  name: string;
  description?: string;
  severity: AlertSeverity;
  trigger_data?: Record<string, unknown>;
  thresholds?: Record<string, { min?: number; max?: number }>;
  metadata?: Record<string, unknown>;
}
