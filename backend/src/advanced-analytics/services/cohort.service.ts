import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { InjectDataSource } from '@nestjs/typeorm';
import {
  Cohort,
  CohortType,
  CohortPeriod,
  CohortMetric,
  CohortStatus,
  CohortAnalysisRequest,
  CohortResult,
} from '../entities/cohort.entity';

interface CohortDataPoint {
  entity_id: string;
  cohort_date: Date;
  period_number: number;
  period_date: Date;
  value: number;
}

@Injectable()
export class CohortService {
  private readonly logger = new Logger(CohortService.name);

  constructor(
    @InjectRepository(Cohort)
    private readonly cohortRepo: Repository<Cohort>,
    @InjectDataSource() private readonly ds: DataSource,
  ) {}

  async createCohort(request: CohortAnalysisRequest): Promise<Cohort> {
    if (!request || typeof request.name !== 'string' || !request.name.trim() ||
        !Array.isArray(request.observations) || request.observations.length === 0 || request.observations.length > 100000) {
      throw new ServiceUnavailableException('Cohort analysis requires real observations; no source-data adapter is configured');
    }
    if (!Object.values(CohortType).includes(request.type)) {
      throw new BadRequestException('A valid cohort type is required');
    }
    const startDate = new Date(request.start_date);
    const endDate = request.end_date ? new Date(request.end_date) : new Date();
    if (!Number.isFinite(startDate.getTime()) || !Number.isFinite(endDate.getTime()) || startDate > endDate) {
      throw new BadRequestException('Cohort analysis requires a valid start_date and an end_date no earlier than start_date');
    }
    const supportedPeriods = [
      CohortPeriod.DAILY,
      CohortPeriod.WEEKLY,
      CohortPeriod.MONTHLY,
      CohortPeriod.QUARTERLY,
      CohortPeriod.YEARLY,
    ] as const;
    const requestedPeriod = request.period || CohortPeriod.MONTHLY;
    if (!supportedPeriods.includes(requestedPeriod as (typeof supportedPeriods)[number])) {
      throw new BadRequestException('Custom cohort periods are not supported');
    }
    const period = requestedPeriod as (typeof supportedPeriods)[number];
    const maxPeriods = request.max_periods ?? 12;
    if (!Number.isInteger(maxPeriods) || maxPeriods < 1 || maxPeriods > 120) {
      throw new BadRequestException('max_periods must be an integer between 1 and 120');
    }
    if (request.observations.some(point => !point || typeof point.entity_id !== 'string' || !point.entity_id.trim())) {
      throw new BadRequestException('Each cohort observation requires an entity_id');
    }
    const metrics = request.metrics || [request.metric || CohortMetric.ACTIVE_USERS];
    if (!Array.isArray(metrics) || metrics.length !== 1 || !Object.values(CohortMetric).includes(metrics[0])) {
      throw new BadRequestException('Exactly one supported cohort metric is required');
    }

    const cohort = this.cohortRepo.create({
      id: randomUUID(),
      organizationId: request.organization_id,
      createdBy: request.created_by,
      name: request.name,
      description: request.description,
      type: request.type,
      period,
      metrics,
      startDate,
      endDate,
      maxPeriods,
      cohortDefinition: request.cohort_definition || {
        type: 'time_based',
        criteria: { time_window: { start: request.start_date, end: request.end_date || new Date().toISOString() } },
        size: 0,
      },
      filters: request.filters || {},
      metadata: request.custom_metric ? { custom_metric: request.custom_metric } : {},
      status: CohortStatus.PENDING,
    });

    const saved = await this.cohortRepo.save(cohort);

    // Compute cohort asynchronously
    this.computeCohort(saved.id, request.observations).catch(err => {
      this.logger.error(`Cohort ${saved.id} computation failed: ${err.message}`);
    });

    return saved;
  }

