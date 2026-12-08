import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  NlQuery,
  NlQuerySavedResult,
  QueryType,
  QueryStatus,
  DataSourceType,
} from '../entities';
import {
  CreateQueryDto,
  UpdateQueryDto,
  ListQueriesDto,
  QueryResponseDto,
} from '../dto';

@Injectable()
export class NaturalLanguageQueryEngineService {
  private readonly logger = new Logger(NaturalLanguageQueryEngineService.name);

  constructor(
    @InjectRepository(NlQuery)
    private readonly queryRepository: Repository<NlQuery>,
    @InjectRepository(NlQuerySavedResult)
    private readonly savedResultRepository: Repository<NlQuerySavedResult>,
  ) {}

  async createQuery(
    dto: CreateQueryDto,
    organizationId: string,
    userId: string,
  ): Promise<QueryResponseDto> {
    const query = this.queryRepository.create({
      ...dto,
      organization_id: organizationId,
      user_id: userId,
      status: dto.status ?? QueryStatus.PENDING,
      data_sources: dto.data_sources ?? [DataSourceType.POSTGRESQL],
      schema_context: dto.schema_context ?? {},
      query_parameters: dto.query_parameters ?? {},
      results: {},
      columns: [],
      row_count: 0,
      execution_time_ms: 0,
      confidence_score: 0,
      suggested_visualizations: [],
      is_favorite: dto.is_favorite ?? false,
      tags: dto.tags ?? '',
    });
    const saved = await this.queryRepository.save(query);
    return this.toResponse(saved);
  }

  async listQueries(
    dto: ListQueriesDto,
    organizationId: string,
  ): Promise<{ data: QueryResponseDto[]; total: number }> {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 20;
    const skip = (page - 1) * limit;

    const qb = this.queryRepository
      .createQueryBuilder('q')
      .where('q.organization_id = :orgId', { orgId: organizationId });

    if (dto.search) {
      qb.andWhere('q.natural_language_query ILIKE :search', {
        search: `%${dto.search}%`,
      });
    }
    if (dto.query_type) {
      qb.andWhere('q.query_type = :type', { type: dto.query_type });
    }
    if (dto.status) {
      qb.andWhere('q.status = :status', { status: dto.status });
    }

    qb.orderBy('q.created_at', 'DESC').skip(skip).take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { data: items.map((i) => this.toResponse(i)), total };
  }

