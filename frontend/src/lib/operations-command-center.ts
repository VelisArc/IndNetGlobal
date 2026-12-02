import { apiGet, apiPost, apiPut, apiDelete } from './api';

/* =====================================================================
   Operations Command Center API
   ===================================================================== */

export interface CommandCenterWidget {
  id: string;
  organization_id: string;
  name: string;
  widget_type: 'kpi' | 'chart' | 'list' | 'alerts';
  module?: string | null;
  config?: Record<string, any>;
  position?: { x: number; y: number; w: number; h: number };
  is_active: boolean;
  refresh_interval_seconds: number;
  created_by?: string | null;
  updated_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface CommandCenterWidgetListResponse {
  data: CommandCenterWidget[];
  total: number;
}

export interface OperationalAlert {
  id: string;
  organization_id: string;
  source_module?: string | null;
  source_id?: string | null;
  alert_type:
    | 'low_stock'
    | 'overdue_po'
    | 'expiring_contract'
    | 'sla_breach'
    | 'quality_failure'
    | 'payment_overdue'
    | 'delayed_shipment'
    | 'stockout_risk'
    | 'budget_threshold'
    | 'system';
  severity: 'low' | 'medium' | 'high' | 'critical';
  status: 'open' | 'acknowledged' | 'resolved' | 'dismissed';
  title: string;
  message: string;
  metadata?: Record<string, any>;
  notified_to?: string[];
  acknowledged_at?: string | null;
  acknowledged_by?: string | null;
  resolved_at?: string | null;
  resolved_by?: string | null;
  resolution_note?: string | null;
  created_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface OperationalAlertListResponse {
  data: OperationalAlert[];
  total: number;
}

export interface MetricSnapshot {
  id: string;
  organization_id: string;
  metric_name: string;
  module?: string | null;
  value: number;
  unit?: string | null;
  dimension?: Record<string, any>;
  granularity: 'hour' | 'day' | 'week' | 'month';
  recorded_at: string;
  created_at: string;
}

export interface MetricSnapshotListResponse {
  data: MetricSnapshot[];
  total: number;
}

export interface OperationsDashboard {
  widgets: CommandCenterWidget[];
  recent_alerts: OperationalAlert[];
  open_alert_count: number;
  critical_alert_count: number;
  latest_metrics: Array<{
    metric_name: string;
    recorded_at: string;
    value: string;
    module?: string | null;
    unit?: string | null;
  }>;
  generated_at: string;
}

export interface RefreshMetricsResult {
  recorded: number;
  skipped: number;
}

export async function occListWidgets(
  orgId: string,
  params?: { module?: string; is_active?: boolean; page?: number; limit?: number },
): Promise<CommandCenterWidgetListResponse> {
  const response = await apiGet(
    `/private/operations-command-center/widgets?orgId=${encodeURIComponent(orgId)}`,
    { params },
  );
  return response;
}

export async function occCreateWidget(
  orgId: string,
  data: {
    name: string;
    widget_type: 'kpi' | 'chart' | 'list' | 'alerts';
    module?: string;
    config?: Record<string, any>;
    position?: { x: number; y: number; w: number; h: number };
    is_active?: boolean;
    refresh_interval_seconds?: number;
  },
): Promise<CommandCenterWidget> {
  const response = await apiPost(
    `/private/operations-command-center/widgets?orgId=${encodeURIComponent(orgId)}`,
    data,
  );
  return response;
}

export async function occGetWidget(
  orgId: string,
  id: string,
): Promise<CommandCenterWidget> {
  const response = await apiGet(
    `/private/operations-command-center/widgets/${encodeURIComponent(id)}?orgId=${encodeURIComponent(orgId)}`,
  );
  return response;
}

export async function occUpdateWidget(
  orgId: string,
  id: string,
  data: Partial<CommandCenterWidget>,
): Promise<CommandCenterWidget> {
  const response = await apiPut(
    `/private/operations-command-center/widgets/${encodeURIComponent(id)}?orgId=${encodeURIComponent(orgId)}`,
    data,
  );
  return response;
}

export async function occDeleteWidget(
  orgId: string,
  id: string,
): Promise<{ success: boolean }> {
  const response = await apiDelete(
    `/private/operations-command-center/widgets/${encodeURIComponent(id)}?orgId=${encodeURIComponent(orgId)}`,
  );
  return response;
}

export async function occListAlerts(
  orgId: string,
  params?: {
    source_module?: string;
    alert_type?: string;
    severity?: string;
    status?: string;
    page?: number;
    limit?: number;
  },
): Promise<OperationalAlertListResponse> {
  const response = await apiGet(
    `/private/operations-command-center/alerts?orgId=${encodeURIComponent(orgId)}`,
    { params },
  );
  return response;
}

export async function occCreateAlert(
  orgId: string,
  data: {
    title: string;
    message: string;
    alert_type: string;
    severity: string;
    status?: string;
    source_module?: string;
    source_id?: string;
    metadata?: Record<string, any>;
    notified_to?: string[];
  },
): Promise<OperationalAlert> {
  const response = await apiPost(
    `/private/operations-command-center/alerts?orgId=${encodeURIComponent(orgId)}`,
    data,
  );
  return response;
}

export async function occAcknowledgeAlert(
  orgId: string,
  id: string,
): Promise<OperationalAlert> {
  const response = await apiPost(
    `/private/operations-command-center/alerts/${encodeURIComponent(id)}/acknowledge?orgId=${encodeURIComponent(orgId)}`,
    {},
  );
  return response;
}

export async function occResolveAlert(
  orgId: string,
  id: string,
  data: { note?: string },
): Promise<OperationalAlert> {
  const response = await apiPost(
    `/private/operations-command-center/alerts/${encodeURIComponent(id)}/resolve?orgId=${encodeURIComponent(orgId)}`,
    data,
  );
  return response;
}

export async function occRecordMetric(
  orgId: string,
  data: {
    metric_name: string;
    value: number;
    unit?: string;
    module?: string;
    dimension?: Record<string, any>;
    granularity?: 'hour' | 'day' | 'week' | 'month';
    recorded_at?: string;
  },
): Promise<MetricSnapshot> {
  const response = await apiPost(
    `/private/operations-command-center/metrics?orgId=${encodeURIComponent(orgId)}`,
    data,
  );
  return response;
}

export async function occListMetrics(
  orgId: string,
  params?: {
    metric_name?: string;
    module?: string;
    granularity?: string;
    from?: string;
    to?: string;
    page?: number;
    limit?: number;
  },
): Promise<MetricSnapshotListResponse> {
  const response = await apiGet(
    `/private/operations-command-center/metrics?orgId=${encodeURIComponent(orgId)}`,
    { params },
  );
  return response;
}

export async function occGetDashboard(
  orgId: string,
): Promise<OperationsDashboard> {
  const response = await apiGet(
    `/private/operations-command-center/dashboard?orgId=${encodeURIComponent(orgId)}`,
  );
  return response;
}

export async function occRefreshMetrics(
  orgId: string,
): Promise<RefreshMetricsResult> {
  const response = await apiPost(
    `/private/operations-command-center/refresh-metrics?orgId=${encodeURIComponent(orgId)}`,
    {},
  );
  return response;
}
