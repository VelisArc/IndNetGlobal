import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, MoreThanOrEqual, LessThanOrEqual, Not, Raw } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import * as crypto from 'crypto';

import {
  DataSourceEntity,
  MetricEntity,
  MetricValueEntity,
  AlertRuleEntity,
  AlertEntity,
  DashboardEntity,
  DashboardWidgetEntity,
  DashboardShareEntity,
  ReportEntity,
  ReportExecutionEntity,
  QueryEntity,
  DataLineageEntity,
  AnomalyEntity,
  MLModelEntity,
  ExportEntity,
  DataSourceType,
  DataSourceStatus,
  MetricType,
  AggregationType,
  TimeGranularity,
  AlertSeverity,
  AlertStatus,
  AlertConditionType,
  AlertRuleStatus,
  DashboardStatus,
  WidgetType,
  SharePermission,
  ReportStatus,
  ReportExecutionStatus,
  QueryStatus,
  LineageType,
  AnomalyType,
  MLModelType,
  MLModelStatus,
  ExportFormat,
  ExportStatus,
} from '../entities/analytics.entity';

import { AuthService } from '../../auth/services/auth.service';
import { NotificationsService } from '../../notifications/notifications.service';

@Injectable()
export class RealtimeAnalyticsService {
  private readonly logger = new Logger(RealtimeAnalyticsService.name);

  constructor(
    @InjectRepository(DataSourceEntity)
    private readonly dataSourceRepository: Repository<DataSourceEntity>,

    @InjectRepository(MetricEntity)
    private readonly metricRepository: Repository<MetricEntity>,

    @InjectRepository(MetricValueEntity)
    private readonly metricValueRepository: Repository<MetricValueEntity>,

    @InjectRepository(AlertRuleEntity)
    private readonly alertRuleRepository: Repository<AlertRuleEntity>,

    @InjectRepository(AlertEntity)
    private readonly alertRepository: Repository<AlertEntity>,

    @InjectRepository(DashboardEntity)
    private readonly dashboardRepository: Repository<DashboardEntity>,

    @InjectRepository(DashboardWidgetEntity)
    private readonly widgetRepository: Repository<DashboardWidgetEntity>,

    @InjectRepository(DashboardShareEntity)
    private readonly shareRepository: Repository<DashboardShareEntity>,

    @InjectRepository(ReportEntity)
    private readonly reportRepository: Repository<ReportEntity>,

    @InjectRepository(ReportExecutionEntity)
    private readonly reportExecutionRepository: Repository<ReportExecutionEntity>,

    @InjectRepository(QueryEntity)
    private readonly queryRepository: Repository<QueryEntity>,

    @InjectRepository(DataLineageEntity)
    private readonly lineageRepository: Repository<DataLineageEntity>,

    @InjectRepository(AnomalyEntity)
    private readonly anomalyRepository: Repository<AnomalyEntity>,

    @InjectRepository(MLModelEntity)
    private readonly mlModelRepository: Repository<MLModelEntity>,

    @InjectRepository(ExportEntity)
    private readonly exportRepository: Repository<ExportEntity>,

    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    private readonly authService: AuthService,
    private readonly notificationsService: NotificationsService,
  ) {}

  // ==================== DATA SOURCE MANAGEMENT ====================

  async createDataSource(
    organizationId: string,
    data: {
      name: string;
      description?: string;
      type: DataSourceType;
      configuration: Record<string, any>;
      credentials?: Record<string, any>;
      syncIntervalMinutes?: number;
    },
    userId: string,
  ): Promise<DataSourceEntity> {
    const dataSource = this.dataSourceRepository.create({
      ...data,
      organizationId,
      status: DataSourceStatus.INACTIVE,
      syncIntervalMinutes: data.syncIntervalMinutes || 60,
      createdById: userId,
    });

    const saved = await this.dataSourceRepository.save(dataSource);

    this.eventEmitter.emit('analytics.datasource.created', {
      dataSourceId: saved.id,
      organizationId,
      userId,
    });

    return saved;
  }

  async getDataSource(id: string, organizationId: string): Promise<DataSourceEntity> {
    const dataSource = await this.dataSourceRepository.findOne({
      where: { id, organizationId },
      relations: ['metrics'],
    });

    if (!dataSource) {
      throw new NotFoundException(`Data source ${id} not found`);
    }

    return dataSource;
  }

  async getDataSources(organizationId: string, type?: DataSourceType, status?: DataSourceStatus): Promise<DataSourceEntity[]> {
    const qb = this.dataSourceRepository.createQueryBuilder('ds')
      .where('ds.organizationId = :organizationId', { organizationId });

    if (type) qb.andWhere('ds.type = :type', { type });
    if (status) qb.andWhere('ds.status = :status', { status });

    return qb.orderBy('ds.createdAt', 'DESC').getMany();
  }

  async updateDataSource(
    id: string,
    organizationId: string,
    data: Partial<DataSourceEntity>,
    userId: string,
  ): Promise<DataSourceEntity> {
    const dataSource = await this.getDataSource(id, organizationId);
    Object.assign(dataSource, data);
    return this.dataSourceRepository.save(dataSource);
  }

  async deleteDataSource(id: string, organizationId: string, userId: string): Promise<void> {
    const dataSource = await this.getDataSource(id, organizationId);
    await this.dataSourceRepository.remove(dataSource);

    this.eventEmitter.emit('analytics.datasource.deleted', {
      dataSourceId: id,
      organizationId,
      userId,
    });
  }

