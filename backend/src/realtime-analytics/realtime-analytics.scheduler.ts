import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { StreamEntity, StreamStatus } from './entities/stream.entity';
import { EventPattern, PatternStatus } from './entities/event-pattern.entity';
import { RealtimeMetric, MetricStatus } from './entities/realtime-metric.entity';
import { RealtimeAlert, RealtimeAlertStatus } from './entities/realtime-alert.entity';
import { StreamProcessingService } from './services/stream-processing.service';
import { ComplexEventProcessingService } from './services/complex-event-processing.service';
import { AlertingService } from './services/alerting.service';
import { AnomalyDetectionService } from './services/anomaly-detection.service';

@Injectable()
export class RealtimeAnalyticsScheduler {
  private readonly logger = new Logger(RealtimeAnalyticsScheduler.name);

  constructor(
    @InjectRepository(StreamEntity)
    private readonly streamRepo: Repository<StreamEntity>,
    @InjectRepository(EventPattern)
    private readonly patternRepo: Repository<EventPattern>,
    @InjectRepository(RealtimeMetric)
    private readonly metricRepo: Repository<RealtimeMetric>,
    @InjectRepository(RealtimeAlert)
    private readonly alertRepo: Repository<RealtimeAlert>,
    private readonly streamService: StreamProcessingService,
    private readonly cepService: ComplexEventProcessingService,
    private readonly alertingService: AlertingService,
    private readonly anomalyService: AnomalyDetectionService,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async checkStreamHealth() {
    this.logger.debug('Checking stream health');

    const streams = await this.streamRepo.find({
      where: { status: StreamStatus.RUNNING },
    });

    for (const stream of streams) {
      try {
        const metrics = await this.streamService.getStreamMetrics(stream.id);
        if (!metrics) continue;

        if (metrics.errorRate > 0.1) {
          this.logger.warn(`Stream ${stream.id} has high error rate: ${metrics.errorRate}`);
        }

        if (metrics.backpressureRatio > 0.8) {
          this.logger.warn(`Stream ${stream.id} experiencing backpressure: ${metrics.backpressureRatio}`);
        }

        if (metrics.lastCheckpointAt) {
          const timeSinceCheckpoint = Date.now() - new Date(metrics.lastCheckpointAt).getTime();
          if (timeSinceCheckpoint > stream.checkpointIntervalMs * 5) {
            this.logger.warn(`Stream ${stream.id} checkpoint overdue`);
          }
        }
      } catch (error) {
        this.logger.error(`Health check failed for stream ${stream.id}:`, error);
      }
    }
  }

  @Cron(CronExpression.EVERY_5_MINUTES)
  async cleanupStaleMetrics() {
    this.logger.debug('Cleaning up stale metrics');

    const staleThreshold = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const result = await this.metricRepo
      .createQueryBuilder()
      .delete()
      .where('status = :status', { status: 'stale' })
      .andWhere('timestamp < :threshold', { threshold: staleThreshold })
      .execute();

    if (result.affected && result.affected > 0) {
      this.logger.log(`Cleaned up ${result.affected} stale metrics`);
    }
  }

  @Cron(CronExpression.EVERY_HOUR)
  async archiveOldMetrics() {
    this.logger.debug('Archiving old metrics');

    const archiveThreshold = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const result = await this.metricRepo
      .createQueryBuilder()
      .update()
      .set({ status: MetricStatus.ARCHIVED })
      .where('status = :status', { status: MetricStatus.ACTIVE })
      .andWhere('timestamp < :threshold', { threshold: archiveThreshold })
      .execute();

    if (result.affected && result.affected > 0) {
      this.logger.log(`Archived ${result.affected} old metrics`);
    }
  }

  @Cron(CronExpression.EVERY_6_HOURS)
  async retrainAnomalyModels() {
    this.logger.log('Retraining anomaly detection models');

    for (const config of this.anomalyService.getConfigs()) {
      if (!config.enabled) continue;

      try {
        await this.anomalyService.trainModel(config);
      } catch (error) {
        this.logger.error(`Failed to retrain model for ${config.id}:`, error);
      }
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async resolveStaleAlerts() {
    this.logger.log('Resolving stale alerts');

    const staleThreshold = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const staleAlerts = await this.alertRepo.find({
      where: {
        status: RealtimeAlertStatus.FIRING,
        startsAt: staleThreshold,
      },
    });

    for (const alert of staleAlerts) {
      if (alert.context?.autoResolveAfter) {
        const autoResolveAt = new Date(alert.startsAt!.getTime() + alert.context.autoResolveAfter);
        if (autoResolveAt < new Date()) {
          await this.alertRepo.update(alert.id, {
            status: RealtimeAlertStatus.RESOLVED,
            resolvedBy: 'system',
            resolvedAt: new Date(),
            resolutionNotes: 'Auto-resolved after timeout',
            endsAt: new Date(),
          });
          this.logger.log(`Auto-resolved stale alert ${alert.id}`);
        }
      }
    }
  }

  @Cron(CronExpression.EVERY_12_HOURS)
  async checkPatternPerformance() {
    this.logger.debug('Checking pattern performance');

    const patterns = await this.patternRepo.find({
      where: { status: PatternStatus.ACTIVE },
    });

    for (const pattern of patterns) {
      const metrics = await this.cepService.getPatternMetrics(pattern.id);
      if (!metrics) continue;

      if (metrics.falsePositives > metrics.truePositives * 2) {
        this.logger.warn(`Pattern ${pattern.id} has high false positive rate: ${metrics.falsePositives}/${metrics.truePositives}`);
      }

      if (metrics.avgLatencyMs > 5000) {
        this.logger.warn(`Pattern ${pattern.id} has high latency: ${metrics.avgLatencyMs}ms`);
      }
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_4AM)
  async cleanupOldAlerts() {
    this.logger.log('Cleaning up old alerts');

    const retentionDays = 90;
    const cutoffDate = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);

    const result = await this.alertRepo
      .createQueryBuilder()
      .delete()
      .where('createdAt < :cutoffDate', { cutoffDate })
      .andWhere('status IN (:...statuses)', { statuses: [RealtimeAlertStatus.RESOLVED, RealtimeAlertStatus.EXPIRED, RealtimeAlertStatus.SUPPRESSED] })
      .execute();

    this.logger.log(`Cleaned up ${result.affected || 0} old alerts`);
  }

  async getSchedulerStatus(): Promise<{
    streamsMonitored: number;
    patternsMonitored: number;
    metricsTracked: number;
    alertsActive: number;
    lastHealthCheck: Date;
    lastCleanup: Date;
    lastRetraining: Date;
    lastAlertResolution: Date;
  }> {
    const [streams, patterns, metrics, alerts] = await Promise.all([
      this.streamRepo.count({ where: { status: StreamStatus.RUNNING } }),
      this.patternRepo.count({ where: { status: PatternStatus.ACTIVE } }),
      this.metricRepo.count({ where: { status: MetricStatus.ACTIVE } }),
      this.alertRepo.count({ where: { status: RealtimeAlertStatus.FIRING } }),
    ]);

    return {
      streamsMonitored: streams,
      patternsMonitored: patterns,
      metricsTracked: metrics,
      alertsActive: alerts,
      lastHealthCheck: new Date(),
      lastCleanup: new Date(),
      lastRetraining: new Date(),
      lastAlertResolution: new Date(),
    };
  }
}