  private async computeCohort(
    cohortId: string,
    observations: NonNullable<CohortAnalysisRequest['observations']>,
  ): Promise<void> {
    const cohort = await this.cohortRepo.findOne({ where: { id: cohortId } });
    if (!cohort) return;

    try {
      const startTime = Date.now();

      // Fetch raw data based on cohort type and filters
      const rawData = await this.fetchCohortData(cohort, observations);

      // Build cohorts
      const cohortData = this.buildCohorts(rawData, cohort);

      // Compute summary
      const summary = this.computeSummary(cohortData);

      // Compute segmentation
      const segmentation = this.computeSegmentation(cohortData);

      cohort.cohortData = cohortData;
      cohort.cohortSize = cohortData.reduce((sum, item) => sum + item.cohort_size, 0);
      cohort.summary = summary;
      cohort.segmentation = segmentation;
      cohort.computedAt = new Date();
      cohort.computationTimeMs = Date.now() - startTime;
      cohort.status = CohortStatus.COMPLETED;

      await this.cohortRepo.save(cohort);
    } catch (error) {
      this.logger.error(`Cohort computation failed: ${error.message}`);
      cohort.status = CohortStatus.FAILED;
      await this.cohortRepo.save(cohort);
    }
  }

  private async fetchCohortData(
    cohort: Cohort,
    observations: NonNullable<CohortAnalysisRequest['observations']>,
  ): Promise<CohortDataPoint[]> {
    const data: CohortDataPoint[] = [];
    const startDate = new Date(cohort.startDate);
    const endDate = cohort.endDate ? new Date(cohort.endDate) : new Date();
    const metric = cohort.metrics?.[0] || CohortMetric.ACTIVE_USERS;
    const grouped = new Map<string, Array<{ timestamp: Date; value: number }>>();
    for (const [index, observation] of observations.entries()) {
      const timestamp = new Date(observation.timestamp);
      if (!Number.isFinite(timestamp.getTime())) throw new BadRequestException(`Cohort observation ${index + 1} has an invalid timestamp`);
      if (timestamp < startDate || timestamp > endDate) continue;
      if (observation.value !== undefined && (!Number.isFinite(observation.value) || observation.value < 0)) {
        throw new BadRequestException(`Cohort observation ${index + 1} value must be finite and non-negative`);
      }
      if ([CohortMetric.REVENUE, CohortMetric.LTV, CohortMetric.ARPU, CohortMetric.CUSTOM].includes(metric) &&
          observation.value === undefined) {
        throw new BadRequestException(`Cohort observation ${index + 1} requires a finite non-negative value for ${metric}`);
      }
      if (!grouped.has(observation.entity_id)) grouped.set(observation.entity_id, []);
      grouped.get(observation.entity_id)!.push({ timestamp, value: observation.value ?? 1 });
    }

    if (!grouped.size) throw new BadRequestException('No cohort observations fall within the requested date range');
    for (const [entityId, events] of grouped) {
      events.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
      const cohortDate = this.bucketStart(events[0].timestamp, cohort.period);
      const periods = new Map<number, { date: Date; value: number }>();
      for (const event of events) {
        const periodNumber = this.periodDifference(cohortDate, event.timestamp, cohort.period);
        if (periodNumber < 0 || periodNumber >= cohort.maxPeriods) continue;
        const periodDate = this.addPeriods(cohortDate, periodNumber, cohort.period);
        const current = periods.get(periodNumber) || { date: periodDate, value: 0 };
        if ([CohortMetric.REVENUE, CohortMetric.LTV, CohortMetric.ARPU, CohortMetric.CUSTOM].includes(metric)) {
          current.value += event.value;
        } else if (metric === CohortMetric.ORDERS) {
          current.value += event.value ?? 1;
        } else {
          current.value = 1;
        }
        periods.set(periodNumber, current);
      }
      for (const [periodNumber, point] of periods) {
        data.push({
          entity_id: entityId,
          cohort_date: cohortDate,
          period_number: periodNumber,
          period_date: point.date,
          value: point.value,
        });
      }
    }

    return data;
  }