  async testDataSource(id: string, organizationId: string): Promise<{ success: boolean; message: string; schema?: any }> {
    const dataSource = await this.getDataSource(id, organizationId);

    // This would test the actual connection based on type
    // For now, return a mock success
    return {
      success: true,
      message: 'Connection successful',
      schema: { tables: [], columns: [] },
    };
  }

  async syncDataSource(id: string, organizationId: string): Promise<{ success: boolean; recordsSynced: number; errors: string[] }> {
    const dataSource = await this.getDataSource(id, organizationId);

    dataSource.status = DataSourceStatus.SYNCING;
    dataSource.lastSyncedAt = new Date();
    await this.dataSourceRepository.save(dataSource);

    try {
      // This would perform the actual sync based on data source type
      const result = await this.performDataSourceSync(dataSource);

      dataSource.status = DataSourceStatus.ACTIVE;
      dataSource.lastSyncResult = { recordsSynced: result.recordsSynced, timestamp: new Date() };
      dataSource.syncErrorCount = 0;
      dataSource.lastError = null;
      dataSource.nextSyncAt = new Date(Date.now() + dataSource.syncIntervalMinutes * 60 * 1000);
      await this.dataSourceRepository.save(dataSource);

      this.eventEmitter.emit('analytics.datasource.synced', {
        dataSourceId: id,
        organizationId,
        recordsSynced: result.recordsSynced,
      });

      return { success: true, recordsSynced: result.recordsSynced, errors: [] };
    } catch (error) {
      dataSource.status = DataSourceStatus.ERROR;
      dataSource.syncErrorCount += 1;
      dataSource.lastError = error.message;
      await this.dataSourceRepository.save(dataSource);

      return { success: false, recordsSynced: 0, errors: [error.message] };
    }
  }

  private async performDataSourceSync(dataSource: DataSourceEntity): Promise<{ recordsSynced: number }> {
    // This would implement actual sync logic based on data source type
    // For now, return mock result
    return { recordsSynced: 100 };
  }

  // ==================== METRIC MANAGEMENT ====================

  async createMetric(
    organizationId: string,
    data: {
      name: string;
      description?: string;
      type: MetricType;
      unit: string;
      dataSourceId?: string;
      definition?: Record<string, any>;
      query?: Record<string, any>;
      dimensions?: Record<string, any>;
    },
    userId: string,
  ): Promise<MetricEntity> {
    const metric = this.metricRepository.create({
      ...data,
      organizationId,
      isActive: true,
      isSystem: false,
    });

    const saved = await this.metricRepository.save(metric);

    this.eventEmitter.emit('analytics.metric.created', {
      metricId: saved.id,
      organizationId,
      userId,
    });

    return saved;
  }

  async getMetric(id: string, organizationId: string): Promise<MetricEntity> {
    const metric = await this.metricRepository.findOne({
      where: { id, organizationId },
      relations: ['dataSource', 'alertRules'],
    });

    if (!metric) {
      throw new NotFoundException(`Metric ${id} not found`);
    }

    return metric;
  }

  async getMetrics(organizationId: string, dataSourceId?: string, isActive?: boolean): Promise<MetricEntity[]> {
    const qb = this.metricRepository.createQueryBuilder('metric')
      .where('metric.organizationId = :organizationId', { organizationId });

    if (dataSourceId) qb.andWhere('metric.dataSourceId = :dataSourceId', { dataSourceId });
    if (isActive !== undefined) qb.andWhere('metric.isActive = :isActive', { isActive });

    return qb.orderBy('metric.name', 'ASC').getMany();
  }

  async updateMetric(
    id: string,
    organizationId: string,
    data: Partial<MetricEntity>,
    userId: string,
  ): Promise<MetricEntity> {
    const metric = await this.getMetric(id, organizationId);
    Object.assign(metric, data);
    return this.metricRepository.save(metric);
  }

  async deleteMetric(id: string, organizationId: string, userId: string): Promise<void> {
    const metric = await this.getMetric(id, organizationId);
    await this.metricRepository.remove(metric);

    this.eventEmitter.emit('analytics.metric.deleted', {
      metricId: id,
      organizationId,
      userId,
    });
  }

  // ==================== METRIC VALUES (TIME SERIES) ====================

  async ingestMetricValues(
    organizationId: string,
    values: Array<{
      metricId: string;
      value: number;
      timestamp: Date;
      dimensions?: Record<string, any>;
      granularity?: TimeGranularity;
    }>,
  ): Promise<{ inserted: number; errors: string[] }> {
    const errors: string[] = [];
    let inserted = 0;

    // Validate metrics exist
    const metricIds = [...new Set(values.map(v => v.metricId))];
    const metrics = await this.metricRepository.findByIds(metricIds);
    const validMetricIds = new Set(metrics.filter(m => m.organizationId === organizationId).map(m => m.id));

    const validValues = values.filter(v => validMetricIds.has(v.metricId));
    const invalidCount = values.length - validValues.length;
    if (invalidCount > 0) {
      errors.push(`${invalidCount} values rejected: invalid metric IDs`);
    }

    // Batch insert
    const batchSize = 1000;
    for (let i = 0; i < validValues.length; i += batchSize) {
      const batch = validValues.slice(i, i + batchSize);
      const entities = batch.map(v => this.metricValueRepository.create({
        ...v,
        organizationId,
        dimensionHash: v.dimensions ? this.hashDimensions(v.dimensions) : null,
      }));

      try {
        await this.metricValueRepository.insert(entities);
        inserted += entities.length;
      } catch (error) {
        errors.push(`Batch insert failed: ${error.message}`);
      }
    }

    // Trigger alert evaluation for affected metrics
    for (const metricId of validMetricIds) {
      this.eventEmitter.emit('analytics.metric.values.ingested', {
        metricId,
        organizationId,
        count: validValues.filter(v => v.metricId === metricId).length,
      });
    }

    return { inserted, errors };
  }

