import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  ESGMetric,
  ESGMetricSnapshot,
  ESGMetricStatus,
  ESGDataSource,
  ESGPillar,
} from '../entities';
import {
  CreateMetricDto,
  UpdateMetricDto,
  ListMetricsDto,
  MetricResponseDto,
} from '../dto';

@Injectable()
export class ESGIntelligencePlatformService {
  private readonly logger = new Logger(ESGIntelligencePlatformService.name);

  constructor(
    @InjectRepository(ESGMetric)
    private readonly metricRepository: Repository<ESGMetric>,
    @InjectRepository(ESGMetricSnapshot)
    private readonly snapshotRepository: Repository<ESGMetricSnapshot>,
  ) {}

  async createMetric(
    dto: CreateMetricDto,
    organizationId: string,
    userId: string,
  ): Promise<MetricResponseDto> {
    const metric = this.metricRepository.create({
      ...dto,
      organization_id: organizationId,
      created_by_id: userId,
      status: dto.status ?? ESGMetricStatus.DRAFT,
      data_source: dto.data_source ?? ESGDataSource.MANUAL,
      current_value: dto.current_value ?? 0,
      target_value: dto.target_value ?? 0,
      baseline_value: dto.baseline_value ?? 0,
      calculation_methodology: dto.calculation_methodology ?? {},
      data_points: dto.data_points ?? [],
      thresholds: dto.thresholds ?? [],
      reporting_frameworks: dto.reporting_frameworks ?? {},
      tags: dto.tags ?? [],
      owners: dto.owners ?? [],
      update_frequency_days: dto.update_frequency_days ?? 30,
      data_quality_score: 0,
    });
    const saved = await this.metricRepository.save(metric);
    return this.toResponse(saved);
  }

  async listMetrics(
    dto: ListMetricsDto,
    organizationId: string,
  ): Promise<{ data: MetricResponseDto[]; total: number }> {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 20;
    const skip = (page - 1) * limit;

    const qb = this.metricRepository
      .createQueryBuilder('m')
      .where('m.organization_id = :orgId', { orgId: organizationId });

    if (dto.search) {
      qb.andWhere('(m.name ILIKE :search OR m.description ILIKE :search)', {
        search: `%${dto.search}%`,
      });
    }
    if (dto.pillar) {
      qb.andWhere('m.pillar = :pillar', { pillar: dto.pillar });
    }
    if (dto.category) {
      qb.andWhere('m.category = :category', { category: dto.category });
    }
    if (dto.status) {
      qb.andWhere('m.status = :status', { status: dto.status });
    }

    qb.orderBy('m.created_at', 'DESC').skip(skip).take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { data: items.map((i) => this.toResponse(i)), total };
  }

  async getMetric(
    id: string,
    organizationId: string,
  ): Promise<MetricResponseDto> {
    const metric = await this.metricRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!metric) {
      throw new NotFoundException('ESG metric not found');
    }
    return this.toResponse(metric);
  }

  async updateMetric(
    id: string,
    dto: UpdateMetricDto,
    organizationId: string,
  ): Promise<MetricResponseDto> {
    const metric = await this.metricRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!metric) {
      throw new NotFoundException('ESG metric not found');
    }
    Object.assign(metric, dto);
    const saved = await this.metricRepository.save(metric);
    return this.toResponse(saved);
  }

  async deleteMetric(
    id: string,
    organizationId: string,
  ): Promise<void> {
    const metric = await this.metricRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!metric) {
      throw new NotFoundException('ESG metric not found');
    }
    await this.metricRepository.remove(metric);
  }

  async recordValue(
    metricId: string,
    organizationId: string,
    value: number,
    snapshotDate: Date,
    source?: string,
    metadata?: any,
  ): Promise<any> {
    const metric = await this.metricRepository.findOne({
      where: { id: metricId, organization_id: organizationId },
    });
    if (!metric) {
      throw new NotFoundException('ESG metric not found');
    }

    const snapshot = this.snapshotRepository.create({
      organization_id: organizationId,
      metric_id: metricId,
      value,
      snapshot_date: snapshotDate,
      metadata: metadata ?? {},
      source,
    });
    const savedSnapshot = await this.snapshotRepository.save(snapshot);

    metric.current_value = value;
    metric.measurement_date = snapshotDate;
    metric.last_updated_at = new Date();
    await this.metricRepository.save(metric);

    return {
      snapshotId: savedSnapshot.id,
      metricId,
      value,
      snapshot_date: snapshotDate,
    };
  }

  async getStats(organizationId: string): Promise<any> {
    const metrics = await this.metricRepository.find({
      where: { organization_id: organizationId },
    });
    const snapshots = await this.snapshotRepository.find({
      where: { organization_id: organizationId },
    });
    return {
      total_metrics: metrics.length,
      active_metrics: metrics.filter(
        (m) => m.status === ESGMetricStatus.ACTIVE,
      ).length,
      by_pillar: metrics.reduce((acc, m) => {
        acc[m.pillar] = (acc[m.pillar] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      by_category: metrics.reduce((acc, m) => {
        acc[m.category] = (acc[m.category] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      by_status: metrics.reduce((acc, m) => {
        acc[m.status] = (acc[m.status] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      total_snapshots: snapshots.length,
      avg_data_quality_score:
        metrics.length > 0
          ? Math.round(
              (metrics.reduce((s, m) => s + Number(m.data_quality_score || 0), 0) /
                metrics.length) *
                100,
            ) / 100
          : 0,
      metrics_with_targets: metrics.filter(
        (m) => Number(m.target_value || 0) > 0,
      ).length,
      metrics_on_track:
        metrics.filter(
          (m) =>
            Number(m.current_value || 0) <= Number(m.target_value || 0) ||
            Number(m.target_value || 0) === 0,
        ).length,
    };
  }

  private toResponse(metric: ESGMetric): MetricResponseDto {
    return {
      id: metric.id,
      organization_id: metric.organization_id,
      created_by_id: metric.created_by_id,
      name: metric.name,
      description: metric.description,
      pillar: metric.pillar,
      category: metric.category,
      status: metric.status,
      data_source: metric.data_source,
      unit_of_measure: metric.unit_of_measure,
      current_value: metric.current_value,
      target_value: metric.target_value,
      baseline_value: metric.baseline_value,
      measurement_date: metric.measurement_date,
      target_date: metric.target_date,
      calculation_methodology: metric.calculation_methodology,
      data_points: metric.data_points,
      thresholds: metric.thresholds,
      reporting_frameworks: metric.reporting_frameworks,
      tags: metric.tags,
      owners: metric.owners,
      update_frequency_days: metric.update_frequency_days,
      data_quality_score: metric.data_quality_score,
      last_updated_by: metric.last_updated_by,
      last_updated_at: metric.last_updated_at,
      created_at: metric.created_at,
      updated_at: metric.updated_at,
    };
  }
}