  private periodDifference(start: Date, end: Date, period: CohortPeriod): number {
    const bucketStart = this.bucketStart(end, period);
    switch (period) {
      case CohortPeriod.DAILY: return Math.floor((bucketStart.getTime() - start.getTime()) / 86400000);
      case CohortPeriod.WEEKLY: return Math.floor((bucketStart.getTime() - start.getTime()) / (7 * 86400000));
      case CohortPeriod.MONTHLY: return this.monthDiff(start, bucketStart);
      case CohortPeriod.QUARTERLY: return Math.floor(this.monthDiff(start, bucketStart) / 3);
      case CohortPeriod.YEARLY: return bucketStart.getUTCFullYear() - start.getUTCFullYear();
      default: throw new ServiceUnavailableException(`Cohort period '${period}' is not supported`);
    }
  }

  private bucketStart(date: Date, period: CohortPeriod): Date {
    const bucket = new Date(date);
    bucket.setUTCHours(0, 0, 0, 0);
    switch (period) {
      case CohortPeriod.DAILY: return bucket;
      case CohortPeriod.WEEKLY: {
        const daysSinceMonday = (bucket.getUTCDay() + 6) % 7;
        bucket.setUTCDate(bucket.getUTCDate() - daysSinceMonday);
        return bucket;
      }
      case CohortPeriod.MONTHLY:
        bucket.setUTCDate(1);
        return bucket;
      case CohortPeriod.QUARTERLY:
        bucket.setUTCDate(1);
        bucket.setUTCMonth(Math.floor(bucket.getUTCMonth() / 3) * 3);
        return bucket;
      case CohortPeriod.YEARLY:
        bucket.setUTCMonth(0, 1);
        return bucket;
      default: throw new ServiceUnavailableException(`Cohort period '${period}' is not supported`);
    }
  }

  private addPeriods(start: Date, periods: number, period: CohortPeriod): Date {
    const date = new Date(start);
    switch (period) {
      case CohortPeriod.DAILY: date.setUTCDate(date.getUTCDate() + periods); break;
      case CohortPeriod.WEEKLY: date.setUTCDate(date.getUTCDate() + periods * 7); break;
      case CohortPeriod.MONTHLY: date.setUTCMonth(date.getUTCMonth() + periods); break;
      case CohortPeriod.QUARTERLY: date.setUTCMonth(date.getUTCMonth() + periods * 3); break;
      case CohortPeriod.YEARLY: date.setUTCFullYear(date.getUTCFullYear() + periods); break;
      default: throw new ServiceUnavailableException(`Cohort period '${period}' is not supported`);
    }
    return date;
  }

  private buildCohorts(rawData: CohortDataPoint[], cohort: Cohort): Cohort['cohortData'] {
    const cohortMap = new Map<string, { startDate: Date; periods: Map<number, { value: number; count: number }> }>();

    // Group by cohort period
    for (const point of rawData) {
      const cohortKey = this.formatCohortPeriod(point.cohort_date, cohort.period);
      if (!cohortMap.has(cohortKey)) cohortMap.set(cohortKey, { startDate: point.cohort_date, periods: new Map() });
      const cohortGroup = cohortMap.get(cohortKey)!;
      const periodMap = cohortGroup.periods;
      const existing = periodMap.get(point.period_number) || { value: 0, count: 0 };
      existing.value += point.value;
      existing.count += 1;
      periodMap.set(point.period_number, existing);
    }

    // Build output
    const result: Cohort['cohortData'] = [];
    const sortedCohorts = Array.from(cohortMap.keys()).sort();

    for (const cohortKey of sortedCohorts) {
      const cohortGroup = cohortMap.get(cohortKey)!;
      const periodMap = cohortGroup.periods;
      const cohortSize = periodMap.get(0)?.count || 0;
      const lastObservedPeriod = Math.max(...periodMap.keys());

      const periods: Cohort['cohortData'][0]['periods'] = [];
      for (let p = 0; p <= Math.min(lastObservedPeriod, cohort.maxPeriods - 1); p++) {
        const periodData = periodMap.get(p) || { value: 0, count: 0 };
        const periodDate = this.addPeriods(cohortGroup.startDate, p, cohort.period);

        periods.push({
          period_number: p,
          period_label: this.formatCohortPeriod(periodDate, cohort.period),
          value: periodData.value,
          percentage: cohortSize > 0 ? (periodData.count / cohortSize) * 100 : 0,
        });
      }

      result.push({
        cohort_period: cohortKey,
        cohort_size: cohortSize,
        periods,
      });
    }

    return result;
  }

