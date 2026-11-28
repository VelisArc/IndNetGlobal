import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, LessThanOrEqual, MoreThanOrEqual, In } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  ModelMonitoringAlert,
  DriftDetectionResult,
  ModelMonitoringConfig,
  ModelPerformanceSnapshot,
  AlertSeverity,
  AlertType,
  AlertStatus,
  DriftDetectionMethod,
  DriftType,
} from '../entities/monitoring.entity';
import { AuditAction } from '../entities/audit-privacy.entity';
import { ModelRegistry, ModelStatus } from '../entities/model-registry.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { AuditService } from './audit.service';

export interface CreateAlertDto {
  modelId: string;
  deploymentId?: string;
  alertType: AlertType;
  severity: AlertSeverity;
  title: string;
  description: string;
  metrics?: Record<string, any>;
  thresholds?: Record<string, any>;
  currentValues?: Record<string, any>;
  baselineValues?: Record<string, any>;
  driftDetails?: Record<string, any>;
  affectedFeatures?: string[];
  affectedSegments?: Record<string, any>;
  recommendedActions?: string[];
  autoRemediationConfig?: Record<string, any>;
  tags?: string[];
}

export interface UpdateAlertDto {
  status?: AlertStatus;
  acknowledgedById?: string;
  resolvedById?: string;
  resolutionNotes?: string;
}

export interface DriftDetectionConfig {
  modelId: string;
  deploymentId?: string;
  driftType: DriftType;
  method: DriftDetectionMethod;
  featureName?: string;
  segmentKey?: string;
  segmentFilters?: Record<string, any>;
  threshold: number;
  referenceWindowStart: Date;
  referenceWindowEnd: Date;
  detectionWindowStart: Date;
  detectionWindowEnd: Date;
}

export interface MonitoringConfigDto {
  enabled?: boolean;
  dataDriftConfig?: Record<string, any>;
  conceptDriftConfig?: Record<string, any>;
  performanceConfig?: Record<string, any>;
  latencyConfig?: Record<string, any>;
  errorRateConfig?: Record<string, any>;
  throughputConfig?: Record<string, any>;
  resourceConfig?: Record<string, any>;
  alertingConfig?: Record<string, any>;
  notificationChannels?: Record<string, any>;
  checkIntervalSeconds?: number;
  baselineWindowSeconds?: number;
  detectionWindowSeconds?: number;
  minSampleSize?: number;
  customMetrics?: Record<string, any>;
}

@Injectable()
export class MonitoringService {
  constructor(
    @InjectRepository(ModelMonitoringAlert)
    private alertRepository: Repository<ModelMonitoringAlert>,
    @InjectRepository(DriftDetectionResult)
    private driftRepository: Repository<DriftDetectionResult>,
    @InjectRepository(ModelMonitoringConfig)
    private configRepository: Repository<ModelMonitoringConfig>,
    @InjectRepository(ModelPerformanceSnapshot)
    private snapshotRepository: Repository<ModelPerformanceSnapshot>,
    @InjectRepository(ModelRegistry)
    private modelRepository: Repository<ModelRegistry>,
    @InjectRepository(Organization)
    private organizationRepository: Repository<Organization>,
    private eventEmitter: EventEmitter2,
    private auditService: AuditService,
  ) {}

  async createAlert(
    organizationId: string,
    dto: CreateAlertDto,
  ): Promise<ModelMonitoringAlert> {
    const model = await this.modelRepository.findOne({
      where: { id: dto.modelId, organizationId },
    });

    if (!model) {
      throw new NotFoundException('Model not found');
    }

    const alert = this.alertRepository.create({
      ...dto,
      organizationId,
      status: AlertStatus.OPEN,
    });

    const saved = await this.alertRepository.save(alert);

    await this.auditService.log({
      organizationId,
      modelId: dto.modelId,
      deploymentId: dto.deploymentId,
      action: AuditAction.ALERT_CREATED,
      description: `Alert created: ${dto.title}`,
      afterState: saved,
      isComplianceRelevant: dto.severity === AlertSeverity.CRITICAL || dto.severity === AlertSeverity.EMERGENCY,
    });

    this.eventEmitter.emit('alert.created', {
      alertId: saved.id,
      modelId: dto.modelId,
      organizationId,
      severity: dto.severity,
      alertType: dto.alertType,
    });

    if (dto.severity === AlertSeverity.CRITICAL || dto.severity === AlertSeverity.EMERGENCY) {
      this.eventEmitter.emit('alert.critical', {
        alertId: saved.id,
        modelId: dto.modelId,
        organizationId,
      });
    }

    return saved;
  }