  async getMetricValues(
    metricId: string,
    organizationId: string,
    options: {
      startDate: Date;
      endDate: Date;
      granularity?: TimeGranularity;
      dimensions?: Record<string, any>;
      aggregation?: AggregationType;
      limit?: number;
    },
  ): Promise<MetricValueEntity[]> {
    const qb = this.metricValueRepository.createQueryBuilder('mv')
      .where('mv.metricId = :metricId', { metricId })
      .andWhere('mv.organizationId = :organizationId', { organizationId })
      .andWhere('mv.timestamp >= :startDate', { startDate: options.startDate })
      .andWhere('mv.timestamp <= :endDate', { endDate: options.endDate });

    if (options.granularity) {
      qb.andWhere('mv.granularity = :granularity', { granularity: options.granularity });
    }

    if (options.dimensions) {
      const dimHash = this.hashDimensions(options.dimensions);
      qb.andWhere('mv.dimensionHash = :dimHash', { dimHash: dimHash });
    }

    qb.orderBy('mv.timestamp', 'ASC');

    if (options.limit) {
      qb.limit(options.limit);
    }

    return qb.getMany();
  }

  async getAggregatedMetricValues(
    metricId: string,
    organizationId: string,
    options: {
      startDate: Date;
      endDate: Date;
      granularity: TimeGranularity;
      aggregation: AggregationType;
      dimensions?: Record<string, any>;
    },
  ): Promise<Array<{ timestamp: Date; value: number }>> {
    // This would use database-specific aggregation functions
    // For now, fetch raw values and aggregate in memory
    const values = await this.getMetricValues(metricId, organizationId, {
      startDate: options.startDate,
      endDate: options.endDate,
      granularity: options.granularity,
      dimensions: options.dimensions,
    });

    return this.aggregateValues(values, options.granularity, options.aggregation);
  }

  private aggregateValues(
    values: MetricValueEntity[],
    granularity: TimeGranularity,
    aggregation: AggregationType,
  ): Array<{ timestamp: Date; value: number }> {
    // Group by time bucket
    const buckets = new Map<string, number[]>();

    for (const v of values) {
      const bucketKey = this.getBucketKey(v.timestamp, granularity);
      if (!buckets.has(bucketKey)) {
        buckets.set(bucketKey, []);
      }
      buckets.get(bucketKey)!.push(Number(v.value));
    }

    // Aggregate each bucket
    const result: Array<{ timestamp: Date; value: number }> = [];
    for (const [bucketKey, bucketValues] of buckets) {
      const aggregated = this.applyAggregation(bucketValues, aggregation);
      result.push({
        timestamp: this.parseBucketKey(bucketKey, granularity),
        value: aggregated,
      });
    }

    return result.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
  }

  private getBucketKey(timestamp: Date, granularity: TimeGranularity): string {
    const date = new Date(timestamp);
    switch (granularity) {
      case TimeGranularity.SECOND:
        return date.toISOString().slice(0, 19);
      case TimeGranularity.MINUTE:
        return date.toISOString().slice(0, 16);
      case TimeGranularity.HOUR:
        return date.toISOString().slice(0, 13);
      case TimeGranularity.DAY:
        return date.toISOString().slice(0, 10);
      case TimeGranularity.WEEK:
        // Simplified week key
        return `${date.getFullYear()}-W${this.getWeekNumber(date)}`;
      case TimeGranularity.MONTH:
        return date.toISOString().slice(0, 7);
      case TimeGranularity.QUARTER:
        return `${date.getFullYear()}-Q${Math.floor(date.getMonth() / 3) + 1}`;
      case TimeGranularity.YEAR:
        return date.toISOString().slice(0, 4);
      default:
        return date.toISOString().slice(0, 16);
    }
  }

  private parseBucketKey(key: string, granularity: TimeGranularity): Date {
    // Simplified parsing
    return new Date(key);
  }

  private getWeekNumber(date: Date): number {
    const firstDayOfYear = new Date(date.getFullYear(), 0, 1);
    const pastDaysOfYear = (date.getTime() - firstDayOfYear.getTime()) / 86400000;
    return Math.ceil((pastDaysOfYear + firstDayOfYear.getDay() + 1) / 7);
  }

