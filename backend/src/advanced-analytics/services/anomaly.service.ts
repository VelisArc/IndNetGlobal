import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In } from 'typeorm';
import { InjectDataSource } from '@nestjs/typeorm';
import {
  Anomaly,
  AnomalyType,
  AnomalySeverity,
  AnomalyStatus,
  DetectionMethod,
  AnomalyDetectionRequest,
  AnomalyDetectionResult,
} from '../entities/anomaly.entity';
import { User } from '../../iam/entities/user.entity';

interface AnomalyDetector {
  detect(data: number[], config: Record<string, any>): Promise<Array<{
    index: number;
    score: number;
    expected: number;
    actual: number;
    lower_bound?: number;
    upper_bound?: number;
  }>>;
}

@Injectable()
export class AnomalyService {
  private readonly logger = new Logger(AnomalyService.name);
  private detectors: Map<string, AnomalyDetector> = new Map();

  constructor(
    @InjectRepository(Anomaly)
    private readonly anomalyRepo: Repository<Anomaly>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectDataSource() private readonly ds: DataSource,
  ) {
    this.initializeDetectors();
  }

  private initializeDetectors() {
    const median = this.median.bind(this);
    // Z-Score detector
    this.detectors.set('z_score', {
      async detect(data, config) {
        const threshold = config.threshold || 3;
        const mean = data.reduce((a, b) => a + b, 0) / data.length;
        const std = Math.sqrt(data.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / data.length);

        return data.map((value, index) => {
          const zScore = std > 0 ? Math.abs((value - mean) / std) : 0;
          return {
            index,
            score: Math.min(1, zScore / (threshold * 2)),
            expected: mean,
            actual: value,
            lower_bound: mean - threshold * std,
            upper_bound: mean + threshold * std,
          };
        }).filter(r => r.score > 0.5);
      },
    });

    // IQR detector
    this.detectors.set('iqr', {
      async detect(data, config) {
        const multiplier = config.multiplier || 1.5;
        const sorted = [...data].sort((a, b) => a - b);
        const q1 = sorted[Math.floor(sorted.length * 0.25)];
        const q3 = sorted[Math.floor(sorted.length * 0.75)];
        const iqr = q3 - q1;
        const lower = q1 - multiplier * iqr;
        const upper = q3 + multiplier * iqr;

        const scoreScale = Math.max(multiplier * iqr, Math.abs(q1), Math.abs(q3), Number.EPSILON);
        return data.map((value, index) => {
          const distance = value < lower ? lower - value : value > upper ? value - upper : 0;
          return {
            index,
            score: Math.min(1, distance / scoreScale),
            expected: (lower + upper) / 2,
            actual: value,
            lower_bound: lower,
            upper_bound: upper,
          };
        }).filter(result => result.actual < lower || result.actual > upper);
      },
    });

    // MAD detector
    this.detectors.set('mad', {
      async detect(data, config) {
        const threshold = config.threshold || 3;
        const center = median(data);
        const mad = median(data.map(v => Math.abs(v - center)));
        const scale = 1.4826; // For normal distribution

        return data.map((value, index) => {
          const madScore = mad > 0 ? Math.abs(value - center) / (mad * scale) : (value === center ? 0 : Number.POSITIVE_INFINITY);
          return {
            index,
            score: Math.min(1, madScore / (threshold * 2)),
            expected: center,
            actual: value,
            lower_bound: center - threshold * mad * scale,
            upper_bound: center + threshold * mad * scale,
          };
        }).filter(r => Math.abs(r.actual - r.expected) > threshold * mad * scale || mad === 0 && r.actual !== center);
      },
    });

    // Moving Average detector
    this.detectors.set('moving_average', {
      async detect(data, config) {
        const window = config.window || 7;
        const threshold = config.threshold || 2;

        const results = [];
        for (let i = window; i < data.length; i++) {
          const windowData = data.slice(i - window, i);
          const mean = windowData.reduce((a, b) => a + b, 0) / window;
          const std = Math.sqrt(windowData.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / window);
          const value = data[i];
          const zScore = std > 0 ? Math.abs((value - mean) / std) : 0;

          if (zScore > threshold) {
            results.push({
              index: i,
              score: Math.min(1, zScore / (threshold * 2)),
              expected: mean,
              actual: value,
              lower_bound: mean - threshold * std,
              upper_bound: mean + threshold * std,
            });
          }
        }
        return results;
      },
    });
  }

