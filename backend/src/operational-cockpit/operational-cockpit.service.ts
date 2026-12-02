import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, LessThan, MoreThan, Brackets } from 'typeorm';
import { Cron, Interval } from '@nestjs/schedule';
import {
  OperationalMetric,
  MetricType,
  Aggregation,
  TimeWindow,
} from './entities/operational-metric.entity';
import { OperationalSnapshot } from './entities/operational-snapshot.entity';
import { ModuleHealth, ModuleStatus } from './entities/module-health.entity';
import { AlertRule, AlertCondition } from './entities/alert-rule.entity';
import { Alert, AlertSeverity, AlertStatus } from './entities/alert.entity';
import { DashboardWidget, WidgetType } from './entities/dashboard-widget.entity';

export interface CockpitOverview {
  organization_id: string;
  generated_at: string;
  modules: Array<{
    name: string;
    status: ModuleStatus;
    response_time_ms: number | null;
    error_rate: number | null;
    last_check: Date | null;
  }>;
  kpis: Array<{
    metric_id: string;
    name: string;
    module: string;
    current_value: number | null;
    unit: string;
    target_value: number | null;
    status: 'on-track' | 'at-risk' | 'off-track' | 'unknown';
  }>;
  open_alerts: number;
  critical_alerts: number;
  recent_alerts: Array<{
    id: string;
    severity: AlertSeverity;
    title: string;
    status: AlertStatus;
    triggered_at: Date;
  }>;
}

@Injectable()
export class OperationalCockpitService {
  private readonly logger = new Logger(OperationalCockpitService.name);

  constructor(
    @InjectRepository(OperationalMetric)
    private readonly metricRepo: Repository<OperationalMetric>,
    @InjectRepository(OperationalSnapshot)
    private readonly snapshotRepo: Repository<OperationalSnapshot>,
    @InjectRepository(ModuleHealth)
    private readonly healthRepo: Repository<ModuleHealth>,
    @InjectRepository(AlertRule)
    private readonly alertRuleRepo: Repository<AlertRule>,
    @InjectRepository(Alert)
    private readonly alertRepo: Repository<Alert>,
    @InjectRepository(DashboardWidget)
    private readonly widgetRepo: Repository<DashboardWidget>,
  ) {}

  // ========================================================================
  // Metric registry
  // ========================================================================

  async listMetrics(organizationId: string): Promise<OperationalMetric[]> {
    return this.metricRepo.find({
      where: { organization_id: organizationId, is_active: true },
      order: { module: 'ASC', name: 'ASC' },
    });
  }

  async getMetric(organizationId: string, metricId: string): Promise<OperationalMetric> {
    const metric = await this.metricRepo.findOne({
      where: { id: metricId, organization_id: organizationId },
    });
    if (!metric) throw new NotFoundException('Metric not found');
    return metric;
  }

  async createMetric(
    organizationId: string,
    data: Partial<OperationalMetric>,
  ): Promise<OperationalMetric> {
    const existing = await this.metricRepo.findOne({
      where: { organization_id: organizationId, name: data.name },
    });
    if (existing) {
      throw new ConflictException('A metric with this name already exists');
    }
    const metric = this.metricRepo.create({
      ...data,
      organization_id: organizationId,
      is_active: data.is_active ?? true,
    });
    return this.metricRepo.save(metric);
  }

  async updateMetric(
    organizationId: string,
    metricId: string,
    data: Partial<OperationalMetric>,
  ): Promise<OperationalMetric> {
    const metric = await this.getMetric(organizationId, metricId);
    Object.assign(metric, data);
    return this.metricRepo.save(metric);
  }

  async deleteMetric(organizationId: string, metricId: string): Promise<void> {
    const metric = await this.getMetric(organizationId, metricId);
    metric.is_active = false;
    await this.metricRepo.save(metric);
  }

  // ========================================================================
  // Snapshots (time-series values)
  // ========================================================================