  private applyAggregation(values: number[], aggregation: AggregationType): number {
    if (values.length === 0) return 0;

    const sorted = [...values].sort((a, b) => a - b);

    switch (aggregation) {
      case AggregationType.SUM:
        return values.reduce((a, b) => a + b, 0);
      case AggregationType.AVG:
        return values.reduce((a, b) => a + b, 0) / values.length;
      case AggregationType.MIN:
        return sorted[0];
      case AggregationType.MAX:
        return sorted[sorted.length - 1];
      case AggregationType.COUNT:
        return values.length;
      case AggregationType.COUNT_DISTINCT:
        return new Set(values).size;
      case AggregationType.PERCENTILE_50:
        return sorted[Math.floor(sorted.length * 0.5)];
      case AggregationType.PERCENTILE_90:
        return sorted[Math.floor(sorted.length * 0.9)];
      case AggregationType.PERCENTILE_95:
        return sorted[Math.floor(sorted.length * 0.95)];
      case AggregationType.PERCENTILE_99:
        return sorted[Math.floor(sorted.length * 0.99)];
      case AggregationType.STDDEV:
        const mean = values.reduce((a, b) => a + b, 0) / values.length;
        return Math.sqrt(values.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / values.length);
      case AggregationType.VARIANCE:
        const mean2 = values.reduce((a, b) => a + b, 0) / values.length;
        return values.reduce((a, b) => a + Math.pow(b - mean2, 2), 0) / values.length;
      case AggregationType.FIRST:
        return values[0];
      case AggregationType.LAST:
        return values[values.length - 1];
      default:
        return values.reduce((a, b) => a + b, 0) / values.length;
    }
  }

  private hashDimensions(dimensions: Record<string, any>): string {
    const sorted = Object.keys(dimensions).sort().map(k => `${k}=${dimensions[k]}`).join('|');
    return crypto.createHash('md5').update(sorted).digest('hex');
  }

  // ==================== ALERT MANAGEMENT ====================

  async createAlertRule(
    organizationId: string,
    data: {
      name: string;
      description?: string;
      metricId: string;
      severity: AlertSeverity;
      conditionType: AlertConditionType;
      condition: Record<string, any>;
      evaluationWindowMinutes?: number;
      triggerThreshold?: number;
      notificationChannels?: Record<string, any>;
    },
    userId: string,
  ): Promise<AlertRuleEntity> {
    const metric = await this.metricRepository.findOne({
      where: { id: data.metricId, organizationId },
    });

    if (!metric) {
      throw new NotFoundException(`Metric ${data.metricId} not found`);
    }

    const rule = this.alertRuleRepository.create({
      ...data,
      organizationId,
      evaluationWindowMinutes: data.evaluationWindowMinutes || 1,
      triggerThreshold: data.triggerThreshold || 1,
      status: AlertRuleStatus.ACTIVE,
    });

    const saved = await this.alertRuleRepository.save(rule);

    this.eventEmitter.emit('analytics.alert.rule.created', {
      ruleId: saved.id,
      organizationId,
      userId,
    });

    return saved;
  }

  async getAlertRule(id: string, organizationId: string): Promise<AlertRuleEntity> {
    const rule = await this.alertRuleRepository.findOne({
      where: { id, organizationId },
      relations: ['metric', 'alerts'],
    });

    if (!rule) {
      throw new NotFoundException(`Alert rule ${id} not found`);
    }

    return rule;
  }

  async getAlertRules(organizationId: string, metricId?: string, status?: AlertRuleStatus): Promise<AlertRuleEntity[]> {
    const qb = this.alertRuleRepository.createQueryBuilder('rule')
      .where('rule.organizationId = :organizationId', { organizationId });

    if (metricId) qb.andWhere('rule.metricId = :metricId', { metricId });
    if (status) qb.andWhere('rule.status = :status', { status });

    return qb.orderBy('rule.createdAt', 'DESC').getMany();
  }

  async evaluateAlertRule(id: string, organizationId: string): Promise<AlertEntity | null> {
    const rule = await this.getAlertRule(id, organizationId);

    // Get recent metric values
    const endDate = new Date();
    const startDate = new Date(endDate.getTime() - rule.evaluationWindowMinutes * 60 * 1000);

    const values = await this.getMetricValues(rule.metricId, organizationId, {
      startDate,
      endDate,
      granularity: TimeGranularity.MINUTE,
    });

    if (values.length === 0) {
      // Check for missing data alert
      if (rule.conditionType === AlertConditionType.MISSING_DATA) {
        return this.createAlert(rule, organizationId, {
          title: `Missing data for ${rule.metric.name}`,
          message: `No data received for ${rule.evaluationWindowMinutes} minutes`,
          currentValue: 0,
          severity: rule.severity,
        });
      }
      return null;
    }

    // Evaluate condition
    const triggered = this.evaluateCondition(rule, values);

    if (triggered) {
      const latestValue = values[values.length - 1];
      return this.createAlert(rule, organizationId, {
        title: `Alert: ${rule.name}`,
        message: `Condition met for ${rule.metric.name}`,
        currentValue: Number(latestValue.value),
        thresholdValue: rule.condition.threshold,
        severity: rule.severity,
      });
    }

    return null;
  }

  private evaluateCondition(rule: AlertRuleEntity, values: MetricValueEntity[]): boolean {
    const latestValue = Number(values[values.length - 1].value);
    const condition = rule.condition;

    switch (rule.conditionType) {
      case AlertConditionType.THRESHOLD:
        const operator = condition.operator || '>';
        const threshold = condition.threshold;
        switch (operator) {
          case '>': return latestValue > threshold;
          case '>=': return latestValue >= threshold;
          case '<': return latestValue < threshold;
          case '<=': return latestValue <= threshold;
          case '==': return latestValue === threshold;
          case '!=': return latestValue !== threshold;
          default: return false;
        }

      case AlertConditionType.RATE_OF_CHANGE:
        if (values.length < 2) return false;
        const previousValue = Number(values[values.length - 2].value);
        const rateOfChange = (latestValue - previousValue) / previousValue;
        return Math.abs(rateOfChange) > condition.threshold;

      case AlertConditionType.ANOMALY:
        // Would use ML model for anomaly detection
        return false;

      default:
        return false;
    }
  }