  private median(arr: number[]): number {
    const sorted = [...arr].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
  }

  private getDetector(method: DetectionMethod, config: Record<string, any>): AnomalyDetector {
    const detectorName = method === DetectionMethod.STATISTICAL
      ? config.algorithm || 'z_score'
      : method;
    const detector = this.detectors.get(detectorName);
    if (!detector) {
      throw new ServiceUnavailableException(`Detection method '${method}' has no configured detector`);
    }
    return detector;
  }

  async detectAnomalies(request: AnomalyDetectionRequest): Promise<AnomalyDetectionResult> {
    if (!request || typeof request.organization_id !== 'string' || !request.organization_id.trim() ||
        typeof request.entity_type !== 'string' || !request.entity_type.trim() ||
        !request.config || typeof request.config !== 'object' || Array.isArray(request.config)) {
      throw new BadRequestException('organization_id, entity_type, and config are required');
    }
    const detector = this.getDetector(request.method, request.config);
    const observations = request.observations;
    if (!Array.isArray(observations) || observations.length < 3 || observations.length > 10000) {
      throw new ServiceUnavailableException('Provide between 3 and 10,000 real timestamped observations; no telemetry adapter is configured');
    }
    if (request.lookback_periods !== undefined &&
        (!Number.isInteger(request.lookback_periods) || request.lookback_periods < 3 || request.lookback_periods > 10000)) {
      throw new BadRequestException('lookback_periods must be an integer between 3 and 10,000');
    }
    if (request.entity_ids !== undefined && (!Array.isArray(request.entity_ids) || request.entity_ids.length === 0)) {
      throw new BadRequestException('entity_ids must be a non-empty array when supplied');
    }
    const algorithm = request.method === DetectionMethod.STATISTICAL ? request.config.algorithm || 'z_score' : request.method;
    if (['z_score', 'mad'].includes(algorithm) &&
        request.config.threshold !== undefined && (!Number.isFinite(request.config.threshold) || request.config.threshold <= 0)) {
      throw new BadRequestException('threshold must be a positive finite number');
    }
    if (algorithm === 'iqr' && request.config.multiplier !== undefined &&
        (!Number.isFinite(request.config.multiplier) || request.config.multiplier <= 0)) {
      throw new BadRequestException('multiplier must be a positive finite number');
    }
    if (algorithm === DetectionMethod.MOVING_AVERAGE &&
        (!Number.isInteger(request.config.window ?? 7) || (request.config.window ?? 7) < 2 ||
         !Number.isFinite(request.config.threshold ?? 2) || (request.config.threshold ?? 2) <= 0)) {
      throw new BadRequestException('Moving-average window and threshold must be positive values');
    }

    const requestedIds = request.entity_ids?.length ? new Set(request.entity_ids) : undefined;
    if (requestedIds && [...requestedIds].some(entityId => typeof entityId !== 'string' || !entityId.trim())) {
      throw new BadRequestException('entity_ids must contain non-empty strings');
    }
    if (requestedIds && requestedIds.size > 1 && observations.some(observation => !observation.entity_id)) {
      throw new BadRequestException('Each observation must include entity_id when multiple entities are requested');
    }
    const grouped = new Map<string, Array<{ timestamp: Date; value: number }>>();
    for (const [index, observation] of observations.entries()) {
      if (!observation || !Number.isFinite(observation.value)) {
        throw new BadRequestException(`Observation ${index + 1} must have a finite numeric value`);
      }
      const timestamp = new Date(String(observation.timestamp));
      if (!Number.isFinite(timestamp.getTime())) {
        throw new BadRequestException(`Observation ${index + 1} must have a valid timestamp`);
      }
      const entityId = observation.entity_id || (requestedIds?.size === 1 ? [...requestedIds][0] : 'aggregate');
      if (requestedIds && !requestedIds.has(entityId)) {
        throw new BadRequestException(`Observation ${index + 1} entity_id is not in entity_ids`);
      }
      if (!grouped.has(entityId)) grouped.set(entityId, []);
      grouped.get(entityId)!.push({ timestamp, value: observation.value });
    }
    if (requestedIds && [...requestedIds].some(entityId => !grouped.has(entityId))) {
      throw new BadRequestException('Each requested entity must have at least one observation');
    }

    for (const [entityId, series] of grouped) {
      series.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
      const lookback = request.lookback_periods ?? series.length;
      grouped.set(entityId, series.slice(-lookback));
      if (algorithm === DetectionMethod.MOVING_AVERAGE && (request.config.window ?? 7) >= Math.min(lookback, series.length)) {
        throw new BadRequestException(`Not enough observations for moving-average window on entity ${entityId}`);
      }
    }

    const anomalies: Anomaly[] = [];
    const bySeverity: Record<AnomalySeverity, number> = {
      [AnomalySeverity.LOW]: 0,
      [AnomalySeverity.MEDIUM]: 0,
      [AnomalySeverity.HIGH]: 0,
      [AnomalySeverity.CRITICAL]: 0,
    };
    const byType: Record<AnomalyType, number> = {
      [AnomalyType.POINT]: 0,
      [AnomalyType.CONTEXTUAL]: 0,
      [AnomalyType.COLLECTIVE]: 0,
      [AnomalyType.SEASONAL]: 0,
      [AnomalyType.TREND]: 0,
      [AnomalyType.LEVEL_SHIFT]: 0,
      [AnomalyType.VOLATILITY]: 0,
      [AnomalyType.CORRELATION]: 0,
    };

    let totalChecked = 0;
    for (const [entityId, series] of grouped) {
      const detections = await detector.detect(series.map(point => point.value), request.config);
      totalChecked += series.length;
      for (const detection of detections) {
      const deviation = detection.actual - detection.expected;
      const deviationPercent = detection.expected !== 0 ? (deviation / detection.expected) * 100 : 0;

      let severity: AnomalySeverity;
      if (detection.score > 0.9) severity = AnomalySeverity.CRITICAL;
      else if (detection.score > 0.7) severity = AnomalySeverity.HIGH;
      else if (detection.score > 0.4) severity = AnomalySeverity.MEDIUM;
      else severity = AnomalySeverity.LOW;

      let type: AnomalyType = AnomalyType.POINT;
      // Determine type based on pattern
      if (request.method === DetectionMethod.MOVING_AVERAGE) type = AnomalyType.CONTEXTUAL;
      if (detection.score > 0.8) type = AnomalySeverity.CRITICAL === severity ? AnomalyType.POINT : AnomalyType.CONTEXTUAL;

      const anomaly = this.anomalyRepo.create({
        id: randomUUID(),
        type,
        severity,
        status: AnomalyStatus.NEW,
        organizationId: request.organization_id,
        entityType: request.entity_type,
        entityId,
        detectionMethod: request.method,
        expectedValue: String(detection.expected),
        value: String(detection.actual),
        deviationPct: String(deviationPercent),
        zScore: String(detection.score),
        probability: String(detection.score),
        detectedAt: series[detection.index].timestamp,
        context: {
          timestamp: series[detection.index].timestamp,
          index: detection.index,
          lookback_periods: request.lookback_periods,
          detection_config: request.config,
          deviation,
          lower_bound: detection.lower_bound,
          upper_bound: detection.upper_bound,
          description: `Anomaly detected using ${request.method}: value ${detection.actual.toFixed(2)} deviates from expected ${detection.expected.toFixed(2)} by ${deviationPercent.toFixed(1)}%`,
        },
      });

      const saved = await this.anomalyRepo.save(anomaly);
      anomalies.push(saved);
      bySeverity[severity]++;
      byType[type]++;
      }
    }

    return {
      anomalies,
      summary: {
        total_checked: totalChecked,
        anomalies_found: anomalies.length,
        by_severity: bySeverity,
        by_type: byType,
      },
    };
  }