  private computeSummary(cohortData: Cohort['cohortData']): Cohort['summary'] {
    if (!cohortData || cohortData.length === 0) {
      return {
        total_cohorts: 0,
        avg_cohort_size: 0,
        overall_retention: [],
        best_cohort: '',
        worst_cohort: '',
        trends: [],
      };
    }

    const totalCohorts = cohortData.length;
    const avgCohortSize = cohortData.reduce((sum, c) => sum + c.cohort_size, 0) / totalCohorts;

    // Overall retention by period
    const maxPeriods = cohortData.reduce((max, c) => Math.max(max, c.periods.length), 0);
    const overallRetention: number[] = [];

    for (let p = 0; p < maxPeriods; p++) {
      let totalRetained = 0;
      let totalSize = 0;
      for (const cohort of cohortData) {
        if (cohort.periods[p]) {
          totalRetained += cohort.periods[p].percentage * cohort.cohort_size / 100;
          totalSize += cohort.cohort_size;
        }
      }
      overallRetention.push(totalSize > 0 ? (totalRetained / totalSize) * 100 : 0);
    }

    // Find best/worst cohort (by period 1 retention)
    let bestRetention = -1;
    let worstRetention = 101;
    let bestCohort = '';
    let worstCohort = '';

    for (const cohort of cohortData) {
      if (cohort.periods[1]) {
        const retention = cohort.periods[1].percentage;
        if (retention > bestRetention) {
          bestRetention = retention;
          bestCohort = cohort.cohort_period;
        }
        if (retention < worstRetention) {
          worstRetention = retention;
          worstCohort = cohort.cohort_period;
        }
      }
    }

    // Trends
    const trends: Cohort['summary']['trends'] = [];
    for (let p = 0; p < overallRetention.length; p++) {
      if (p === 0) {
        trends.push({ period: p, avg_retention: overallRetention[p], trend: 'stable' });
      } else {
        const prev = overallRetention[p - 1];
        const curr = overallRetention[p];
        trends.push({
          period: p,
          avg_retention: curr,
          trend: curr > prev + 1 ? 'improving' : curr < prev - 1 ? 'declining' : 'stable',
        });
      }
    }

    return {
      total_cohorts: totalCohorts,
      avg_cohort_size: Math.round(avgCohortSize),
      overall_retention: overallRetention.map(r => Math.round(r * 100) / 100),
      best_cohort: bestCohort,
      worst_cohort: worstCohort,
      trends,
    };
  }

  private computeSegmentation(cohortData: NonNullable<Cohort['cohortData']>): Cohort['segmentation'] {
    // Simple segmentation by cohort size quartiles
    const cohortSizes = cohortData.map(c => c.cohort_size);
    if (cohortSizes.length < 4) return [];

    const sorted = [...cohortSizes].sort((a, b) => a - b);
    const q1 = sorted[Math.floor(sorted.length * 0.25)];
    const q2 = sorted[Math.floor(sorted.length * 0.5)];
    const q3 = sorted[Math.floor(sorted.length * 0.75)];

    const segments = [
      { name: 'Small', filter: (size: number) => size <= q1 },
      { name: 'Medium', filter: (size: number) => size > q1 && size <= q2 },
      { name: 'Large', filter: (size: number) => size > q2 && size <= q3 },
      { name: 'X-Large', filter: (size: number) => size > q3 },
    ];

    const segmentation: Cohort['segmentation'] = [];

    for (const segment of segments) {
      const segmentCohorts = cohortData.filter(c => segment.filter(c.cohort_size));
      if (segmentCohorts.length === 0) continue;

      const segmentRetention: Cohort['segmentation'][0]['cohorts'] = [];
      for (const c of segmentCohorts) {
        segmentRetention.push({
          cohort_period: c.cohort_period,
          retention: c.periods.map(p => p.percentage),
        });
      }

      segmentation.push({
        segment: segment.name,
        cohorts: segmentRetention,
      });
    }

    return segmentation;
  }