  async recordSnapshot(
    metricId: string,
    organizationId: string,
    value: number,
    timestamp: Date,
    period: string,
    metadata?: Record<string, any>,
  ): Promise<OperationalSnapshot> {
    const metric = await this.metricRepo.findOne({
      where: { id: metricId, organization_id: organizationId },
    });
    if (!metric) throw new NotFoundException('Metric not found');
    const snapshot = this.snapshotRepo.create({
      metric_id: metricId,
      organization_id: organizationId,
      value,
      timestamp,
      period,
      metadata: metadata || null,
    });
    return this.snapshotRepo.save(snapshot);
  }

  async listSnapshots(
    organizationId: string,
    metricId: string,
    options?: { period?: string; from?: Date; to?: Date; limit?: number },
  ): Promise<OperationalSnapshot[]> {
    const where: any = {
      metric_id: metricId,
      organization_id: organizationId,
    };
    if (options?.period) where.period = options.period;
    if (options?.from || options?.to) {
      where.timestamp = {};
      if (options.from) where.timestamp = MoreThan(options.from);
      if (options.to) {
        if (!where.timestamp) where.timestamp = {};
        (where.timestamp as any).LessThan = options.to;
      }
    }
    return this.snapshotRepo.find({
      where,
      order: { timestamp: 'DESC' },
      take: options?.limit ?? 100,
    });
  }

  async getMetricLatest(
    organizationId: string,
    metricId: string,
  ): Promise<{ value: number | null; timestamp: Date | null; period: string | null }> {
    const snapshot = await this.snapshotRepo.findOne({
      where: { metric_id: metricId, organization_id: organizationId },
      order: { timestamp: 'DESC' },
    });
    if (!snapshot) return { value: null, timestamp: null, period: null };
    return {
      value: snapshot.value,
      timestamp: snapshot.timestamp,
      period: snapshot.period,
    };
  }

  // ========================================================================
  // Module health
  // ========================================================================

  async listModuleHealth(organizationId: string): Promise<ModuleHealth[]> {
    return this.healthRepo.find({
      where: { organization_id: organizationId },
      order: { module: 'ASC' },
    });
  }

  async recordModuleHealth(
    organizationId: string,
    module: string,
    status: ModuleStatus,
    data: {
      response_time_ms?: number;
      error_rate?: number;
      details?: Record<string, any>;
    },
  ): Promise<ModuleHealth> {
    let health = await this.healthRepo.findOne({
      where: { organization_id: organizationId, module },
    });
    if (!health) {
      health = this.healthRepo.create({
        organization_id: organizationId,
        module,
      });
    }
    health.status = status;
    health.response_time_ms = data.response_time_ms ?? null;
    health.error_rate = data.error_rate ?? null;
    health.last_check = new Date();
    health.details = data.details ?? null;
    return this.healthRepo.save(health);
  }

  async getModuleHealth(
    organizationId: string,
    module: string,
  ): Promise<ModuleHealth | null> {
    return this.healthRepo.findOne({
      where: { organization_id: organizationId, module },
    });
  }

  // ========================================================================
  // Alert rules
  // ========================================================================

  async listAlertRules(organizationId: string): Promise<AlertRule[]> {
    return this.alertRuleRepo.find({
      where: { organization_id: organizationId },
      order: { severity: 'ASC', name: 'ASC' },
    });
  }

  async createAlertRule(
    organizationId: string,
    data: Partial<AlertRule>,
  ): Promise<AlertRule> {
    const rule = this.alertRuleRepo.create({
      ...data,
      organization_id: organizationId,
      is_active: data.is_active ?? true,
      cooldown_minutes: data.cooldown_minutes ?? 60,
    });
    return this.alertRuleRepo.save(rule);
  }

  async updateAlertRule(
    organizationId: string,
    ruleId: string,
    data: Partial<AlertRule>,
  ): Promise<AlertRule> {
    const rule = await this.alertRuleRepo.findOne({
      where: { id: ruleId, organization_id: organizationId },
    });
    if (!rule) throw new NotFoundException('Alert rule not found');
    Object.assign(rule, data);
    return this.alertRuleRepo.save(rule);
  }