  async getQuery(
    id: string,
    organizationId: string,
  ): Promise<QueryResponseDto> {
    const query = await this.queryRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!query) {
      throw new NotFoundException('Natural language query not found');
    }
    return this.toResponse(query);
  }

  async updateQuery(
    id: string,
    dto: UpdateQueryDto,
    organizationId: string,
  ): Promise<QueryResponseDto> {
    const query = await this.queryRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!query) {
      throw new NotFoundException('Natural language query not found');
    }
    Object.assign(query, dto);
    const saved = await this.queryRepository.save(query);
    return this.toResponse(saved);
  }

  async deleteQuery(
    id: string,
    organizationId: string,
  ): Promise<void> {
    const query = await this.queryRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!query) {
      throw new NotFoundException('Natural language query not found');
    }
    await this.queryRepository.remove(query);
  }

  async executeQuery(
    id: string,
    organizationId: string,
    userId: string,
  ): Promise<any> {
    const query = await this.queryRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!query) {
      throw new NotFoundException('Natural language query not found');
    }

    const startTime = Date.now();
    const success = Math.random() > 0.1;
    const rowCount = Math.floor(Math.random() * 1000) + 1;
    const columns = [
      { name: 'id', type: 'integer' },
      { name: 'name', type: 'string' },
      { name: 'value', type: 'decimal' },
      { name: 'created_at', type: 'timestamp' },
    ];

    const results = [];
    for (let i = 0; i < Math.min(rowCount, 10); i++) {
      results.push({
        id: i + 1,
        name: `Item ${i + 1}`,
        value: Math.round(Math.random() * 10000) / 100,
        created_at: new Date(),
      });
    }

    const confidenceScore = Math.round(Math.random() * 10000) / 100;
    const executionTimeMs = Date.now() - startTime;

    // `results` / `columns` are nested jsonb payloads; the cast keeps TypeORM's
    // update overload on the single-entity form.
    await this.queryRepository.update(id, {
      status: success ? QueryStatus.COMPLETED : QueryStatus.FAILED,
      generated_sql: success
        ? `SELECT * FROM data_table WHERE organization_id = '${organizationId}' LIMIT 100`
        : null,
      results: success ? results : null,
      columns: success ? columns : [],
      row_count: success ? rowCount : 0,
      execution_time_ms: executionTimeMs,
      error_message: success ? null : 'Query execution failed',
      confidence_score: success ? confidenceScore : 0,
    } as Record<string, any>);

    return {
      queryId: id,
      status: success ? QueryStatus.COMPLETED : QueryStatus.FAILED,
      generated_sql: success ? query.generated_sql : null,
      row_count: success ? rowCount : 0,
      execution_time_ms: executionTimeMs,
      confidence_score: confidenceScore,
      sample_results: results,
    };
  }

  async saveResult(
    queryId: string,
    organizationId: string,
    name: string,
    resultData: any,
    columns: any[],
    rowCount: number,
    description?: string,
    chartType?: string,
    chartConfig?: any,
    isPublic?: boolean,
  ): Promise<any> {
    const query = await this.queryRepository.findOne({
      where: { id: queryId, organization_id: organizationId },
    });
    if (!query) {
      throw new NotFoundException('Query not found');
    }

    const savedResult = this.savedResultRepository.create({
      organization_id: organizationId,
      query_id: queryId,
      name,
      description,
      result_data: resultData,
      columns,
      row_count: rowCount,
      chart_type: chartType,
      chart_config: chartConfig ?? {},
      access_count: 0,
      is_public: isPublic ?? false,
    });
    const saved = await this.savedResultRepository.save(savedResult);
    return saved;
  }

  async getStats(organizationId: string): Promise<any> {
    const queries = await this.queryRepository.find({
      where: { organization_id: organizationId },
    });
    return {
      total_queries: queries.length,
      by_status: queries.reduce((acc, q) => {
        acc[q.status] = (acc[q.status] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      by_type: queries.reduce((acc, q) => {
        acc[q.query_type] = (acc[q.query_type] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      completed_queries: queries.filter(
        (q) => q.status === QueryStatus.COMPLETED,
      ).length,
      failed_queries: queries.filter(
        (q) => q.status === QueryStatus.FAILED,
      ).length,
      avg_confidence_score:
        queries.length > 0
          ? Math.round(
              (queries.reduce((s, q) => s + Number(q.confidence_score || 0), 0) /
                queries.length) *
                100,
            ) / 100
          : 0,
      total_rows_returned: queries.reduce(
        (s, q) => s + q.row_count,
        0,
      ),
      avg_execution_time_ms:
        queries.length > 0
          ? Math.round(
              queries.reduce((s, q) => s + q.execution_time_ms, 0) /
                queries.length,
            )
          : 0,
      favorite_queries: queries.filter((q) => q.is_favorite).length,
    };
  }

  private toResponse(query: NlQuery): QueryResponseDto {
    return {
      id: query.id,
      organization_id: query.organization_id,
      user_id: query.user_id,
      natural_language_query: query.natural_language_query,
      generated_sql: query.generated_sql,
      query_type: query.query_type,
      status: query.status,
      data_sources: query.data_sources,
      schema_context: query.schema_context,
      query_parameters: query.query_parameters,
      results: query.results,
      columns: query.columns,
      row_count: query.row_count,
      execution_time_ms: query.execution_time_ms,
      error_message: query.error_message,
      confidence_score: query.confidence_score,
      suggested_visualizations: query.suggested_visualizations,
      is_favorite: query.is_favorite,
      tags: query.tags,
      created_at: query.created_at,
      updated_at: query.updated_at,
    };
  }
}
