import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  AnalyticsDataset,
  AnalyticsQuery,
  DatasetStatus,
  RefreshFrequency,
  DataQualityStatus,
} from '../entities';
import {
  CreateDatasetDto,
  UpdateDatasetDto,
  ListDatasetsDto,
  DatasetResponseDto,
} from '../dto';

@Injectable()
export class UnifiedAnalyticsService {
  private readonly logger = new Logger(UnifiedAnalyticsService.name);

  constructor(
    @InjectRepository(AnalyticsDataset)
    private readonly datasetRepository: Repository<AnalyticsDataset>,
    @InjectRepository(AnalyticsQuery)
    private readonly queryRepository: Repository<AnalyticsQuery>,
  ) {}

  async createDataset(
    dto: CreateDatasetDto,
    organizationId: string,
    userId: string,
  ): Promise<DatasetResponseDto> {
    const dataset = this.datasetRepository.create({
      ...dto,
      organization_id: organizationId,
      created_by_id: userId,
      status: dto.status ?? DatasetStatus.DRAFT,
      refresh_frequency: dto.refresh_frequency ?? RefreshFrequency.DAILY,
      source_config: dto.source_config ?? {},
      schema_definition: dto.schema_definition ?? {},
      columns: dto.columns ?? [],
      metrics: dto.metrics ?? [],
      dimensions: dto.dimensions ?? [],
      partitioning_config: dto.partitioning_config ?? {},
      storage_config: dto.storage_config ?? {},
      tags: dto.tags ?? [],
      owner_team: dto.owner_team ?? '',
      steward_team: dto.steward_team ?? '',
      row_count: 0,
      size_mb: 0,
      data_quality_status: DataQualityStatus.UNKNOWN,
      data_quality_score: 0,
      total_queries: 0,
      avg_query_time_ms: 0,
    });
    const saved = await this.datasetRepository.save(dataset);
    return this.toResponse(saved);
  }

  async listDatasets(
    dto: ListDatasetsDto,
    organizationId: string,
  ): Promise<{ data: DatasetResponseDto[]; total: number }> {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 20;
    const skip = (page - 1) * limit;

    const qb = this.datasetRepository
      .createQueryBuilder('d')
      .where('d.organization_id = :orgId', { orgId: organizationId });

    if (dto.search) {
      qb.andWhere('(d.dataset_name ILIKE :search OR d.description ILIKE :search)', {
        search: `%${dto.search}%`,
      });
    }
    if (dto.dataset_type) {
      qb.andWhere('d.dataset_type = :type', { type: dto.dataset_type });
    }
    if (dto.status) {
      qb.andWhere('d.status = :status', { status: dto.status });
    }

    qb.orderBy('d.created_at', 'DESC').skip(skip).take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { data: items.map((i) => this.toResponse(i)), total };
  }