  async deleteAlertRule(organizationId: string, ruleId: string): Promise<void> {
    const rule = await this.alertRuleRepo.findOne({
      where: { id: ruleId, organization_id: organizationId },
    });
    if (!rule) throw new NotFoundException('Alert rule not found');
    await this.alertRuleRepo.remove(rule);
  }

  async acknowledgeAlert(
    organizationId: string,
    alertId: string,
    userId: string,
  ): Promise<Alert> {
    const alert = await this.alertRepo.findOne({
      where: { id: alertId, organization_id: organizationId },
    });
    if (!alert) throw new NotFoundException('Alert not found');
    alert.status = 'acknowledged';
    alert.acknowledged_by = userId;
    alert.acknowledged_at = new Date();
    return this.alertRepo.save(alert);
  }

  async resolveAlert(
    organizationId: string,
    alertId: string,
    userId: string,
  ): Promise<Alert> {
    const alert = await this.alertRepo.findOne({
      where: { id: alertId, organization_id: organizationId },
    });
    if (!alert) throw new NotFoundException('Alert not found');
    alert.status = 'resolved';
    alert.resolved_by = userId;
    alert.resolved_at = new Date();
    return this.alertRepo.save(alert);
  }

  async listAlerts(
    organizationId: string,
    options?: { status?: AlertStatus; severity?: AlertSeverity; limit?: number },
  ): Promise<Alert[]> {
    const where: any = { organization_id: organizationId };
    if (options?.status) where.status = options.status;
    if (options?.severity) where.severity = options.severity;
    return this.alertRepo.find({
      where,
      order: { triggered_at: 'DESC' },
      take: options?.limit ?? 50,
    });
  }

  // ========================================================================
  // Dashboard widgets
  // ========================================================================

  async listWidgets(organizationId: string): Promise<DashboardWidget[]> {
    return this.widgetRepo.find({
      where: { organization_id: organizationId, is_active: true },
      order: { dashboard_name: 'ASC', position_y: 'ASC', position_x: 'ASC' },
    });
  }

  async createWidget(
    organizationId: string,
    data: Partial<DashboardWidget>,
  ): Promise<DashboardWidget> {
    const widget = this.widgetRepo.create({
      ...data,
      organization_id: organizationId,
      is_active: data.is_active ?? true,
      position_x: data.position_x ?? 0,
      position_y: data.position_y ?? 0,
      width: data.width ?? 2,
      height: data.height ?? 2,
    });
    return this.widgetRepo.save(widget);
  }

  async updateWidget(
    organizationId: string,
    widgetId: string,
    data: Partial<DashboardWidget>,
  ): Promise<DashboardWidget> {
    const widget = await this.widgetRepo.findOne({
      where: { id: widgetId, organization_id: organizationId },
    });
    if (!widget) throw new NotFoundException('Widget not found');
    Object.assign(widget, data);
    return this.widgetRepo.save(widget);
  }

  async deleteWidget(organizationId: string, widgetId: string): Promise<void> {
    const widget = await this.widgetRepo.findOne({
      where: { id: widgetId, organization_id: organizationId },
    });
    if (!widget) throw new NotFoundException('Widget not found');
    widget.is_active = false;
    await this.widgetRepo.save(widget);
  }

  // ========================================================================
  // Cockpit overview (cross-module aggregation)
  // ========================================================================

