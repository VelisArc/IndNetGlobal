import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ProcessModel, ProcessModelStatus } from './entities/process-model.entity';
import { ProcessInstance, InstanceStatus } from './entities/process-instance.entity';
import { ProcessEvent } from './entities/process-event.entity';
import { ProcessVariant } from './entities/process-variant.entity';
import { ProcessMetric, MetricType, MetricAggregation, MetricGranularity } from './entities/process-metric.entity';
import { ProcessAlert, AlertType, AlertSeverity, AlertStatus } from './entities/process-alert.entity';
import { ProcessMiningService } from './process-mining.service';
import { ProcessDiscoveryService } from './services/process-discovery.service';
import { ProcessConformanceService } from './services/process-conformance.service';
import { ProcessAnalyticsService } from './services/process-analytics.service';

@Injectable()
export class ProcessMiningScheduler {
  private readonly logger = new Logger(ProcessMiningScheduler.name);

  constructor(
    @InjectRepository(ProcessModel)
    private readonly modelRepo: Repository<ProcessModel>,
    @InjectRepository(ProcessInstance)
    private readonly instanceRepo: Repository<ProcessInstance>,
    @InjectRepository(ProcessEvent)
    private readonly eventRepo: Repository<ProcessEvent>,
    @InjectRepository(ProcessVariant)
    private readonly variantRepo: Repository<ProcessVariant>,
    @InjectRepository(ProcessMetric)
    private readonly metricRepo: Repository<ProcessMetric>,
    @InjectRepository(ProcessAlert)
    private readonly alertRepo: Repository<ProcessAlert>,
    private readonly processMiningService: ProcessMiningService,
    private readonly discoveryService: ProcessDiscoveryService,
    private readonly conformanceService: ProcessConformanceService,
    private readonly analyticsService: ProcessAnalyticsService,
  ) {}

  @Cron(CronExpression.EVERY_HOUR)
  async refreshProcessMetrics() {
    this.logger.debug('Refreshing process metrics');

    const models = await this.modelRepo.find({ where: { status: ProcessModelStatus.ACTIVE } });

    for (const model of models) {
      try {
        await this.computeAndStoreMetrics(model);
      } catch (error) {
        this.logger.error(`Failed to compute metrics for model ${model.id}:`, error);
      }
    }
  }