  async listAnomalies(
    organizationId: string,
    options: {
      entity_type?: string;
      entity_id?: string;
      type?: AnomalyType;
      severity?: AnomalySeverity;
      status?: AnomalyStatus;
      from?: Date;
      to?: Date;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ items: Anomaly[]; total: number }> {
    const page = options.page ?? 1;
    const limit = options.limit ?? 50;
    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 500) {
      throw new BadRequestException('page must be >= 1 and limit must be between 1 and 500');
    }
    if ((options.from && !Number.isFinite(options.from.getTime())) || (options.to && !Number.isFinite(options.to.getTime()))) {
      throw new BadRequestException('Anomaly date filters must be valid dates');
    }
    if (options.from && options.to && options.from > options.to) {
      throw new BadRequestException('from must be earlier than or equal to to');
    }
    const qb = this.anomalyRepo
      .createQueryBuilder('a')
      .where('a.organizationId = :orgId', { orgId: organizationId });

    if (options.entity_type) qb.andWhere('a.entityType = :entityType', { entityType: options.entity_type });
    if (options.entity_id) qb.andWhere('a.entityId = :entityId', { entityId: options.entity_id });
    if (options.type) qb.andWhere('a.type = :type', { type: options.type });
    if (options.severity) qb.andWhere('a.severity = :severity', { severity: options.severity });
    if (options.status) qb.andWhere('a.status = :status', { status: options.status });
    if (options.from) qb.andWhere('a.detectedAt >= :from', { from: options.from });
    if (options.to) qb.andWhere('a.detectedAt <= :to', { to: options.to });

    qb.orderBy('a.detectedAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async getAnomaly(organizationId: string, anomalyId: string): Promise<Anomaly> {
    const anomaly = await this.anomalyRepo.findOne({
      where: { id: anomalyId, organizationId },
    });
    if (!anomaly) throw new NotFoundException('Anomaly not found');
    return anomaly;
  }

  async updateAnomalyStatus(
    organizationId: string,
    anomalyId: string,
    status: AnomalyStatus,
    assignedTo?: string,
    resolutionNotes?: string,
  ): Promise<Anomaly> {
    const anomaly = await this.getAnomaly(organizationId, anomalyId);
    if (!Object.values(AnomalyStatus).includes(status)) throw new BadRequestException('Invalid anomaly status');

    anomaly.status = status;
    if (assignedTo) {
      const user = await this.userRepo.findOne({ where: { id: assignedTo, organization_id: organizationId, status: 'active' } });
      if (!user) throw new BadRequestException('Assignee must be an active member of this organization');
      anomaly.assignedTo = assignedTo;
    }
    if (status === AnomalyStatus.ACKNOWLEDGED) anomaly.acknowledgedAt = new Date();
    if (status === AnomalyStatus.RESOLVED) {
      anomaly.resolvedAt = new Date();
      anomaly.resolutionNotes = resolutionNotes;
    }

    return this.anomalyRepo.save(anomaly);
  }

  async getAnomalyStats(
    organizationId: string,
    from?: Date,
    to?: Date,
  ): Promise<{
    total: number;
    by_severity: Record<AnomalySeverity, number>;
    by_type: Record<AnomalyType, number>;
    by_status: Record<AnomalyStatus, number>;
    by_method: Record<string, number>;
    trend: Array<{ date: string; count: number }>;
  }> {
    if ((from && !Number.isFinite(from.getTime())) || (to && !Number.isFinite(to.getTime()))) {
      throw new BadRequestException('Anomaly date filters must be valid dates');
    }
    if (from && to && from > to) throw new BadRequestException('from must be earlier than or equal to to');
    const qb = this.anomalyRepo
      .createQueryBuilder('a')
      .where('a.organizationId = :orgId', { orgId: organizationId });

    if (from) qb.andWhere('a.detectedAt >= :from', { from });
    if (to) qb.andWhere('a.detectedAt <= :to', { to });

    const anomalies = await qb.getMany();

    const stats = {
      total: anomalies.length,
      by_severity: {} as Record<AnomalySeverity, number>,
      by_type: {} as Record<AnomalyType, number>,
      by_status: {} as Record<AnomalyStatus, number>,
      by_method: {} as Record<string, number>,
      trend: [] as Array<{ date: string; count: number }>,
    };

    // Initialize enums
    Object.values(AnomalySeverity).forEach(s => stats.by_severity[s] = 0);
    Object.values(AnomalyType).forEach(t => stats.by_type[t] = 0);
    Object.values(AnomalyStatus).forEach(s => stats.by_status[s] = 0);

    const dailyCounts = new Map<string, number>();

    for (const a of anomalies) {
      stats.by_severity[a.severity]++;
      stats.by_type[a.type]++;
      stats.by_status[a.status]++;
      stats.by_method[a.detectionMethod] = (stats.by_method[a.detectionMethod] || 0) + 1;

      if (a.detectedAt) {
        const dateKey = a.detectedAt.toISOString().slice(0, 10);
        dailyCounts.set(dateKey, (dailyCounts.get(dateKey) || 0) + 1);
      }
    }

    stats.trend = Array.from(dailyCounts.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, count]) => ({ date, count }));

    return stats;
  }
}
