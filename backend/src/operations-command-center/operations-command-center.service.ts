import {
  Injectable,
  Logger,
  NotFoundException,
  ConflictException,
  BadRequestException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  requireFields,
  requireString,
  requireNumber,
  requireEnum,
  optionalDate,
} from '../utils/validation.util';
import {
  CommandCenterWidget,
  WidgetType,
  WidgetModule,
  WIDGET_TYPE,
  WIDGET_MODULE,
} from './entities/command-center-widget.entity';
import {
  OperationalAlert,
  OperationalAlertSource,
  OperationalAlertType,
  OperationalAlertSeverity,
  OperationalAlertStatus,
  OPERATIONAL_ALERT_SOURCE,
  OPERATIONAL_ALERT_TYPE,
  OPERATIONAL_ALERT_SEVERITY,
  OPERATIONAL_ALERT_STATUS,
} from './entities/operational-alert.entity';
import {
  MetricSnapshot,
  MetricGranularity,
  METRIC_DIMENSION_GRANULARITY,
} from './entities/metric-snapshot.entity';

type Actor = { id?: string; user_id?: string; organization_id: string };

const WIDGET_FIELDS: Array<keyof CommandCenterWidget> = [
  'name',
  'widget_type',
  'module',
  'config',
  'position',
  'is_active',
  'refresh_interval_seconds',
];

@Injectable()
export class OperationsCommandCenterService {
  private readonly logger = new Logger(OperationsCommandCenterService.name);

