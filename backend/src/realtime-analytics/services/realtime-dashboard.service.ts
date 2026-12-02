import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DashboardWidget, WidgetType, WidgetStatus, RefreshInterval, WidgetQuery, DataSourceConfig } from '../entities/dashboard-widget.entity';
import { RealtimeMetric } from '../entities/realtime-metric.entity';
import { StreamEntity } from '../entities/stream.entity';
import { OrganizationEntity } from '../../iam/entities/organization.entity';

export interface Dashboard {
  id: string;
  organizationId: string;
  name: string;
  description?: string;
  widgets: DashboardWidget[];
  layout: DashboardLayout;
  tags?: string[];
  isDefault?: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface DashboardLayout {
  columns: number;
  rowHeight: number;
  margin: [number, number];
  breakpoints: Record<string, number>;
  cols: Record<string, number>;
}

export interface WidgetData {
  widgetId: string;
  data: any[];
  metadata: WidgetDataMetadata;
  lastUpdated: Date;
  nextUpdate: Date;
}

export interface WidgetDataMetadata {
  query: string;
  executionTimeMs: number;
  rowCount: number;
  columnCount: number;
  timeRange: { start: Date; end: Date };
  cacheHit: boolean;
}

export interface RealtimeDataPoint {
  timestamp: Date;
  value: number;
  labels?: Record<string, string>;
  metadata?: Record<string, any>;
}

export interface TimeSeriesData {
  metric: string;
  labels: Record<string, string>;
  points: RealtimeDataPoint[];
}

@Injectable()
export class RealtimeDashboardService implements OnModuleInit {
  private readonly logger = new Logger(RealtimeDashboardService.name);
  private dashboards: Map<string, Dashboard> = new Map();
  private widgetCache: Map<string, { data: WidgetData; expiresAt: Date }> = new Map();
  private subscriptions: Map<string, Set<string>> = new Map();

  constructor(
    @InjectRepository(DashboardWidget)
    private readonly widgetRepo: Repository<DashboardWidget>,
    @InjectRepository(RealtimeMetric)
    private readonly metricRepo: Repository<RealtimeMetric>,
    @InjectRepository(StreamEntity)
    private readonly streamRepo: Repository<StreamEntity>,
    @InjectRepository(OrganizationEntity)
    private readonly orgRepo: Repository<OrganizationEntity>,
  ) {}

  async onModuleInit() {
    this.startCacheCleanup();
    this.logger.log('RealtimeDashboardService initialized');
  }

  private startCacheCleanup() {
    setInterval(() => {
      const now = new Date();
      for (const [key, value] of this.widgetCache) {
        if (value.expiresAt < now) {
          this.widgetCache.delete(key);
        }
      }
    }, 60000);
  }