  private async createAlert(
    rule: AlertRuleEntity,
    organizationId: string,
    data: {
      title: string;
      message?: string;
      currentValue: number;
      thresholdValue?: number;
      severity: AlertSeverity;
    },
  ): Promise<AlertEntity> {
    // Check if alert already exists for this rule
    const existingAlert = await this.alertRepository.findOne({
      where: {
        ruleId: rule.id,
        organizationId,
        status: In([AlertStatus.ACTIVE, AlertStatus.ACKNOWLEDGED]),
      },
    });

    if (existingAlert) {
      // Update existing alert
      existingAlert.currentValue = data.currentValue;
      existingAlert.thresholdValue = data.thresholdValue;
      existingAlert.context = { ...existingAlert.context, lastEvaluatedAt: new Date() };
      return this.alertRepository.save(existingAlert);
    }

    const alert = this.alertRepository.create({
      organizationId,
      ruleId: rule.id,
      metricId: rule.metricId,
      severity: data.severity,
      status: AlertStatus.ACTIVE,
      title: data.title,
      message: data.message,
      currentValue: data.currentValue,
      thresholdValue: data.thresholdValue,
      context: { evaluatedAt: new Date() },
    });

    const saved = await this.alertRepository.save(alert);

    // Update rule stats
    rule.triggerCount += 1;
    rule.lastTriggeredAt = new Date();
    await this.alertRuleRepository.save(rule);

    // Send notifications
    this.sendAlertNotifications(saved, rule);

    this.eventEmitter.emit('analytics.alert.triggered', {
      alertId: saved.id,
      ruleId: rule.id,
      organizationId,
    });

    return saved;
  }

  private async sendAlertNotifications(alert: AlertEntity, rule: AlertRuleEntity): Promise<void> {
    if (!rule.notificationChannels) return;

    // This would integrate with the notifications service
    this.logger.log(`Sending alert notifications for alert ${alert.id}`);
  }