  async getCockpitOverview(organizationId: string): Promise<CockpitOverview> {
    const [health, metrics, rules, alerts] = await Promise.all([
      this.listModuleHealth(organizationId),
      this.listMetrics(organizationId),
      this.alertRuleRepo.find({ where: { organization_id: organizationId } }),
      this.listAlerts(organizationId, { status: 'open', limit: 20 }),
    ]);

    const kpis = await Promise.all(
      metrics.map(async (metric) => {
        const latest = await this.getMetricLatest(organizationId, metric.id);
        let status: CockpitOverview['kpis'][number]['status'] = 'unknown';
        if (latest.value !== null) {
          if (
            metric.critical_threshold !== null &&
            ((metric.metric_type === 'gauge' &&
              latest.value >= metric.critical_threshold) ||
              (metric.metric_type === 'counter' &&
                latest.value >= metric.critical_threshold))
          ) {
            status = 'off-track';
          } else if (
            metric.warning_threshold !== null &&
            latest.value >= metric.warning_threshold
          ) {
            status = 'at-risk';
          } else if (metric.target_value !== null && latest.value >= metric.target_value) {
            status = 'on-track';
          } else {
            status = 'on-track';
          }
        }
        return {
          metric_id: metric.id,
          name: metric.name,
          module: metric.module,
          current_value: latest.value,
          unit: metric.unit,
          target_value: metric.target_value,
          status,
        };
      }),
    );

    const openAlerts = alerts.filter((a) => a.status === 'open').length;
    const criticalAlerts = alerts.filter(
      (a) => a.status === 'open' && a.severity === 'critical',
    ).length;

    return {
      organization_id: organizationId,
      generated_at: new Date().toISOString(),
      modules: health.map((h) => ({
        name: h.module,
        status: h.status,
        response_time_ms: h.response_time_ms,
        error_rate: h.error_rate,
        last_check: h.last_check,
      })),
      kpis,
      open_alerts: openAlerts,
      critical_alerts: criticalAlerts,
      recent_alerts: alerts.slice(0, 10).map((a) => ({
        id: a.id,
        severity: a.severity,
        title: a.title,
        status: a.status,
        triggered_at: a.triggered_at,
      })),
    };
  }

  // ========================================================================
  // Scheduled maintenance
  // ========================================================================

  /** Every 5 minutes: evaluate active alert rules against latest snapshots. */
  @Cron('*/5 * * * *')
  async evaluateAlertRules(): Promise<void> {
    const rules = await this.alertRuleRepo.find({ where: { is_active: true } });
    const now = new Date();
    for (const rule of rules) {
      if (!rule.metric_id) continue;
      const orgId = rule.organization_id;
      const lastTriggered = rule.last_triggered
        ? new Date(rule.last_triggered).getTime()
        : 0;
      const cooldownMs = (rule.cooldown_minutes ?? 60) * 60 * 1000;
      if (now.getTime() - lastTriggered < cooldownMs) continue;

      const latest = await this.snapshotRepo.findOne({
        where: { metric_id: rule.metric_id, organization_id: orgId },
        order: { timestamp: 'DESC' },
      });
      if (!latest || latest.value === null) continue;

      let fired = false;
      const threshold = Number(rule.threshold_value);
      switch (rule.condition) {
        case 'gt':
          fired = latest.value > threshold;
          break;
        case 'gte':
          fired = latest.value >= threshold;
          break;
        case 'lt':
          fired = latest.value < threshold;
          break;
        case 'lte':
          fired = latest.value <= threshold;
          break;
        case 'eq':
          fired = latest.value === threshold;
          break;
      }

      if (fired) {
        await this.alertRepo.save(
          this.alertRepo.create({
            organization_id: orgId,
            rule_id: rule.id,
            metric_id: rule.metric_id,
            severity: rule.severity,
            title: `Alert: ${rule.name}`,
            message: `Metric "${rule.name}" value ${latest.value} ${rule.condition} threshold ${threshold}`,
            status: 'open',
            triggered_at: new Date(),
            context: { observed_value: latest.value, threshold },
          }),
        );
        rule.last_triggered = new Date();
        await this.alertRuleRepo.save(rule);
        this.logger.log(
          `Fired alert rule "${rule.name}" for org ${orgId}`,
        );
      }
    }
  }

  /** Every hour: prune snapshots older than 90 days to keep storage bounded. */
  @Interval(60 * 60 * 1000)
  async pruneSnapshots(): Promise<void> {
    const cutoff = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
    await this.snapshotRepo.delete({ timestamp: LessThan(cutoff) });
    this.logger.log('Pruned operational snapshots older than 90 days');
  }
}