  @Cron(CronExpression.EVERY_6_HOURS)
  async checkConformance() {
    this.logger.log('Running conformance checks');

    const models = await this.modelRepo.find({ where: { status: ProcessModelStatus.ACTIVE } });

    for (const model of models) {
      try {
        const result = await this.conformanceService.checkConformance({
          organizationId: model.organizationId,
          processModelId: model.id,
          algorithm: 'token_replay',
        });

        await this.createConformanceAlerts(model, result);
      } catch (error) {
        this.logger.error(`Failed conformance check for model ${model.id}:`, error);
      }
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async rediscoverProcesses() {
    this.logger.log('Running scheduled process rediscovery');

    const models = await this.modelRepo.find({ where: { status: ProcessModelStatus.ACTIVE } });

    for (const model of models) {
      try {
        const lastRediscovery = model.updatedAt?.getTime() || 0;
        const daysSinceRediscovery = (Date.now() - lastRediscovery) / (1000 * 60 * 60 * 24);

        if (daysSinceRediscovery >= 7) {
          this.logger.log(`Rediscovering process model ${model.id} (${model.name})`);
          
          const result = await this.discoveryService.discoverProcess({
            organizationId: model.organizationId,
            processModelId: model.id,
            algorithm: model.discoveryAlgorithm,
            parameters: model.discoveryParams as any,
          });

          await this.updateModelWithDiscovery(model, result);
        }
      } catch (error) {
        this.logger.error(`Failed rediscovery for model ${model.id}:`, error);
      }
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async analyzeVariants() {
    this.logger.log('Analyzing process variants');

    const models = await this.modelRepo.find({ where: { status: ProcessModelStatus.ACTIVE } });

    for (const model of models) {
      try {
        await this.updateVariantAnalysis(model);
      } catch (error) {
        this.logger.error(`Failed variant analysis for model ${model.id}:`, error);
      }
    }
  }

  @Cron(CronExpression.EVERY_12_HOURS)
  async detectAnomalies() {
    this.logger.debug('Detecting process anomalies');

    const models = await this.modelRepo.find({ where: { status: ProcessModelStatus.ACTIVE } });

    for (const model of models) {
      try {
        await this.detectProcessAnomalies(model);
      } catch (error) {
        this.logger.error(`Failed anomaly detection for model ${model.id}:`, error);
      }
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_4AM)
  async cleanupOldData() {
    this.logger.log('Cleaning up old process mining data');

    const retentionDays = 90;
    const cutoffDate = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);

    await this.eventRepo
      .createQueryBuilder()
      .delete()
      .where('createdAt < :cutoffDate', { cutoffDate })
      .execute();

    await this.metricRepo
      .createQueryBuilder()
      .delete()
      .where('timestamp < :cutoffDate', { cutoffDate })
      .execute();

    this.logger.log(`Cleaned up data older than ${retentionDays} days`);
  }

  private async computeAndStoreMetrics(model: ProcessModel): Promise<void> {
    const now = new Date();
    const hourAgo = new Date(now.getTime() - 60 * 60 * 1000);

    const instances = await this.instanceRepo.find({
      where: {
        organizationId: model.organizationId,
        processModelId: model.id,
        startTime: hourAgo,
      },
    });

    if (instances.length === 0) return;

    const completedInstances = instances.filter(i => i.status === InstanceStatus.COMPLETED && i.durationMs);
    const avgCycleTime = completedInstances.length > 0
      ? completedInstances.reduce((sum, i) => sum + (i.durationMs || 0), 0) / completedInstances.length
      : 0;

    const metrics: Partial<ProcessMetric>[] = [
      {
        organizationId: model.organizationId,
        processModelId: model.id,
        name: 'cases_per_hour',
        metricType: MetricType.TIME,
        granularity: MetricGranularity.HOURLY,
        aggregation: MetricAggregation.COUNT,
        value: instances.length,
        timestamp: now,
      },
      {
        organizationId: model.organizationId,
        processModelId: model.id,
        name: 'avg_cycle_time',
        metricType: MetricType.TIME,
        granularity: MetricGranularity.HOURLY,
        aggregation: MetricAggregation.AVG,
        value: avgCycleTime,
        timestamp: now,
      },
      {
        organizationId: model.organizationId,
        processModelId: model.id,
        name: 'throughput',
        metricType: MetricType.TIME,
        granularity: MetricGranularity.HOURLY,
        aggregation: MetricAggregation.COUNT,
        value: completedInstances.length,
        timestamp: now,
      },
      {
        organizationId: model.organizationId,
        processModelId: model.id,
        name: 'efficiency',
        metricType: MetricType.QUALITY,
        granularity: MetricGranularity.HOURLY,
        aggregation: MetricAggregation.AVG,
        value: instances.length > 0 ? completedInstances.length / instances.length : 0,
        timestamp: now,
      },
    ];

    await this.metricRepo.save(metrics);
  }

  private async createConformanceAlerts(model: ProcessModel, result: any): Promise<void> {
    for (const instanceResult of result.instanceResults) {
      if (!instanceResult.isConforming) {
        const criticalDeviations = instanceResult.deviations.filter(
          (d: any) => d.severity === 'critical' || d.severity === 'high'
        );

        if (criticalDeviations.length > 0) {
          const alert = this.alertRepo.create({
            organizationId: model.organizationId,
            processModelId: model.id,
            instanceId: instanceResult.instanceId,
            alertType: AlertType.CONFORMANCE,
            severity: criticalDeviations.some((d: any) => d.severity === 'critical') 
              ? AlertSeverity.CRITICAL 
              : AlertSeverity.HIGH,
            status: AlertStatus.OPEN,
            title: `Conformance violation in case ${instanceResult.caseId}`,
            description: `Case ${instanceResult.caseId} has ${criticalDeviations.length} critical/high severity deviations`,
            details: {
              fitness: instanceResult.fitness,
              precision: instanceResult.precision,
              deviations: criticalDeviations,
            },
            metricValue: instanceResult.fitness,
            thresholdValue: 0.9,
            deviation: 0.9 - instanceResult.fitness,
          });

          await this.alertRepo.save(alert);
        }
      }
    }
  }

  private async updateModelWithDiscovery(model: ProcessModel, result: any): Promise<void> {
    model.modelData = result.modelData;
    model.statistics = result.statistics as any;
    model.fitness = result.quality.fitness;
    model.precision = result.quality.precision;
    model.generalization = result.quality.generalization;
    model.simplicity = result.quality.simplicity;
    model.instanceCount = result.statistics.totalCases;
    model.eventCount = result.statistics.totalEvents;
    model.variantCount = result.statistics.totalVariants;
    model.version += 1;
    model.updatedAt = new Date();

    await this.modelRepo.save(model);
  }

  private async updateVariantAnalysis(model: ProcessModel): Promise<void> {
    const recentInstances = await this.instanceRepo.find({
      where: {
        organizationId: model.organizationId,
        processModelId: model.id,
        status: InstanceStatus.COMPLETED,
      },
      order: { endTime: 'DESC' },
      take: 1000,
    });

    if (recentInstances.length === 0) return;

    const caseIds = recentInstances.map(i => i.caseId);
    const events = await this.eventRepo.find({
      where: {
        organizationId: model.organizationId,
        caseId: caseIds[0] ? { $in: caseIds } as any : undefined,
      },
      order: { caseId: 'ASC', timestamp: 'ASC', sequenceNumber: 'ASC' },
    });

    if (events.length === 0) return;

    const result = await this.discoveryService.discoverFromEventLog(
      model.organizationId,
      events,
      model.discoveryAlgorithm,
      model.discoveryParams as any,
    );

    await this.variantRepo.delete({ processModelId: model.id });

    for (const variant of result.variants) {
      variant.processModelId = model.id;
      await this.variantRepo.save(variant);
    }
  }

  private async detectProcessAnomalies(model: ProcessModel): Promise<void> {
    const metrics = await this.metricRepo.find({
      where: {
        organizationId: model.organizationId,
        processModelId: model.id,
      },
      order: { timestamp: 'DESC' },
      take: 100,
    });

    if (metrics.length < 10) return;

    const metricGroups = new Map<string, ProcessMetric[]>();
    for (const metric of metrics) {
      const key = metric.name;
      if (!metricGroups.has(key)) {
        metricGroups.set(key, []);
      }
      metricGroups.get(key)!.push(metric);
    }

    for (const [name, group] of metricGroups) {
      const values = group.map(m => m.value);
      const mean = values.reduce((a, b) => a + b, 0) / values.length;
      const std = Math.sqrt(values.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / values.length);

      const latest = group[0].value;
      const zScore = std > 0 ? Math.abs(latest - mean) / std : 0;

      if (zScore > 3) {
        const alert = this.alertRepo.create({
          organizationId: model.organizationId,
          processModelId: model.id,
          alertType: AlertType.ANOMALY,
          severity: zScore > 4 ? AlertSeverity.CRITICAL : AlertSeverity.HIGH,
          status: AlertStatus.OPEN,
          title: `Anomaly detected in ${name}`,
          description: `Metric ${name} has anomalous value ${latest.toFixed(2)} (z-score: ${zScore.toFixed(2)})`,
          details: {
            metric: name,
            value: latest,
            mean,
            std,
            zScore,
          },
          metricValue: latest,
          thresholdValue: mean + 3 * std,
          deviation: zScore,
        });

        await this.alertRepo.save(alert);
      }
    }
  }

  async getSchedulerStatus(): Promise<{
    modelsMonitored: number;
    lastMetricsRefresh: Date;
    lastConformanceCheck: Date;
    lastRediscovery: Date;
    lastVariantAnalysis: Date;
    lastAnomalyDetection: Date;
    lastCleanup: Date;
  }> {
    const models = await this.modelRepo.count({ where: { status: ProcessModelStatus.ACTIVE } });

    return {
      modelsMonitored: models,
      lastMetricsRefresh: new Date(),
      lastConformanceCheck: new Date(),
      lastRediscovery: new Date(),
      lastVariantAnalysis: new Date(),
      lastAnomalyDetection: new Date(),
      lastCleanup: new Date(),
    };
  }
}