import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { StreamEntity, StreamStatus } from './entities/stream.entity';
import { EventPattern } from './entities/event-pattern.entity';
import { RealtimeMetric } from './entities/realtime-metric.entity';
import { MetricDataType } from './entities/realtime-metric.entity';
import { RealtimeAlert } from './entities/realtime-alert.entity';
import { DashboardWidget } from './entities/dashboard-widget.entity';
import { OrganizationEntity } from '../iam/entities/organization.entity';
import { StreamProcessingService } from './services/stream-processing.service';
import { ComplexEventProcessingService } from './services/complex-event-processing.service';
import { RealtimeDashboardService } from './services/realtime-dashboard.service';
import { AlertingService } from './services/alerting.service';
import { AnomalyDetectionService } from './services/anomaly-detection.service';

@Injectable()
export class RealtimeAnalyticsService implements OnModuleInit {
  private readonly logger = new Logger(RealtimeAnalyticsService.name);

  constructor(
    @InjectRepository(StreamEntity)
    private readonly streamRepo: Repository<StreamEntity>,
    @InjectRepository(EventPattern)
    private readonly patternRepo: Repository<EventPattern>,
    @InjectRepository(RealtimeMetric)
    private readonly metricRepo: Repository<RealtimeMetric>,
    @InjectRepository(RealtimeAlert)
    private readonly alertRepo: Repository<RealtimeAlert>,
    @InjectRepository(DashboardWidget)
    private readonly widgetRepo: Repository<DashboardWidget>,
    @InjectRepository(OrganizationEntity)
    private readonly orgRepo: Repository<OrganizationEntity>,
    private readonly streamService: StreamProcessingService,
    private readonly cepService: ComplexEventProcessingService,
    private readonly dashboardService: RealtimeDashboardService,
    private readonly alertingService: AlertingService,
    private readonly anomalyService: AnomalyDetectionService,
  ) {}

  async onModuleInit() {
    this.logger.log('RealtimeAnalyticsService initialized');
  }

  async processEvent(event: {
    organizationId: string;
    eventId: string;
    eventType: string;
    timestamp: Date;
    payload: Record<string, any>;
    metadata?: Record<string, any>;
  }): Promise<void> {
    await this.cepService.processEvent(event);

    for (const config of this.anomalyService.getConfigs()) {
      if (config.metricName === event.eventType && config.enabled) {
        const metric = this.metricRepo.create({
          organizationId: event.organizationId,
          name: event.eventType,
          metricType: MetricDataType.GAUGE,
          value: event.payload.value || 0,
          labels: { eventType: event.eventType, ...event.metadata } as Record<string, string>,
          timestamp: event.timestamp,
        });
        await this.metricRepo.save(metric);
        await this.anomalyService.detectAnomaly(metric);
      }
    }
  }

  async processEventBatch(events: any[]): Promise<void> {
    await this.cepService.processEventBatch(events);

    for (const event of events) {
      await this.processEvent(event);
    }
  }

  async ingestMetric(metric: Partial<RealtimeMetric>): Promise<void> {
    const realtimeMetric = this.metricRepo.create({
      ...metric,
      timestamp: metric.timestamp || new Date(),
    });
    await this.metricRepo.save(realtimeMetric);

    await this.anomalyService.detectAnomaly(realtimeMetric);
  }

  async ingestMetricsBatch(metrics: Partial<RealtimeMetric>[]): Promise<void> {
    const realtimeMetrics = metrics.map(m => this.metricRepo.create({
      ...m,
      timestamp: m.timestamp || new Date(),
    }));
    await this.metricRepo.save(realtimeMetrics);

    for (const metric of realtimeMetrics) {
      await this.anomalyService.detectAnomaly(metric);
    }
  }

  async getMetrics(
    organizationId: string,
    metricNames: string[],
    startDate: Date,
    endDate: Date,
    labels?: Record<string, string>,
  ): Promise<RealtimeMetric[]> {
    const queryBuilder = this.metricRepo
      .createQueryBuilder('m')
      .where('m.organizationId = :organizationId', { organizationId })
      .andWhere('m.name IN (:...metricNames)', { metricNames })
      .andWhere('m.timestamp >= :startDate', { startDate })
      .andWhere('m.timestamp <= :endDate', { endDate });

    if (labels) {
      for (const [key, value] of Object.entries(labels)) {
        queryBuilder.andWhere(`m.labels->>'${key}' = :${key}`, { [key]: value });
      }
    }

    return queryBuilder.orderBy('m.timestamp', 'ASC').getMany();
  }

  async getLatestMetrics(
    organizationId: string,
    metricNames: string[],
    labels?: Record<string, string>,
  ): Promise<RealtimeMetric[]> {
    const subQuery = this.metricRepo
      .createQueryBuilder('m')
      .select('m.name', 'name')
      .addSelect('m.labels', 'labels')
      .addSelect('MAX(m.timestamp)', 'maxTimestamp')
      .where('m.organizationId = :organizationId', { organizationId })
      .andWhere('m.name IN (:...metricNames)', { metricNames })
      .groupBy('m.name, m.labels');

    if (labels) {
      for (const [key, value] of Object.entries(labels)) {
        subQuery.andWhere(`m.labels->>'${key}' = :${key}`, { [key]: value });
      }
    }

    const latestTimestamps = await subQuery.getRawMany();

    const metrics: RealtimeMetric[] = [];
    for (const ts of latestTimestamps) {
      const metric = await this.metricRepo.findOne({
        where: {
          organizationId,
          name: ts.name,
          labels: ts.labels,
          timestamp: new Date(ts.maxTimestamp),
        },
      });
      if (metric) metrics.push(metric);
    }

    return metrics;
  }

  async getStreamProcessingStats(): Promise<{
    totalStreams: number;
    runningStreams: number;
    totalThroughput: number;
    avgLatency: number;
  }> {
    const [total, running] = await Promise.all([
      this.streamRepo.count(),
      this.streamRepo.count({ where: { status: StreamStatus.RUNNING } }),
    ]);

    const runningStreams = await this.streamRepo.find({ where: { status: StreamStatus.RUNNING } });
    let totalThroughput = 0;
    let totalLatency = 0;
    let count = 0;

    for (const stream of runningStreams) {
      if (stream.metrics) {
        totalThroughput += stream.metrics.throughputPerSecond || 0;
        totalLatency += stream.metrics.processingLatencyMs || 0;
        count++;
      }
    }

    return {
      totalStreams: total,
      runningStreams: running,
      totalThroughput,
      avgLatency: count > 0 ? totalLatency / count : 0,
    };
  }

  async getCEPStats(): Promise<any> {
    return this.cepService.getEngineStats();
  }

  async getAlertingStats(): Promise<any> {
    return this.alertingService.getEvaluationStats();
  }

  async getAnomalyStats(): Promise<any> {
    const configs = this.anomalyService.getConfigs();
    const models = this.anomalyService.getModels();
    return {
      totalConfigs: configs.length,
      enabledConfigs: configs.filter(c => c.enabled).length,
      trainedModels: models.filter(m => m.isActive).length,
    };
  }
}