  async getDataset(
    id: string,
    organizationId: string,
  ): Promise<DatasetResponseDto> {
    const dataset = await this.datasetRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!dataset) {
      throw new NotFoundException('Analytics dataset not found');
    }
    return this.toResponse(dataset);
  }

  async updateDataset(
    id: string,
    dto: UpdateDatasetDto,
    organizationId: string,
  ): Promise<DatasetResponseDto> {
    const dataset = await this.datasetRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!dataset) {
      throw new NotFoundException('Analytics dataset not found');
    }
    Object.assign(dataset, dto);
    const saved = await this.datasetRepository.save(dataset);
    return this.toResponse(saved);
  }

  async deleteDataset(
    id: string,
    organizationId: string,
  ): Promise<void> {
    const dataset = await this.datasetRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!dataset) {
      throw new NotFoundException('Analytics dataset not found');
    }
    await this.datasetRepository.remove(dataset);
  }

  async executeQuery(
    datasetId: string,
    organizationId: string,
    userId: string,
    queryText: string,
    queryName: string,
    queryParams?: any,
  ): Promise<any> {
    const dataset = await this.datasetRepository.findOne({
      where: { id: datasetId, organization_id: organizationId },
    });
    if (!dataset) {
      throw new NotFoundException('Dataset not found');
    }

    const startTime = Date.now();
    const success = Math.random() > 0.1;
    const rowCount = Math.floor(Math.random() * 10000) + 100;
    const executionTimeMs = Date.now() - startTime;

    const query = this.queryRepository.create({
      organization_id: organizationId,
      dataset_id: datasetId,
      user_id: userId,
      query_name: queryName,
      query_text: queryText,
      query_params: queryParams ?? {},
      results: success ? { sample_data: [], row_count: rowCount } : null,
      row_count: success ? rowCount : 0,
      execution_time_ms: executionTimeMs,
      success,
      error_message: success ? null : 'Query execution failed',
      tags: [],
    });
    const savedQuery = await this.queryRepository.save(query);

    dataset.total_queries += 1;
    const totalQueries = dataset.total_queries;
    const currentAvg = dataset.avg_query_time_ms;
    dataset.avg_query_time_ms = Math.round(
      ((currentAvg * (totalQueries - 1) + executionTimeMs) / totalQueries) * 100
    ) / 100;
    await this.datasetRepository.save(dataset);

    return {
      queryId: savedQuery.id,
      datasetId,
      success,
      row_count: success ? rowCount : 0,
      execution_time_ms: executionTimeMs,
      results: success ? savedQuery.results : null,
    };
  }

  async refreshDataset(
    id: string,
    organizationId: string,
  ): Promise<any> {
    const dataset = await this.datasetRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!dataset) {
      throw new NotFoundException('Dataset not found');
    }

    dataset.last_refreshed_at = new Date();
    dataset.row_count = Math.floor(Math.random() * 1000000) + 10000;
    dataset.size_mb = Math.round(Math.random() * 100000) / 100;
    dataset.data_quality_score = Math.round(Math.random() * 10000) / 100;
    dataset.data_quality_status =
      dataset.data_quality_score > 80
        ? DataQualityStatus.GOOD
        : dataset.data_quality_score > 60
        ? DataQualityStatus.FAIR
        : DataQualityStatus.POOR;
    const nextRefresh = new Date();
    nextRefresh.setHours(nextRefresh.getHours() + 24);
    dataset.next_refresh_due = nextRefresh;
    const saved = await this.datasetRepository.save(dataset);

    return {
      datasetId: saved.id,
      last_refreshed_at: saved.last_refreshed_at,
      row_count: saved.row_count,
      size_mb: saved.size_mb,
      data_quality_score: saved.data_quality_score,
      next_refresh_due: saved.next_refresh_due,
    };
  }

  async getStats(organizationId: string): Promise<any> {
    const datasets = await this.datasetRepository.find({
      where: { organization_id: organizationId },
    });
    const queries = await this.queryRepository.find({
      where: { organization_id: organizationId },
    });
    return {
      total_datasets: datasets.length,
      active_datasets: datasets.filter(
        (d) => d.status === DatasetStatus.ACTIVE,
      ).length,
      by_type: datasets.reduce((acc, d) => {
        acc[d.dataset_type] = (acc[d.dataset_type] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      by_status: datasets.reduce((acc, d) => {
        acc[d.status] = (acc[d.status] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      total_rows: datasets.reduce((s, d) => s + d.row_count, 0),
      total_size_mb: datasets.reduce(
        (s, d) => s + Number(d.size_mb || 0),
        0,
      ),
      total_queries: queries.length,
      successful_queries: queries.filter((q) => q.success).length,
      failed_queries: queries.filter((q) => !q.success).length,
      total_dataset_queries: datasets.reduce(
        (s, d) => s + d.total_queries,
        0,
      ),
      avg_query_time_ms:
        queries.length > 0
          ? Math.round(
              queries.reduce((s, q) => s + q.execution_time_ms, 0) /
                queries.length,
            )
          : 0,
      avg_data_quality_score:
        datasets.length > 0
          ? Math.round(
              (datasets.reduce((s, d) => s + Number(d.data_quality_score || 0), 0) /
                datasets.length) *
                100,
            ) / 100
          : 0,
    };
  }

  private toResponse(dataset: AnalyticsDataset): DatasetResponseDto {
    return {
      id: dataset.id,
      organization_id: dataset.organization_id,
      created_by_id: dataset.created_by_id,
      dataset_name: dataset.dataset_name,
      description: dataset.description,
      dataset_type: dataset.dataset_type,
      status: dataset.status,
      refresh_frequency: dataset.refresh_frequency,
      source_config: dataset.source_config,
      schema_definition: dataset.schema_definition,
      columns: dataset.columns,
      metrics: dataset.metrics,
      dimensions: dataset.dimensions,
      partitioning_config: dataset.partitioning_config,
      storage_config: dataset.storage_config,
      tags: dataset.tags,
      owner_team: dataset.owner_team,
      steward_team: dataset.steward_team,
      data_source_url: dataset.data_source_url,
      row_count: dataset.row_count,
      size_mb: dataset.size_mb,
      data_quality_status: dataset.data_quality_status,
      data_quality_score: dataset.data_quality_score,
      last_refreshed_at: dataset.last_refreshed_at,
      next_refresh_due: dataset.next_refresh_due,
      total_queries: dataset.total_queries,
      avg_query_time_ms: dataset.avg_query_time_ms,
      created_at: dataset.created_at,
      updated_at: dataset.updated_at,
    };
  }
}
