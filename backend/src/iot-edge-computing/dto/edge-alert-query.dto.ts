import { AlertStatus, AlertSeverity, AlertType } from '../entities';

export interface EdgeAlertQueryDto {
  page?: number;
  limit?: number;
  status?: AlertStatus;
  severity?: AlertSeverity;
  alert_type?: AlertType;
  device_id?: string;
  search?: string;
  acknowledged?: boolean;
}