  async createDashboard(data: {
    organizationId: string;
    name: string;
    description?: string;
    layout?: Partial<DashboardLayout>;
    tags?: string[];
    isDefault?: boolean;
    createdBy?: string;
  }): Promise<Dashboard> {
    const dashboard: Dashboard = {
      id: `dashboard_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      organizationId: data.organizationId,
      name: data.name,
      description: data.description,
      widgets: [],
      layout: {
        columns: 12,
        rowHeight: 50,
        margin: [10, 10],
        breakpoints: { lg: 1200, md: 996, sm: 768, xs: 480, xxs: 0 },
        cols: { lg: 12, md: 10, sm: 6, xs: 4, xxs: 2 },
        ...data.layout,
      },
      tags: data.tags,
      isDefault: data.isDefault || false,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    this.dashboards.set(dashboard.id, dashboard);
    return dashboard;
  }

  async getDashboard(dashboardId: string): Promise<Dashboard | null> {
    return this.dashboards.get(dashboardId) || null;
  }

  async listDashboards(organizationId: string): Promise<Dashboard[]> {
    return Array.from(this.dashboards.values()).filter(d => d.organizationId === organizationId);
  }

  async updateDashboard(dashboardId: string, data: Partial<Dashboard>): Promise<Dashboard | null> {
    const dashboard = this.dashboards.get(dashboardId);
    if (!dashboard) return null;

    Object.assign(dashboard, data, { updatedAt: new Date() });
    return dashboard;
  }

  async deleteDashboard(dashboardId: string): Promise<void> {
    this.dashboards.delete(dashboardId);
  }

  async addWidgetToDashboard(dashboardId: string, widget: DashboardWidget): Promise<DashboardWidget> {
    const dashboard = this.dashboards.get(dashboardId);
    if (!dashboard) throw new Error('Dashboard not found');

    dashboard.widgets.push(widget);
    dashboard.updatedAt = new Date();

    return widget;
  }

  async removeWidgetFromDashboard(dashboardId: string, widgetId: string): Promise<void> {
    const dashboard = this.dashboards.get(dashboardId);
    if (!dashboard) return;

    dashboard.widgets = dashboard.widgets.filter(w => w.id !== widgetId);
    dashboard.updatedAt = new Date();
    this.widgetCache.delete(widgetId);
  }

  async updateWidgetLayout(dashboardId: string, widgetId: string, layout: any): Promise<void> {
    const dashboard = this.dashboards.get(dashboardId);
    if (!dashboard) return;

    const widget = dashboard.widgets.find(w => w.id === widgetId);
    if (widget) {
      Object.assign(widget.layout, layout);
      dashboard.updatedAt = new Date();
    }
  }

  async getWidgetData(widgetId: string, forceRefresh = false): Promise<WidgetData | null> {
    const cached = this.widgetCache.get(widgetId);
    if (cached && !forceRefresh && cached.expiresAt > new Date()) {
      return cached.data;
    }

    const widget = await this.findWidgetById(widgetId);
    if (!widget) return null;

    const data = await this.executeWidgetQuery(widget);
    const expiresAt = this.calculateExpiration(widget.refreshInterval);

    this.widgetCache.set(widgetId, { data, expiresAt });
    return data;
  }

  private async findWidgetById(widgetId: string): Promise<DashboardWidget | null> {
    for (const dashboard of this.dashboards.values()) {
      const widget = dashboard.widgets.find(w => w.id === widgetId);
      if (widget) return widget;
    }
    return this.widgetRepo.findOne({ where: { id: widgetId } });
  }

  private async executeWidgetQuery(widget: DashboardWidget): Promise<WidgetData> {
    const startTime = Date.now();
    let data: any[] = [];
    let metadata: WidgetDataMetadata = {
      query: '',
      executionTimeMs: 0,
      rowCount: 0,
      columnCount: 0,
      timeRange: { start: new Date(), end: new Date() },
      cacheHit: false,
    };

    try {
      if (widget.dataSource?.type === 'stream') {
        data = await this.queryStream(widget);
      } else if (widget.dataSource?.type === 'database') {
        data = await this.queryDatabase(widget);
      } else if (widget.dataSource?.type === 'api') {
        data = await this.queryAPI(widget);
      } else if ((widget.dataSource as any)?.type === 'metric') {
        data = await this.queryMetrics(widget);
      }

      data = this.applyTransformations(data, widget.transformations);

      metadata = {
        query: widget.query?.query || '',
        executionTimeMs: Date.now() - startTime,
        rowCount: data.length,
        columnCount: data.length > 0 ? Object.keys(data[0]).length : 0,
        timeRange: { start: new Date(Date.now() - 3600000), end: new Date() },
        cacheHit: false,
      };
    } catch (error) {
      this.logger.error(`Widget query failed for ${widget.id}:`, error);
      metadata.executionTimeMs = Date.now() - startTime;
    }

    return {
      widgetId: widget.id,
      data,
      metadata,
      lastUpdated: new Date(),
      nextUpdate: this.calculateExpiration(widget.refreshInterval),
    };
  }

  private async queryStream(widget: DashboardWidget): Promise<any[]> {
    const streamId = widget.dataSource?.streamId;
    if (!streamId) return [];

    const stream = await this.streamRepo.findOne({ where: { id: streamId } });
    if (!stream) return [];

    return [];
  }

  private async queryDatabase(widget: DashboardWidget): Promise<any[]> {
    if (!widget.query) return [];

    return [];
  }

  private async queryAPI(widget: DashboardWidget): Promise<any[]> {
    const endpoint = widget.dataSource?.endpoint;
    if (!endpoint) return [];

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: widget.query?.query, parameters: widget.query?.parameters }),
      });

      if (!response.ok) return [];
      return await response.json();
    } catch {
      return [];
    }
  }

  private async queryMetrics(widget: DashboardWidget): Promise<any[]> {
    if (!widget.query) return [];

    const metricName = widget.query.query;
    const timeRange = widget.query.timeRange || { type: 'relative', value: '1h' };
    const endTime = new Date();
    const startTime = this.parseTimeRange(timeRange, endTime);

    const metrics = await this.metricRepo
      .createQueryBuilder('m')
      .where('m.name = :name', { name: metricName })
      .andWhere('m.timestamp >= :startTime', { startTime })
      .andWhere('m.timestamp <= :endTime', { endTime })
      .orderBy('m.timestamp', 'ASC')
      .limit(widget.query?.limit || 1000)
      .getMany();

    return metrics.map(m => ({
      timestamp: m.timestamp,
      value: m.value,
      labels: m.labels,
      dimensions: m.dimensions,
    }));
  }

  private applyTransformations(data: any[], transformations?: any[]): any[] {
    if (!transformations || transformations.length === 0) return data;

    let result = [...data];
    const sortedTransformations = [...transformations].sort((a, b) => a.order - b.order);

    for (const transform of sortedTransformations) {
      result = this.applyTransformation(result, transform);
    }

    return result;
  }

  private applyTransformation(data: any[], transform: any): any[] {
    switch (transform.type) {
      case 'filter':
        return data.filter(row => this.evaluateFilter(row, transform.config));
      case 'map':
        return data.map(row => this.applyMap(row, transform.config));
      case 'groupBy':
        return this.groupBy(data, transform.config);
      case 'sort':
        return data.sort((a, b) => this.compareRows(a, b, transform.config));
      case 'limit':
        return data.slice(0, transform.config.limit);
      case 'calculate':
        return data.map(row => ({ ...row, [transform.config.field]: this.calculateValue(row, transform.config) }));
      default:
        return data;
    }
  }

  private evaluateFilter(row: any, config: any): boolean {
    const fieldValue = row[config.field];
    switch (config.operator) {
      case 'eq': return fieldValue === config.value;
      case 'neq': return fieldValue !== config.value;
      case 'gt': return fieldValue > config.value;
      case 'gte': return fieldValue >= config.value;
      case 'lt': return fieldValue < config.value;
      case 'lte': return fieldValue <= config.value;
      case 'in': return config.value.includes(fieldValue);
      case 'contains': return String(fieldValue).includes(String(config.value));
      default: return true;
    }
  }

  private applyMap(row: any, config: any): any {
    const result = { ...row };
    for (const [key, expression] of Object.entries(config.mappings || {})) {
      result[key] = this.evaluateExpression(row, expression as string);
    }
    return result;
  }

  private evaluateExpression(row: any, expression: string): any {
    try {
      return new Function('row', `return ${expression}`)(row);
    } catch {
      return null;
    }
  }

  private groupBy(data: any[], config: any): any[] {
    const groups = new Map<string, any[]>();
    for (const row of data) {
      const key = config.fields.map((f: string) => row[f]).join('|');
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(row);
    }

    const result: any[] = [];
    for (const [key, rows] of groups) {
      const agg: any = {};
      for (const field of config.fields) {
        agg[field] = rows[0][field];
      }
      for (const [aggField, aggConfig] of Object.entries(config.aggregations || {})) {
        agg[aggField] = this.aggregate(rows, aggConfig as any);
      }
      result.push(agg);
    }
    return result;
  }

  private aggregate(rows: any[], config: any): any {
    const values = rows.map(r => r[config.field]).filter(v => v !== null && v !== undefined);
    if (values.length === 0) return null;

    switch (config.function) {
      case 'sum': return values.reduce((a, b) => a + b, 0);
      case 'avg': return values.reduce((a, b) => a + b, 0) / values.length;
      case 'min': return Math.min(...values);
      case 'max': return Math.max(...values);
      case 'count': return values.length;
      default: return values[0];
    }
  }

  private compareRows(a: any, b: any, config: any): number {
    const field = config.field;
    const direction = config.direction === 'desc' ? -1 : 1;
    if (a[field] < b[field]) return -1 * direction;
    if (a[field] > b[field]) return 1 * direction;
    return 0;
  }

  private calculateValue(row: any, config: any): any {
    try {
      return new Function('row', `return ${config.expression}`)(row);
    } catch {
      return null;
    }
  }

  private parseTimeRange(timeRange: any, endTime: Date): Date {
    if (timeRange.type === 'absolute' && timeRange.start) {
      return new Date(timeRange.start);
    }
    if (timeRange.type === 'relative' && timeRange.value) {
      const match = timeRange.value.match(/^(\d+)([smhdw])$/);
      if (match) {
        const value = parseInt(match[1]);
        const unit = match[2];
        const ms = value * { s: 1000, m: 60000, h: 3600000, d: 86400000, w: 604800000 }[unit];
        return new Date(endTime.getTime() - ms);
      }
    }
    return new Date(endTime.getTime() - 3600000);
  }

  private calculateExpiration(refreshInterval: RefreshInterval): Date {
    const now = new Date();
    switch (refreshInterval) {
      case RefreshInterval.REALTIME: return new Date(now.getTime() + 1000);
      case RefreshInterval.SECONDS_5: return new Date(now.getTime() + 5000);
      case RefreshInterval.SECONDS_10: return new Date(now.getTime() + 10000);
      case RefreshInterval.SECONDS_30: return new Date(now.getTime() + 30000);
      case RefreshInterval.MINUTE_1: return new Date(now.getTime() + 60000);
      case RefreshInterval.MINUTE_5: return new Date(now.getTime() + 300000);
      case RefreshInterval.MINUTE_15: return new Date(now.getTime() + 900000);
      case RefreshInterval.HOUR_1: return new Date(now.getTime() + 3600000);
      case RefreshInterval.MANUAL: return new Date(now.getTime() + 86400000);
      default: return new Date(now.getTime() + 60000);
    }
  }

  async subscribeToWidget(widgetId: string, clientId: string): Promise<void> {
    if (!this.subscriptions.has(widgetId)) {
      this.subscriptions.set(widgetId, new Set());
    }
    this.subscriptions.get(widgetId)!.add(clientId);
  }

  async unsubscribeFromWidget(widgetId: string, clientId: string): Promise<void> {
    const clients = this.subscriptions.get(widgetId);
    if (clients) {
      clients.delete(clientId);
      if (clients.size === 0) {
        this.subscriptions.delete(widgetId);
      }
    }
  }

  async broadcastWidgetUpdate(widgetId: string, data: WidgetData): Promise<void> {
    const clients = this.subscriptions.get(widgetId);
    if (clients) {
      for (const clientId of clients) {
        this.logger.debug(`Broadcasting update to client ${clientId} for widget ${widgetId}`);
      }
    }
  }

  async getRealtimeMetrics(organizationId: string, metricNames: string[], timeRange: any): Promise<TimeSeriesData[]> {
    const endTime = new Date();
    const startTime = this.parseTimeRange(timeRange, endTime);

    const results: TimeSeriesData[] = [];

    for (const metricName of metricNames) {
      const metrics = await this.metricRepo
        .createQueryBuilder('m')
        .where('m.organizationId = :organizationId', { organizationId })
        .andWhere('m.name = :name', { name: metricName })
        .andWhere('m.timestamp >= :startTime', { startTime })
        .andWhere('m.timestamp <= :endTime', { endTime })
        .orderBy('m.timestamp', 'ASC')
        .getMany();

      const labelsMap = new Map<string, RealtimeDataPoint[]>();
      for (const metric of metrics) {
        const labelKey = JSON.stringify(metric.labels || {});
        if (!labelsMap.has(labelKey)) {
          labelsMap.set(labelKey, []);
        }
        labelsMap.get(labelKey)!.push({
          timestamp: metric.timestamp,
          value: metric.value,
          labels: metric.labels,
          metadata: metric.dimensions,
        });
      }

      for (const [labelKey, points] of labelsMap) {
        results.push({
          metric: metricName,
          labels: JSON.parse(labelKey),
          points,
        });
      }
    }

    return results;
  }
}