  constructor(
    @InjectRepository(CommandCenterWidget)
    private readonly widgets: Repository<CommandCenterWidget>,
    @InjectRepository(OperationalAlert)
    private readonly alerts: Repository<OperationalAlert>,
    @InjectRepository(MetricSnapshot)
    private readonly snapshots: Repository<MetricSnapshot>,
    private readonly dataSource: DataSource,
    private readonly audit: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private async writeAudit(
    actor: Actor,
    action: string,
    resourceType: string,
    resourceId: string,
    metadata: Record<string, unknown> = {},
  ): Promise<void> {
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id || actor.user_id,
      action,
      resource_type: resourceType,
      resource_id: resourceId,
      metadata,
    }).catch((err) => this.logger.warn(`Audit write failed: ${err.message}`));
  }

  // ============================================================
  // Widgets
  // ============================================================

  async createWidget(orgId: string, data: any, actorId?: string): Promise<CommandCenterWidget> {
    requireFields(data, ['name', 'widget_type']);
    const name = requireString(data.name, 'name', { min: 1, max: 150 });
    const widgetType = requireEnum(data.widget_type, 'widget_type', WIDGET_TYPE);
    const module = data.module ? requireEnum(data.module, 'module', WIDGET_MODULE) : null;
    const refreshInterval = requireNumber(data.refresh_interval_seconds, 'refresh_interval_seconds', {
      min: 30,
      max: 86400,
    });

    const widget = this.widgets.create({
      ...data,
      organization_id: orgId,
      name,
      widget_type: widgetType,
      module,
      config: data.config || {},
      position: data.position || { x: 0, y: 0, w: 4, h: 3 },
      is_active: data.is_active !== false,
      refresh_interval_seconds: refreshInterval,
      created_by: actorId || null,
      updated_by: actorId || null,
    } as any);
    const saved = (await this.widgets.save(widget)) as unknown as CommandCenterWidget;

    await this.writeAudit(
      { id: actorId, organization_id: orgId },
      'command_center_widget.create',
      'command_center_widget',
      saved.id,
      { name: saved.name, widget_type: saved.widget_type },
    );
    return saved;
  }

  async listWidgets(orgId: string, params?: {
    module?: string;
    is_active?: boolean;
    page?: number;
    limit?: number;
  }): Promise<{ data: CommandCenterWidget[]; total: number }> {
    const page = Math.max(1, params?.page ?? 1);
    const limit = Math.min(100, Math.max(1, params?.limit ?? 50));
    const where: any = { organization_id: orgId };
    if (params?.module) where.module = params.module;
    if (params?.is_active !== undefined) where.is_active = params.is_active;
    const [data, total] = await this.widgets.findAndCount({
      where,
      order: { created_at: 'ASC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return { data, total };
  }

  async getWidget(orgId: string, id: string): Promise<CommandCenterWidget> {
    const widget = await this.widgets.findOne({
      where: { id, organization_id: orgId },
    });
    if (!widget) throw new NotFoundException('Dashboard widget not found');
    return widget;
  }

  async updateWidget(
    orgId: string,
    id: string,
    data: any,
    actorId?: string,
  ): Promise<CommandCenterWidget> {
    const widget = await this.getWidget(orgId, id);
    for (const key of WIDGET_FIELDS) {
      if (data[key] !== undefined) (widget as any)[key] = data[key];
    }
    if (data.widget_type !== undefined) {
      widget.widget_type = requireEnum(data.widget_type, 'widget_type', WIDGET_TYPE);
    }
    if (data.module !== undefined) {
      widget.module = data.module
        ? requireEnum(data.module, 'module', WIDGET_MODULE)
        : null;
    }
    widget.updated_by = actorId || null;
    widget.updated_at = new Date();
    const saved = await this.widgets.save(widget);

    await this.writeAudit(
      { id: actorId, organization_id: orgId },
      'command_center_widget.update',
      'command_center_widget',
      id,
    );
    return saved;
  }

  async deleteWidget(orgId: string, id: string, actorId?: string): Promise<void> {
    const widget = await this.getWidget(orgId, id);
    await this.widgets.remove(widget);
    await this.writeAudit(
      { id: actorId, organization_id: orgId },
      'command_center_widget.delete',
      'command_center_widget',
      id,
    );
  }

  // ============================================================
  // Operational Alerts
  // ============================================================

  async createAlert(orgId: string, data: any, actorId?: string): Promise<OperationalAlert> {
    requireFields(data, ['title', 'message', 'alert_type', 'severity']);
    const alertType = requireEnum(data.alert_type, 'alert_type', OPERATIONAL_ALERT_TYPE);
    const severity = requireEnum(data.severity, 'severity', OPERATIONAL_ALERT_SEVERITY);
    const status = requireEnum(
      data.status || 'open',
      'status',
      OPERATIONAL_ALERT_STATUS,
    );
    const sourceModule = data.source_module
      ? requireEnum(data.source_module, 'source_module', OPERATIONAL_ALERT_SOURCE)
      : null;

    const alert = this.alerts.create({
      ...data,
      organization_id: orgId,
      source_module: sourceModule,
      source_id: data.source_id || null,
      alert_type: alertType,
      severity,
      status,
      title: requireString(data.title, 'title', { min: 1, max: 200 }),
      message: requireString(data.message, 'message', { min: 1 }),
      metadata: data.metadata || {},
      notified_to: data.notified_to || [],
      created_by: actorId || null,
    } as any);
    const saved = (await this.alerts.save(alert)) as unknown as OperationalAlert;

    await this.writeAudit(
      { id: actorId, organization_id: orgId },
      'operational_alert.create',
      'operational_alert',
      saved.id,
      { alert_type: saved.alert_type, severity: saved.severity },
    );
    return saved;
  }

  async listAlerts(orgId: string, params?: {
    source_module?: string;
    alert_type?: string;
    severity?: string;
    status?: OperationalAlertStatus;
    page?: number;
    limit?: number;
  }): Promise<{ data: OperationalAlert[]; total: number }> {
    const page = Math.max(1, params?.page ?? 1);
    const limit = Math.min(100, Math.max(1, params?.limit ?? 50));
    const where: any = { organization_id: orgId };
    if (params?.source_module) where.source_module = params.source_module;
    if (params?.alert_type) where.alert_type = params.alert_type;
    if (params?.severity) where.severity = params.severity;
    if (params?.status) where.status = params.status;
    const [data, total] = await this.alerts.findAndCount({
      where,
      order: { created_at: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return { data, total };
  }

  async acknowledgeAlert(
    orgId: string,
    id: string,
    actorId?: string,
  ): Promise<OperationalAlert> {
    const alert = await this.alerts.findOne({
      where: { id, organization_id: orgId },
    });
    if (!alert) throw new NotFoundException('Operational alert not found');
    if (alert.status !== 'open') {
      throw new ConflictException('Only open alerts can be acknowledged');
    }
    alert.status = 'acknowledged';
    alert.acknowledged_at = new Date();
    alert.acknowledged_by = actorId || null;
    const saved = await this.alerts.save(alert);

    await this.writeAudit(
      { id: actorId, organization_id: orgId },
      'operational_alert.acknowledge',
      'operational_alert',
      id,
    );
    return saved;
  }

  async resolveAlert(
    orgId: string,
    id: string,
    actorId?: string,
    note?: string,
  ): Promise<OperationalAlert> {
    const alert = await this.alerts.findOne({
      where: { id, organization_id: orgId },
    });
    if (!alert) throw new NotFoundException('Operational alert not found');
    if (alert.status === 'resolved') return alert;
    alert.status = 'resolved';
    alert.resolved_at = new Date();
    alert.resolved_by = actorId || null;
    if (note) alert.resolution_note = note;
    const saved = await this.alerts.save(alert);

    await this.writeAudit(
      { id: actorId, organization_id: orgId },
      'operational_alert.resolve',
      'operational_alert',
      id,
      { note },
    );
    return saved;
  }

  // ============================================================
  // Metric Snapshots
  // ============================================================

  async recordMetricSnapshot(
    orgId: string,
    data: any,
    actorId?: string,
  ): Promise<MetricSnapshot> {
    requireFields(data, ['metric_name', 'value']);
    const metricName = requireString(data.metric_name, 'metric_name', {
      min: 1,
      max: 150,
    });
    const value = requireNumber(data.value, 'value');
    const unit = requireString(data.unit, 'unit', { max: 20 });
    const granularity = requireEnum(
      data.granularity || 'day',
      'granularity',
      METRIC_DIMENSION_GRANULARITY,
    );
    optionalDate(data.recorded_at, 'recorded_at');

    const snapshot = this.snapshots.create({
      ...data,
      organization_id: orgId,
      metric_name: metricName,
      module: data.module || null,
      value,
      unit,
      dimension: data.dimension || {},
      granularity,
      recorded_at: data.recorded_at || new Date(),
    } as any);
    const saved = (await this.snapshots.save(snapshot)) as unknown as MetricSnapshot;

    await this.writeAudit(
      { id: actorId, organization_id: orgId },
      'command_center_metric.record',
      'command_center_metric',
      saved.id,
      { metric_name: saved.metric_name, value: saved.value },
    );
    return saved;
  }

  async listMetricSnapshots(orgId: string, params?: {
    metric_name?: string;
    module?: string;
    granularity?: string;
    from?: string;
    to?: string;
    page?: number;
    limit?: number;
  }): Promise<{ data: MetricSnapshot[]; total: number }> {
    const page = Math.max(1, params?.page ?? 1);
    const limit = Math.min(200, Math.max(1, params?.limit ?? 50));
    const where: any = { organization_id: orgId };
    if (params?.metric_name) where.metric_name = params.metric_name;
    if (params?.module) where.module = params.module;
    if (params?.granularity) where.granularity = params.granularity;
    if (params?.from || params?.to) {
      where.recorded_at = {};
      if (params.from) where.recorded_at.$gte = new Date(params.from);
      if (params.to) where.recorded_at.$lte = new Date(params.to);
    }
    const [data, total] = await this.snapshots.findAndCount({
      where,
      order: { recorded_at: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return { data, total };
  }

  // ============================================================
  // Dashboard aggregation
  // ============================================================

  async getDashboardData(orgId: string): Promise<any> {
    const [widgets, recentAlerts, openAlertCount, criticalAlertCount] =
      await Promise.all([
        this.widgets.find({
          where: { organization_id: orgId, is_active: true },
          order: { created_at: 'ASC' },
        }),
        this.alerts.find({
          where: { organization_id: orgId },
          order: { created_at: 'DESC' },
          take: 20,
        }),
        this.alerts.count({ where: { organization_id: orgId, status: 'open' } }),
        this.alerts.count({
          where: { organization_id: orgId, status: 'open', severity: 'critical' },
        }),
      ]);

    const latestSnapshots = await this.snapshots
      .createQueryBuilder('s')
      .select('s.metric_name', 'metric_name')
      .addSelect('MAX(s.recorded_at)', 'recorded_at')
      .addSelect('MAX(s.value)', 'value')
      .addSelect('MAX(s.module)', 'module')
      .addSelect('MAX(s.unit)', 'unit')
      .where('s.organization_id = :orgId', { orgId })
      .groupBy('s.metric_name')
      .getRawMany();

    return {
      widgets,
      recent_alerts: recentAlerts,
      open_alert_count: openAlertCount,
      critical_alert_count: criticalAlertCount,
      latest_metrics: latestSnapshots,
      generated_at: new Date().toISOString(),
    };
  }

  // ============================================================
  // Cross-module metric refresh (cron-friendly, fault tolerant)
  // ============================================================

  async refreshModuleMetrics(orgId: string): Promise<{ recorded: number; skipped: number }> {
    const now = new Date();
    const tables: Array<{ table: string; metric: string; unit?: string }> = [
      { table: 'procurement_purchase_orders', metric: 'procurement.purchase_order.count', unit: 'orders' },
      { table: 'procurement_quotes', metric: 'procurement.quote.count', unit: 'quotes' },
      { table: 'contract_renewals', metric: 'contracts.renewal.count', unit: 'renewals' },
      { table: 'contract_expiry_alerts', metric: 'contracts.expiry_alert.count', unit: 'alerts' },
      { table: 'operational_alerts', metric: 'operations.alert.count', unit: 'alerts' },
      { table: 'command_center_widgets', metric: 'operations.widget.count', unit: 'widgets' },
      { table: 'command_center_metric_snapshots', metric: 'operations.metric_snapshot.count', unit: 'snapshots' },
    ];

    let recorded = 0;
    let skipped = 0;

    for (const { table, metric, unit } of tables) {
      try {
        const result = await this.dataSource.query(
          `SELECT COUNT(*) AS cnt FROM "${table}" WHERE organization_id = $1`,
          [orgId],
        );
        const count = Number((result[0] ?? { cnt: 0 }).cnt ?? 0);
        await this.snapshots.save(
          this.snapshots.create({
            organization_id: orgId,
            metric_name: metric,
            module: table.split('_')[0] || null,
            value: count,
            unit,
            dimension: { source_table: table },
            granularity: 'hour',
            recorded_at: now,
          } as any),
        );
        recorded++;
      } catch (err) {
        this.logger.debug(`Skipping metric ${metric} for table ${table}: ${(err as Error).message}`);
        skipped++;
      }
    }

    return { recorded, skipped };
  }
}