  async getAlerts(
    organizationId: string,
    options: {
      status?: AlertStatus;
      severity?: AlertSeverity;
      ruleId?: string;
      metricId?: string;
      startDate?: Date;
      endDate?: Date;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: AlertEntity[]; total: number }> {
    const { status, severity, ruleId, metricId, startDate, endDate, page = 1, limit = 50 } = options;

    const qb = this.alertRepository.createQueryBuilder('alert')
      .where('alert.organizationId = :organizationId', { organizationId });

    if (status) qb.andWhere('alert.status = :status', { status });
    if (severity) qb.andWhere('alert.severity = :severity', { severity });
    if (ruleId) qb.andWhere('alert.ruleId = :ruleId', { ruleId });
    if (metricId) qb.andWhere('alert.metricId = :metricId', { metricId });
    if (startDate) qb.andWhere('alert.createdAt >= :startDate', { startDate });
    if (endDate) qb.andWhere('alert.createdAt <= :endDate', { endDate });

    qb.orderBy('alert.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [data, total] = await qb.getManyAndCount();

    return { data, total };
  }

  async acknowledgeAlert(id: string, organizationId: string, userId: string): Promise<AlertEntity> {
    const alert = await this.alertRepository.findOne({
      where: { id, organizationId },
    });

    if (!alert) {
      throw new NotFoundException(`Alert ${id} not found`);
    }

    alert.status = AlertStatus.ACKNOWLEDGED;
    alert.acknowledgedById = userId;
    alert.acknowledgedAt = new Date();

    return this.alertRepository.save(alert);
  }

  async resolveAlert(id: string, organizationId: string, userId: string, notes?: Record<string, any>): Promise<AlertEntity> {
    const alert = await this.alertRepository.findOne({
      where: { id, organizationId },
    });

    if (!alert) {
      throw new NotFoundException(`Alert ${id} not found`);
    }

    alert.status = AlertStatus.RESOLVED;
    alert.resolvedById = userId;
    alert.resolvedAt = new Date();
    alert.resolutionNotes = notes;

    return this.alertRepository.save(alert);
  }

  // ==================== DASHBOARD MANAGEMENT ====================

  async createDashboard(
    organizationId: string,
    data: {
      name: string;
      description?: string;
      layout: Record<string, any>;
      variables?: Record<string, any>;
      filters?: Record<string, any>;
    },
    userId: string,
  ): Promise<DashboardEntity> {
    const dashboard = this.dashboardRepository.create({
      ...data,
      organizationId,
      status: DashboardStatus.DRAFT,
      createdById: userId,
    });

    return this.dashboardRepository.save(dashboard);
  }

  async getDashboard(id: string, organizationId: string): Promise<DashboardEntity> {
    const dashboard = await this.dashboardRepository.findOne({
      where: { id, organizationId },
      relations: ['widgets', 'shares'],
    });

    if (!dashboard) {
      throw new NotFoundException(`Dashboard ${id} not found`);
    }

    return dashboard;
  }

  async getDashboards(organizationId: string, status?: DashboardStatus, userId?: string): Promise<DashboardEntity[]> {
    const qb = this.dashboardRepository.createQueryBuilder('dash')
      .where('dash.organizationId = :organizationId', { organizationId });

    if (status) qb.andWhere('dash.status = :status', { status });
    if (userId) qb.andWhere('dash.createdById = :userId', { userId });

    return qb
      .leftJoinAndSelect('dash.widgets', 'widgets')
      .orderBy('dash.updatedAt', 'DESC')
      .getMany();
  }

  async updateDashboard(
    id: string,
    organizationId: string,
    data: Partial<DashboardEntity>,
    userId: string,
  ): Promise<DashboardEntity> {
    const dashboard = await this.getDashboard(id, organizationId);
    Object.assign(dashboard, data, { updatedById: userId });
    return this.dashboardRepository.save(dashboard);
  }

  async deleteDashboard(id: string, organizationId: string, userId: string): Promise<void> {
    const dashboard = await this.getDashboard(id, organizationId);
    await this.dashboardRepository.remove(dashboard);
  }

  async publishDashboard(id: string, organizationId: string, userId: string): Promise<DashboardEntity> {
    const dashboard = await this.getDashboard(id, organizationId);
    dashboard.status = DashboardStatus.PUBLISHED;
    dashboard.updatedById = userId;
    return this.dashboardRepository.save(dashboard);
  }

  // ==================== WIDGET MANAGEMENT ====================

  async createWidget(
    dashboardId: string,
    organizationId: string,
    data: {
      title: string;
      type: WidgetType;
      configuration: Record<string, any>;
      query?: Record<string, any>;
      visualization?: Record<string, any>;
      order?: number;
      size?: Record<string, any>;
      position?: Record<string, any>;
    },
    userId: string,
  ): Promise<DashboardWidgetEntity> {
    const dashboard = await this.getDashboard(dashboardId, organizationId);

    const widget = this.widgetRepository.create({
      ...data,
      dashboardId,
      order: data.order || dashboard.widgets.length,
    });

    return this.widgetRepository.save(widget);
  }

  async getWidgets(dashboardId: string, organizationId: string): Promise<DashboardWidgetEntity[]> {
    return this.widgetRepository.find({
      where: { dashboardId },
      order: { order: 'ASC' },
    });
  }

  async updateWidget(
    id: string,
    dashboardId: string,
    organizationId: string,
    data: Partial<DashboardWidgetEntity>,
    userId: string,
  ): Promise<DashboardWidgetEntity> {
    const widget = await this.widgetRepository.findOne({
      where: { id, dashboardId },
    });

    if (!widget) {
      throw new NotFoundException(`Widget ${id} not found`);
    }

    Object.assign(widget, data);
    return this.widgetRepository.save(widget);
  }

  async deleteWidget(id: string, dashboardId: string, organizationId: string): Promise<void> {
    const widget = await this.widgetRepository.findOne({
      where: { id, dashboardId },
    });

    if (!widget) {
      throw new NotFoundException(`Widget ${id} not found`);
    }

    await this.widgetRepository.remove(widget);
  }

  // ==================== REPORT MANAGEMENT ====================

  async createReport(
    organizationId: string,
    data: {
      name: string;
      description?: string;
      definition: Record<string, any>;
      schedule?: string;
      scheduleConfig?: Record<string, any>;
    },
    userId: string,
  ): Promise<ReportEntity> {
    const report = this.reportRepository.create({
      ...data,
      organizationId,
      status: ReportStatus.DRAFT,
      createdById: userId,
    });

    return this.reportRepository.save(report);
  }

  async getReport(id: string, organizationId: string): Promise<ReportEntity> {
    const report = await this.reportRepository.findOne({
      where: { id, organizationId },
      relations: ['executions'],
    });

    if (!report) {
      throw new NotFoundException(`Report ${id} not found`);
    }

    return report;
  }

  async getReports(organizationId: string, status?: ReportStatus): Promise<ReportEntity[]> {
    const qb = this.reportRepository.createQueryBuilder('report')
      .where('report.organizationId = :organizationId', { organizationId });

    if (status) qb.andWhere('report.status = :status', { status });

    return qb.orderBy('report.updatedAt', 'DESC').getMany();
  }

  async generateReport(
    id: string,
    organizationId: string,
    parameters?: Record<string, any>,
    userId?: string,
  ): Promise<ReportExecutionEntity> {
    const report = await this.getReport(id, organizationId);

    const execution = this.reportExecutionRepository.create({
      reportId: id,
      organizationId,
      status: ReportExecutionStatus.PENDING,
      parameters,
    });

    const saved = await this.reportExecutionRepository.save(execution);

    // Execute report asynchronously
    this.executeReportAsync(saved.id, report, parameters);

    return saved;
  }

  private async executeReportAsync(
    executionId: string,
    report: ReportEntity,
    parameters?: Record<string, any>,
  ): Promise<void> {
    const execution = await this.reportExecutionRepository.findOne({
      where: { id: executionId },
    });

    if (!execution) return;

    execution.status = ReportExecutionStatus.RUNNING;
    execution.startedAt = new Date();
    await this.reportExecutionRepository.save(execution);

    try {
      // This would execute the report definition
      const result = await this.executeReportDefinition(report, parameters);

      execution.status = ReportExecutionStatus.COMPLETED;
      execution.result = result;
      execution.completedAt = new Date();
      execution.executionTimeMs = execution.completedAt.getTime() - execution.startedAt.getTime();

      report.generationCount += 1;
      report.lastGeneratedAt = new Date();
      if (report.schedule) {
        report.nextGenerationAt = this.calculateNextRun(report.schedule);
      }
      await this.reportRepository.save(report);

    } catch (error) {
      execution.status = ReportExecutionStatus.FAILED;
      execution.error = { message: error.message, stack: error.stack };
      execution.completedAt = new Date();

      report.failureCount += 1;
      await this.reportRepository.save(report);
    }

    await this.reportExecutionRepository.save(execution);
  }

  private async executeReportDefinition(
    report: ReportEntity,
    parameters?: Record<string, any>,
  ): Promise<Record<string, any>> {
    // This would execute the actual report query
    return { data: [], metadata: { generatedAt: new Date() } };
  }

  private calculateNextRun(schedule: string): Date {
    // Simplified - would use cron parser
    return new Date(Date.now() + 24 * 60 * 60 * 1000);
  }

  // ==================== QUERY EXECUTION ====================

  async executeQuery(
    organizationId: string,
    data: {
      name: string;
      query: string;
      parameters?: Record<string, any>;
    },
    userId: string,
  ): Promise<QueryEntity> {
    const queryEntity = this.queryRepository.create({
      ...data,
      organizationId,
      status: QueryStatus.PENDING,
      createdById: userId,
    });

    const saved = await this.queryRepository.save(queryEntity);

    // Execute query asynchronously
    this.executeQueryAsync(saved.id, data.query, data.parameters);

    return saved;
  }

  private async executeQueryAsync(
    queryId: string,
    query: string,
    parameters?: Record<string, any>,
  ): Promise<void> {
    const queryEntity = await this.queryRepository.findOne({
      where: { id: queryId },
    });

    if (!queryEntity) return;

    queryEntity.status = QueryStatus.RUNNING;
    queryEntity.startedAt = new Date();
    await this.queryRepository.save(queryEntity);

    try {
      // This would execute the actual query against the data source
      const result = await this.runQuery(query, parameters);

      queryEntity.status = QueryStatus.COMPLETED;
      queryEntity.result = result;
      queryEntity.completedAt = new Date();
      queryEntity.executionTimeMs = queryEntity.completedAt.getTime() - queryEntity.startedAt.getTime();
      queryEntity.rowsReturned = result.rows?.length || 0;

    } catch (error) {
      queryEntity.status = QueryStatus.FAILED;
      queryEntity.error = { message: error.message, stack: error.stack };
      queryEntity.completedAt = new Date();
    }

    await this.queryRepository.save(queryEntity);
  }

  private async runQuery(query: string, parameters?: Record<string, any>): Promise<Record<string, any>> {
    // This would execute the query
    return { rows: [], columns: [] };
  }

  async getQuery(id: string, organizationId: string): Promise<QueryEntity> {
    const query = await this.queryRepository.findOne({
      where: { id, organizationId },
    });

    if (!query) {
      throw new NotFoundException(`Query ${id} not found`);
    }

    return query;
  }

  async getQueries(organizationId: string, status?: QueryStatus, userId?: string): Promise<QueryEntity[]> {
    const qb = this.queryRepository.createQueryBuilder('q')
      .where('q.organizationId = :organizationId', { organizationId });

    if (status) qb.andWhere('q.status = :status', { status });
    if (userId) qb.andWhere('q.createdById = :userId', { userId });

    return qb.orderBy('q.createdAt', 'DESC').limit(100).getMany();
  }

  // ==================== DATA LINEAGE ====================

  async createLineage(
    organizationId: string,
    data: {
      sourceEntityId: string;
      sourceEntityType: string;
      targetEntityId: string;
      targetEntityType: string;
      type: LineageType;
      transformation?: Record<string, any>;
    },
  ): Promise<DataLineageEntity> {
    const lineage = this.lineageRepository.create({
      ...data,
      organizationId,
    });

    return this.lineageRepository.save(lineage);
  }

  async getLineage(
    organizationId: string,
    entityId: string,
    entityType: string,
    direction: 'upstream' | 'downstream' = 'upstream',
  ): Promise<DataLineageEntity[]> {
    if (direction === 'upstream') {
      return this.lineageRepository.find({
        where: {
          organizationId,
          targetEntityId: entityId,
          targetEntityType: entityType,
        },
      });
    } else {
      return this.lineageRepository.find({
        where: {
          organizationId,
          sourceEntityId: entityId,
          sourceEntityType: entityType,
        },
      });
    }
  }

  // ==================== ANOMALY DETECTION ====================

  async detectAnomalies(
    organizationId: string,
    metricId: string,
    options: {
      startDate: Date;
      endDate: Date;
      sensitivity?: number;
    },
  ): Promise<AnomalyEntity[]> {
    // This would run anomaly detection algorithms
    // For now, return empty array
    return [];
  }

  async getAnomalies(
    organizationId: string,
    metricId: string,
    startDate: Date,
    endDate: Date,
  ): Promise<AnomalyEntity[]> {
    return this.anomalyRepository.find({
      where: {
        organizationId,
        metricId,
        detectedAt: Between(startDate, endDate),
      },
      order: { detectedAt: 'DESC' },
    });
  }

  // ==================== ML MODELS ====================

  async createMLModel(
    organizationId: string,
    data: {
      name: string;
      description?: string;
      type: MLModelType;
      configuration?: Record<string, any>;
      trainingConfig?: Record<string, any>;
    },
    userId: string,
  ): Promise<MLModelEntity> {
    const model = this.mlModelRepository.create({
      ...data,
      organizationId,
      status: MLModelStatus.DRAFT,
      createdById: userId,
    });

    return this.mlModelRepository.save(model);
  }

  async trainMLModel(id: string, organizationId: string): Promise<MLModelEntity> {
    const model = await this.mlModelRepository.findOne({
      where: { id, organizationId },
    });

    if (!model) {
      throw new NotFoundException(`ML Model ${id} not found`);
    }

    model.status = MLModelStatus.TRAINING;
    await this.mlModelRepository.save(model);

    try {
      // This would train the actual model
      const metrics = await this.trainModel(model);

      model.status = MLModelStatus.TRAINED;
      model.metrics = metrics;
      model.trainedAt = new Date();
      model.version = `v${Date.now()}`;
      await this.mlModelRepository.save(model);

    } catch (error) {
      model.status = MLModelStatus.FAILED;
      await this.mlModelRepository.save(model);
      throw error;
    }

    return model;
  }

  private async trainModel(model: MLModelEntity): Promise<Record<string, any>> {
    // This would train the model
    return { accuracy: 0.95, loss: 0.05 };
  }

  // ==================== EXPORTS ====================

  async createExport(
    organizationId: string,
    data: {
      name: string;
      format: ExportFormat;
      query: Record<string, any>;
    },
    userId: string,
  ): Promise<ExportEntity> {
    const exportEntity = this.exportRepository.create({
      ...data,
      organizationId,
      status: ExportStatus.PENDING,
      createdById: userId,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
    });

    const saved = await this.exportRepository.save(exportEntity);

    // Execute export asynchronously
    this.executeExportAsync(saved.id, data.query, data.format);

    return saved;
  }

  private async executeExportAsync(
    exportId: string,
    query: Record<string, any>,
    format: ExportFormat,
  ): Promise<void> {
    const exportEntity = await this.exportRepository.findOne({
      where: { id: exportId },
    });

    if (!exportEntity) return;

    exportEntity.status = ExportStatus.RUNNING;
    await this.exportRepository.save(exportEntity);

    try {
      // This would execute the export
      const result = await this.runExport(query, format);

      exportEntity.status = ExportStatus.COMPLETED;
      exportEntity.result = result;
      exportEntity.fileUrl = result.fileUrl;
      exportEntity.rowsExported = result.rowsExported;
      exportEntity.fileSizeBytes = result.fileSizeBytes;
      exportEntity.executionTimeMs = result.executionTimeMs;

    } catch (error) {
      exportEntity.status = ExportStatus.FAILED;
      exportEntity.error = { message: error.message, stack: error.stack };
    }

    await this.exportRepository.save(exportEntity);
  }

  private async runExport(query: Record<string, any>, format: ExportFormat): Promise<Record<string, any>> {
    // This would run the export
    return { fileUrl: '', rowsExported: 0, fileSizeBytes: 0, executionTimeMs: 0 };
  }

  // ==================== SCHEDULED TASKS ====================

  @Cron(CronExpression.EVERY_MINUTE)
  async evaluateAlertRules(): Promise<void> {
    this.logger.debug('Evaluating alert rules...');

    const activeRules = await this.alertRuleRepository.find({
      where: { status: AlertRuleStatus.ACTIVE },
      relations: ['metric'],
    });

    for (const rule of activeRules) {
      try {
        await this.evaluateAlertRule(rule.id, rule.organizationId);
      } catch (error) {
        this.logger.error(`Failed to evaluate alert rule ${rule.id}: ${error.message}`);
        rule.status = AlertRuleStatus.ERROR;
        await this.alertRuleRepository.save(rule);
      }
    }
  }

  @Cron(CronExpression.EVERY_5_MINUTES)
  async syncActiveDataSources(): Promise<void> {
    this.logger.debug('Syncing active data sources...');

    const dataSources = await this.dataSourceRepository.find({
      where: {
        status: DataSourceStatus.ACTIVE,
        nextSyncAt: LessThanOrEqual(new Date()),
      },
    });

    for (const ds of dataSources) {
      try {
        await this.syncDataSource(ds.id, ds.organizationId);
      } catch (error) {
        this.logger.error(`Failed to sync data source ${ds.id}: ${error.message}`);
      }
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async cleanupOldData(): Promise<void> {
    this.logger.log('Running daily cleanup of old analytics data...');

    // Clean up old metric values (older than 1 year for minute granularity)
    const cutoffDate = new Date();
    cutoffDate.setFullYear(cutoffDate.getFullYear() - 1);

    await this.metricValueRepository
      .createQueryBuilder()
      .delete()
      .where('timestamp < :cutoffDate', { cutoffDate })
      .andWhere('granularity = :granularity', { granularity: TimeGranularity.MINUTE })
      .execute();

    // Clean up old query executions
    const queryCutoff = new Date();
    queryCutoff.setDate(queryCutoff.getDate() - 30);

    await this.queryRepository
      .createQueryBuilder()
      .delete()
      .where('createdAt < :cutoff', { cutoff: queryCutoff })
      .andWhere('status IN (:...statuses)', {
        statuses: [QueryStatus.COMPLETED, QueryStatus.FAILED, QueryStatus.CANCELLED],
      })
      .execute();

    // Clean up old exports
    await this.exportRepository
      .createQueryBuilder()
      .delete()
      .where('expiresAt < :now', { now: new Date() })
      .execute();

    this.logger.log('Daily cleanup completed');
  }
}