  private formatCohortPeriod(date: Date, period: CohortPeriod): string {
    switch (period) {
      case CohortPeriod.DAILY:
        return date.toISOString().slice(0, 10);
      case CohortPeriod.WEEKLY:
        const thursday = new Date(date);
        thursday.setUTCDate(thursday.getUTCDate() + 3 - ((thursday.getUTCDay() + 6) % 7));
        const weekYear = thursday.getUTCFullYear();
        const firstThursday = new Date(Date.UTC(weekYear, 0, 4));
        firstThursday.setUTCDate(firstThursday.getUTCDate() + 3 - ((firstThursday.getUTCDay() + 6) % 7));
        const week = 1 + Math.round((thursday.getTime() - firstThursday.getTime()) / (7 * 86400000));
        return `${weekYear}-W${week.toString().padStart(2, '0')}`;
      case CohortPeriod.MONTHLY:
        return date.toISOString().slice(0, 7);
      case CohortPeriod.QUARTERLY:
        const quarter = Math.ceil((date.getUTCMonth() + 1) / 3);
        return `${date.getUTCFullYear()}-Q${quarter}`;
      case CohortPeriod.YEARLY:
        return `${date.getUTCFullYear()}`;
    }
  }

  private monthDiff(start: Date, end: Date): number {
    return (end.getUTCFullYear() - start.getUTCFullYear()) * 12 + (end.getUTCMonth() - start.getUTCMonth());
  }

  async listCohorts(
    organizationId: string,
    options: { type?: CohortType; page?: number; limit?: number } = {},
  ): Promise<{ items: Cohort[]; total: number }> {
    const qb = this.cohortRepo
      .createQueryBuilder('c')
      .where('c.organizationId = :orgId', { orgId: organizationId });

    if (options.type) qb.andWhere('c.type = :type', { type: options.type });

    qb.orderBy('c.createdAt', 'DESC')
      .skip((options.page - 1 || 0) * (options.limit || 20))
      .take(options.limit || 20);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async getCohort(organizationId: string, cohortId: string): Promise<Cohort> {
    const cohort = await this.cohortRepo.findOne({
      where: { id: cohortId, organizationId },
    });
    if (!cohort) throw new NotFoundException('Cohort not found');
    return cohort;
  }

  async getCohortResult(organizationId: string, cohortId: string): Promise<CohortResult> {
    const cohort = await this.getCohort(organizationId, cohortId);

    // Build retention matrix
    const retentionMatrix: number[][] = [];
    for (const c of cohort.cohortData || []) {
      retentionMatrix.push(c.periods.map(p => p.percentage));
    }

    // Generate insights
    const insights: string[] = [];
    if (cohort.summary) {
      insights.push(`Average cohort size: ${cohort.summary.avg_cohort_size}`);
      insights.push(`Overall period 1 retention: ${cohort.summary.overall_retention[1]?.toFixed(1) || 'N/A'}%`);
      if (cohort.summary.best_cohort) {
        insights.push(`Best cohort: ${cohort.summary.best_cohort}`);
      }
      if (cohort.summary.worst_cohort) {
        insights.push(`Worst cohort: ${cohort.summary.worst_cohort}`);
      }
      const improvingTrends = cohort.summary.trends.filter(t => t.trend === 'improving').length;
      const decliningTrends = cohort.summary.trends.filter(t => t.trend === 'declining').length;
      insights.push(`${improvingTrends} periods improving, ${decliningTrends} declining`);
    }

    return {
      cohort,
      retention_matrix: retentionMatrix,
      insights,
    };
  }
}