  async findAlerts(
    organizationId: string,
    filters?: {
      modelId?: string;
      deploymentId?: string;
      status?: AlertStatus;
      alertType?: AlertType;
      severity?: AlertSeverity;
      startDate?: Date;
      endDate?: Date;
      page?: number;
      limit?: number;
    },
  ): Promise<{ alerts: ModelMonitoringAlert[]; total: number }> {
    const {
      modelId,
      deploymentId,
      status,
      alertType,
      severity,
      startDate,
      endDate,
      page = 1,
      limit = 20,
    } = filters || {};

    const queryBuilder = this.alertRepository
      .createQueryBuilder('alert')
      .where('alert.organizationId = :organizationId', { organizationId });

    if (modelId) {
      queryBuilder.andWhere('alert.modelId = :modelId', { modelId });
    }

    if (deploymentId) {
      queryBuilder.andWhere('alert.deploymentId = :deploymentId', { deploymentId });
    }

    if (status) {
      queryBuilder.andWhere('alert.status = :status', { status });
    }

    if (alertType) {
      queryBuilder.andWhere('alert.alertType = :alertType', { alertType });
    }

    if (severity) {
      queryBuilder.andWhere('alert.severity = :severity', { severity });
    }

    if (startDate) {
      queryBuilder.andWhere('alert.createdAt >= :startDate', { startDate });
    }

    if (endDate) {
      queryBuilder.andWhere('alert.createdAt <= :endDate', { endDate });
    }

    queryBuilder
      .orderBy('alert.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [alerts, total] = await queryBuilder.getManyAndCount();

    return { alerts, total };
  }

  async findAlertById(organizationId: string, alertId: string): Promise<ModelMonitoringAlert> {
    const alert = await this.alertRepository.findOne({
      where: { id: alertId, organizationId },
    });

    if (!alert) {
      throw new NotFoundException('Alert not found');
    }

    return alert;
  }

  async updateAlert(
    organizationId: string,
    alertId: string,
    userId: string,
    dto: UpdateAlertDto,
  ): Promise<ModelMonitoringAlert> {
    const alert = await this.findAlertById(organizationId, alertId);

    const beforeState = { ...alert };

    if (dto.status && dto.status !== alert.status) {
      if (dto.status === AlertStatus.ACKNOWLEDGED) {
        alert.acknowledgedById = dto.acknowledgedById || userId;
        alert.acknowledgedAt = new Date();
      } else if (dto.status === AlertStatus.RESOLVED) {
        alert.resolvedById = dto.resolvedById || userId;
        alert.resolvedAt = new Date();
        alert.resolutionNotes = dto.resolutionNotes;
      }
    }

    Object.assign(alert, dto);
    const saved = await this.alertRepository.save(alert);

    await this.auditService.log({
      organizationId,
      modelId: alert.modelId,
      deploymentId: alert.deploymentId,
      userId,
      action: dto.status === AlertStatus.ACKNOWLEDGED ? AuditAction.ALERT_ACKNOWLEDGED :
              dto.status === AlertStatus.RESOLVED ? AuditAction.ALERT_RESOLVED :
              dto.status === AlertStatus.SUPPRESSED ? AuditAction.ALERT_SUPPRESSED : AuditAction.CUSTOM,
      description: `Alert ${dto.status ? dto.status : 'updated'}: ${alert.title}`,
      beforeState,
      afterState: saved,
    });

    this.eventEmitter.emit('alert.updated', {
      alertId: saved.id,
      modelId: alert.modelId,
      organizationId,
      status: saved.status,
      userId,
    });

    return saved;
  }

  async detectDrift(config: DriftDetectionConfig): Promise<DriftDetectionResult> {
    const model = await this.modelRepository.findOne({
      where: { id: config.modelId },
    });

    if (!model) {
      throw new NotFoundException('Model not found');
    }

    const referenceData = await this.fetchReferenceData(
      config.modelId,
      config.referenceWindowStart,
      config.referenceWindowEnd,
      config.featureName,
      config.segmentFilters,
    );

    const currentData = await this.fetchCurrentData(
      config.modelId,
      config.detectionWindowStart,
      config.detectionWindowEnd,
      config.featureName,
      config.segmentFilters,
    );

    const driftScore = await this.calculateDriftScore(
      referenceData,
      currentData,
      config.method,
    );

    const driftDetected = driftScore > config.threshold;

    const result = this.driftRepository.create({
      modelId: config.modelId,
      deploymentId: config.deploymentId,
      driftType: config.driftType,
      method: config.method,
      featureName: config.featureName,
      segmentKey: config.segmentKey,
      segmentFilters: config.segmentFilters,
      driftScore,
      threshold: config.threshold,
      driftDetected,
      referenceDistribution: this.computeDistribution(referenceData),
      currentDistribution: this.computeDistribution(currentData),
      statisticalTestResult: await this.runStatisticalTest(
        referenceData,
        currentData,
        config.method,
      ),
      referenceWindowStart: config.referenceWindowStart,
      referenceWindowEnd: config.referenceWindowEnd,
      detectionWindowStart: config.detectionWindowStart,
      detectionWindowEnd: config.detectionWindowEnd,
    });

    const saved = await this.driftRepository.save(result);

    if (driftDetected) {
      await this.createDriftAlert(model.organizationId, config, saved);
    }

    return saved;
  }

  private async fetchReferenceData(
    modelId: string,
    start: Date,
    end: Date,
    featureName?: string,
    segmentFilters?: Record<string, any>,
  ): Promise<number[]> {
    return [];
  }

  private async fetchCurrentData(
    modelId: string,
    start: Date,
    end: Date,
    featureName?: string,
    segmentFilters?: Record<string, any>,
  ): Promise<number[]> {
    return [];
  }

  private async calculateDriftScore(
    reference: number[],
    current: number[],
    method: DriftDetectionMethod,
  ): Promise<number> {
    switch (method) {
      case DriftDetectionMethod.KS_TEST:
        return this.kolmogorovSmirnovTest(reference, current);
      case DriftDetectionMethod.PSI:
        return this.populationStabilityIndex(reference, current);
      case DriftDetectionMethod.WASSERSTEIN:
        return this.wassersteinDistance(reference, current);
      case DriftDetectionMethod.JENSEN_SHANNON:
        return this.jensenShannonDivergence(reference, current);
      case DriftDetectionMethod.KL_DIVERGENCE:
        return this.klDivergence(reference, current);
      default:
        return this.populationStabilityIndex(reference, current);
    }
  }

  private kolmogorovSmirnovTest(reference: number[], current: number[]): number {
    const sortedRef = [...reference].sort((a, b) => a - b);
    const sortedCur = [...current].sort((a, b) => a - b);

    const n1 = sortedRef.length;
    const n2 = sortedCur.length;

    let i = 0, j = 0;
    let d = 0;
    let fn1 = 0, fn2 = 0;

    while (i < n1 && j < n2) {
      if (sortedRef[i] <= sortedCur[j]) {
        fn1 = (i + 1) / n1;
        i++;
      } else {
        fn2 = (j + 1) / n2;
        j++;
      }
      d = Math.max(d, Math.abs(fn1 - fn2));
    }

    while (i < n1) {
      fn1 = (i + 1) / n1;
      d = Math.max(d, Math.abs(fn1 - fn2));
      i++;
    }

    while (j < n2) {
      fn2 = (j + 1) / n2;
      d = Math.max(d, Math.abs(fn1 - fn2));
      j++;
    }

    return d;
  }

  private populationStabilityIndex(reference: number[], current: number[]): number {
    const bins = 10;
    const min = Math.min(...reference, ...current);
    const max = Math.max(...reference, ...current);
    const binWidth = (max - min) / bins;

    const refHist = new Array(bins).fill(0);
    const curHist = new Array(bins).fill(0);

    for (const val of reference) {
      const bin = Math.min(Math.floor((val - min) / binWidth), bins - 1);
      refHist[bin]++;
    }

    for (const val of current) {
      const bin = Math.min(Math.floor((val - min) / binWidth), bins - 1);
      curHist[bin]++;
    }

    const refTotal = reference.length;
    const curTotal = current.length;

    let psi = 0;
    for (let i = 0; i < bins; i++) {
      const refPct = (refHist[i] + 0.5) / (refTotal + bins * 0.5);
      const curPct = (curHist[i] + 0.5) / (curTotal + bins * 0.5);
      psi += (curPct - refPct) * Math.log(curPct / refPct);
    }

    return Math.abs(psi);
  }

  private wassersteinDistance(reference: number[], current: number[]): number {
    const sortedRef = [...reference].sort((a, b) => a - b);
    const sortedCur = [...current].sort((a, b) => a - b);

    const n = Math.max(sortedRef.length, sortedCur.length);
    let distance = 0;

    for (let i = 0; i < n; i++) {
      const refVal = sortedRef[Math.min(i, sortedRef.length - 1)];
      const curVal = sortedCur[Math.min(i, sortedCur.length - 1)];
      distance += Math.abs(refVal - curVal);
    }

    return distance / n;
  }

  private jensenShannonDivergence(reference: number[], current: number[]): number {
    const bins = 20;
    const min = Math.min(...reference, ...current);
    const max = Math.max(...reference, ...current);
    const binWidth = (max - min) / bins;

    const refHist = new Array(bins).fill(0);
    const curHist = new Array(bins).fill(0);

    for (const val of reference) {
      const bin = Math.min(Math.floor((val - min) / binWidth), bins - 1);
      refHist[bin]++;
    }

    for (const val of current) {
      const bin = Math.min(Math.floor((val - min) / binWidth), bins - 1);
      curHist[bin]++;
    }

    const refTotal = reference.length;
    const curTotal = current.length;

    let jsd = 0;
    for (let i = 0; i < bins; i++) {
      const p = (refHist[i] + 1) / (refTotal + bins);
      const q = (curHist[i] + 1) / (curTotal + bins);
      const m = 0.5 * (p + q);
      if (p > 0) jsd += 0.5 * p * Math.log(p / m);
      if (q > 0) jsd += 0.5 * q * Math.log(q / m);
    }

    return Math.sqrt(jsd);
  }

  private klDivergence(reference: number[], current: number[]): number {
    const bins = 20;
    const min = Math.min(...reference, ...current);
    const max = Math.max(...reference, ...current);
    const binWidth = (max - min) / bins;

    const refHist = new Array(bins).fill(0);
    const curHist = new Array(bins).fill(0);

    for (const val of reference) {
      const bin = Math.min(Math.floor((val - min) / binWidth), bins - 1);
      refHist[bin]++;
    }

    for (const val of current) {
      const bin = Math.min(Math.floor((val - min) / binWidth), bins - 1);
      curHist[bin]++;
    }

    const refTotal = reference.length;
    const curTotal = current.length;

    let kl = 0;
    for (let i = 0; i < bins; i++) {
      const p = (refHist[i] + 1) / (refTotal + bins);
      const q = (curHist[i] + 1) / (curTotal + bins);
      if (p > 0 && q > 0) kl += p * Math.log(p / q);
    }

    return kl;
  }

  private computeDistribution(data: number[]): Record<string, any> {
    if (data.length === 0) return {};

    const sorted = [...data].sort((a, b) => a - b);
    const n = sorted.length;

    return {
      count: n,
      mean: data.reduce((a, b) => a + b, 0) / n,
      std: Math.sqrt(data.reduce((a, b) => a + Math.pow(b - data.reduce((a, b) => a + b, 0) / n, 2), 0) / n),
      min: sorted[0],
      max: sorted[n - 1],
      median: sorted[Math.floor(n / 2)],
      q1: sorted[Math.floor(n * 0.25)],
      q3: sorted[Math.floor(n * 0.75)],
      histogram: this.computeHistogram(sorted, 20),
    };
  }

  private computeHistogram(sorted: number[], bins: number): number[] {
    const min = sorted[0];
    const max = sorted[sorted.length - 1];
    const binWidth = (max - min) / bins;
    const hist = new Array(bins).fill(0);

    for (const val of sorted) {
      const bin = Math.min(Math.floor((val - min) / binWidth), bins - 1);
      hist[bin]++;
    }

    return hist;
  }

  private async runStatisticalTest(
    reference: number[],
    current: number[],
    method: DriftDetectionMethod,
  ): Promise<Record<string, any>> {
    return {
      method,
      referenceSize: reference.length,
      currentSize: current.length,
      timestamp: new Date(),
    };
  }

  private async createDriftAlert(
    organizationId: string,
    config: DriftDetectionConfig,
    result: DriftDetectionResult,
  ): Promise<void> {
    const alertType = config.driftType === DriftType.DATA_DRIFT
      ? AlertType.DATA_DRIFT
      : config.driftType === DriftType.CONCEPT_DRIFT
        ? AlertType.CONCEPT_DRIFT
        : AlertType.PREDICTION_DISTRIBUTION_SHIFT;

    await this.createAlert(organizationId, {
      modelId: config.modelId,
      deploymentId: config.deploymentId,
      alertType,
      severity: result.driftScore > config.threshold * 2 ? AlertSeverity.CRITICAL : AlertSeverity.WARNING,
      title: `${config.driftType.replace('_', ' ').toUpperCase()} detected`,
      description: `Drift detected in ${config.featureName || 'model'} with score ${result.driftScore.toFixed(4)} (threshold: ${config.threshold})`,
      metrics: { driftScore: result.driftScore, threshold: config.threshold },
      thresholds: { [config.driftType]: config.threshold },
      currentValues: result.currentDistribution,
      baselineValues: result.referenceDistribution,
      driftDetails: result.statisticalTestResult,
      affectedFeatures: config.featureName ? [config.featureName] : [],
      recommendedActions: [
        'Investigate data pipeline changes',
        'Review feature engineering',
        'Consider model retraining',
        'Check for data quality issues',
      ],
      tags: ['drift', config.driftType, config.method],
    });
  }

  async getDriftHistory(
    organizationId: string,
    modelId: string,
    driftType?: DriftType,
    startDate?: Date,
    endDate?: Date,
  ): Promise<DriftDetectionResult[]> {
    const query = this.driftRepository
      .createQueryBuilder('drift')
      .where('drift.modelId = :modelId', { modelId });

    const model = await this.modelRepository.findOne({ where: { id: modelId } });
    if (model) {
      query.andWhere('model.organizationId = :organizationId', { organizationId });
    }

    if (driftType) {
      query.andWhere('drift.driftType = :driftType', { driftType });
    }

    if (startDate) {
      query.andWhere('drift.createdAt >= :startDate', { startDate });
    }

    if (endDate) {
      query.andWhere('drift.createdAt <= :endDate', { endDate });
    }

    return query.orderBy('drift.createdAt', 'DESC').getMany();
  }

  async getOrCreateConfig(modelId: string): Promise<ModelMonitoringConfig> {
    let config = await this.configRepository.findOne({ where: { modelId } });

    if (!config) {
      config = this.configRepository.create({
        modelId,
        enabled: true,
        checkIntervalSeconds: 300,
        baselineWindowSeconds: 86400,
        detectionWindowSeconds: 3600,
        minSampleSize: 1000,
      });
      await this.configRepository.save(config);
    }

    return config;
  }

  async updateConfig(modelId: string, dto: MonitoringConfigDto): Promise<ModelMonitoringConfig> {
    const config = await this.getOrCreateConfig(modelId);
    Object.assign(config, dto);
    return this.configRepository.save(config);
  }

  async recordPerformanceSnapshot(
    modelId: string,
    deploymentId: string | undefined,
    metrics: Record<string, any>,
    sampleCount: number,
    windowStart: Date,
    windowEnd: Date,
    additionalData?: {
      confusionMatrix?: Record<string, any>;
      rocCurve?: Record<string, any>;
      precisionRecallCurve?: Record<string, any>;
      calibrationCurve?: Record<string, any>;
      featureImportance?: Record<string, any>;
      segmentPerformance?: Record<string, any>;
    },
  ): Promise<ModelPerformanceSnapshot> {
    const snapshot = this.snapshotRepository.create({
      modelId,
      deploymentId,
      metrics,
      sampleCount,
      windowStart,
      windowEnd,
      ...additionalData,
    });

    return this.snapshotRepository.save(snapshot);
  }

  async getPerformanceHistory(
    modelId: string,
    startDate?: Date,
    endDate?: Date,
    limit?: number,
  ): Promise<ModelPerformanceSnapshot[]> {
    const query = this.snapshotRepository
      .createQueryBuilder('snapshot')
      .where('snapshot.modelId = :modelId', { modelId });

    if (startDate) {
      query.andWhere('snapshot.windowStart >= :startDate', { startDate });
    }

    if (endDate) {
      query.andWhere('snapshot.windowEnd <= :endDate', { endDate });
    }

    query.orderBy('snapshot.windowStart', 'DESC');

    if (limit) {
      query.limit(limit);
    }

    return query.getMany();
  }

  async checkModelHealth(modelId: string): Promise<any> {
    const model = await this.modelRepository.findOne({
      where: { id: modelId },
      relations: ['deployments'],
    });

    if (!model) {
      throw new NotFoundException('Model not found');
    }

    const activeDeployments = model.deployments?.filter((d) => d.status === 'active') || [];
    const openAlerts = await this.alertRepository.count({
      where: { modelId, status: In([AlertStatus.OPEN, AlertStatus.ACKNOWLEDGED]) },
    });

    const criticalAlerts = await this.alertRepository.count({
      where: { modelId, status: In([AlertStatus.OPEN, AlertStatus.ACKNOWLEDGED]), severity: In([AlertSeverity.CRITICAL, AlertSeverity.EMERGENCY]) },
    });

    const recentDrift = await this.driftRepository.count({
      where: {
        modelId,
        driftDetected: true,
        createdAt: MoreThanOrEqual(new Date(Date.now() - 24 * 60 * 60 * 1000)),
      },
    });

    const latestSnapshot = await this.snapshotRepository.findOne({
      where: { modelId },
      order: { windowEnd: 'DESC' },
    });

    return {
      modelId,
      modelName: model.name,
      modelVersion: model.version,
      status: model.status,
      activeDeployments: activeDeployments.length,
      openAlerts,
      criticalAlerts,
      recentDriftDetections: recentDrift,
      latestPerformance: latestSnapshot?.metrics || null,
      lastChecked: new Date(),
      healthScore: this.calculateHealthScore(openAlerts, criticalAlerts, recentDrift, activeDeployments.length),
    };
  }

  private calculateHealthScore(
    openAlerts: number,
    criticalAlerts: number,
    recentDrift: number,
    activeDeployments: number,
  ): number {
    let score = 100;

    score -= Math.min(openAlerts * 5, 30);
    score -= Math.min(criticalAlerts * 15, 40);
    score -= Math.min(recentDrift * 10, 30);
    if (activeDeployments === 0) score -= 20;

    return Math.max(0, score);
  }

  async getAlertStatistics(organizationId: string): Promise<any> {
    const alerts = await this.alertRepository.find({
      where: { organizationId },
    });

    const stats = {
      total: alerts.length,
      byStatus: {} as Record<AlertStatus, number>,
      byType: {} as Record<AlertType, number>,
      bySeverity: {} as Record<AlertSeverity, number>,
      openCount: 0,
      criticalCount: 0,
      resolvedToday: 0,
      avgResolutionTimeHours: 0,
    };

    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    let totalResolutionTime = 0;
    let resolvedCount = 0;

    for (const alert of alerts) {
      stats.byStatus[alert.status] = (stats.byStatus[alert.status] || 0) + 1;
      stats.byType[alert.alertType] = (stats.byType[alert.alertType] || 0) + 1;
      stats.bySeverity[alert.severity] = (stats.bySeverity[alert.severity] || 0) + 1;

      if (alert.status === AlertStatus.OPEN || alert.status === AlertStatus.ACKNOWLEDGED) {
        stats.openCount++;
      }

      if (alert.severity === AlertSeverity.CRITICAL || alert.severity === AlertSeverity.EMERGENCY) {
        stats.criticalCount++;
      }

      if (alert.resolvedAt && alert.resolvedAt >= todayStart) {
        stats.resolvedToday++;
      }

      if (alert.resolvedAt && alert.acknowledgedAt) {
        totalResolutionTime += alert.resolvedAt.getTime() - alert.acknowledgedAt.getTime();
        resolvedCount++;
      }
    }

    if (resolvedCount > 0) {
      stats.avgResolutionTimeHours = totalResolutionTime / resolvedCount / (1000 * 60 * 60);
    }

    return stats;
  }
}
