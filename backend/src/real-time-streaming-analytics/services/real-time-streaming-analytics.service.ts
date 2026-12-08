import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  StreamPipeline,
  StreamMetric,
  PipelineStatus,
  StreamSourceType,
} from '../entities';
import {
  CreatePipelineDto,
  UpdatePipelineDto,
  ListPipelinesDto,
  PipelineResponseDto,
} from '../dto';

@Injectable()
export class RealTimeStreamingAnalyticsService {
  private readonly logger = new Logger(RealTimeStreamingAnalyticsService.name);

  constructor(
    @InjectRepository(StreamPipeline)
    private readonly pipelineRepository: Repository<StreamPipeline>,
    @InjectRepository(StreamMetric)
    private readonly metricRepository: Repository<StreamMetric>,
  ) {}

  async createPipeline(
    dto: CreatePipelineDto,
    organizationId: string,
    userId: string,
  ): Promise<PipelineResponseDto> {
    const pipeline = this.pipelineRepository.create({
      ...dto,
      organization_id: organizationId,
      created_by_id: userId,
      status: dto.status ?? PipelineStatus.DRAFT,
      source_config: dto.source_config ?? {},
      processors: dto.processors ?? [],
      sink_config: dto.sink_config ?? {},
      window_config: dto.window_config ?? {},
      scaling_config: dto.scaling_config ?? {},
      fault_tolerance_config: dto.fault_tolerance_config ?? {},
      max_parallelism: dto.max_parallelism ?? 1,
      current_parallelism: 0,
      total_events_processed: 0,
      total_events_failed: 0,
      events_per_second: 0,
      avg_latency_ms: 0,
    });
    const saved = await this.pipelineRepository.save(pipeline);
    return this.toResponse(saved);
  }

  async listPipelines(
    dto: ListPipelinesDto,
    organizationId: string,
  ): Promise<{ data: PipelineResponseDto[]; total: number }> {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 20;
    const skip = (page - 1) * limit;

    const qb = this.pipelineRepository
      .createQueryBuilder('p')
      .where('p.organization_id = :orgId', { orgId: organizationId });

    if (dto.search) {
      qb.andWhere('(p.pipeline_name ILIKE :search OR p.description ILIKE :search)', {
        search: `%${dto.search}%`,
      });
    }
    if (dto.stream_source_type) {
      qb.andWhere('p.stream_source_type = :type', { type: dto.stream_source_type });
    }
    if (dto.status) {
      qb.andWhere('p.status = :status', { status: dto.status });
    }

    qb.orderBy('p.created_at', 'DESC').skip(skip).take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { data: items.map((i) => this.toResponse(i)), total };
  }

  async getPipeline(
    id: string,
    organizationId: string,
  ): Promise<PipelineResponseDto> {
    const pipeline = await this.pipelineRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!pipeline) {
      throw new NotFoundException('Stream pipeline not found');
    }
    return this.toResponse(pipeline);
  }

  async updatePipeline(
    id: string,
    dto: UpdatePipelineDto,
    organizationId: string,
  ): Promise<PipelineResponseDto> {
    const pipeline = await this.pipelineRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!pipeline) {
      throw new NotFoundException('Stream pipeline not found');
    }
    Object.assign(pipeline, dto);
    const saved = await this.pipelineRepository.save(pipeline);
    return this.toResponse(saved);
  }

  async deletePipeline(
    id: string,
    organizationId: string,
  ): Promise<void> {
    const pipeline = await this.pipelineRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!pipeline) {
      throw new NotFoundException('Stream pipeline not found');
    }
    await this.pipelineRepository.remove(pipeline);
  }

  async startPipeline(
    id: string,
    organizationId: string,
  ): Promise<any> {
    const pipeline = await this.pipelineRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!pipeline) {
      throw new NotFoundException('Stream pipeline not found');
    }
    if (pipeline.status === PipelineStatus.ACTIVE) {
      throw new BadRequestException('Pipeline is already active');
    }

    pipeline.status = PipelineStatus.ACTIVE;
    pipeline.started_at = new Date();
    pipeline.current_parallelism = pipeline.max_parallelism;
    const saved = await this.pipelineRepository.save(pipeline);

    return {
      pipelineId: saved.id,
      status: saved.status,
      started_at: saved.started_at,
      current_parallelism: saved.current_parallelism,
    };
  }

  async stopPipeline(
    id: string,
    organizationId: string,
  ): Promise<any> {
    const pipeline = await this.pipelineRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!pipeline) {
      throw new NotFoundException('Stream pipeline not found');
    }
    if (pipeline.status !== PipelineStatus.ACTIVE) {
      throw new BadRequestException('Pipeline is not active');
    }

    pipeline.status = PipelineStatus.INACTIVE;
    pipeline.stopped_at = new Date();
    pipeline.current_parallelism = 0;
    const saved = await this.pipelineRepository.save(pipeline);

    return {
      pipelineId: saved.id,
      status: saved.status,
      stopped_at: saved.stopped_at,
    };
  }

  async ingestEvent(
    pipelineId: string,
    organizationId: string,
    eventData: any,
    eventType: string,
    timestamp?: Date,
  ): Promise<any> {
    const pipeline = await this.pipelineRepository.findOne({
      where: { id: pipelineId, organization_id: organizationId },
    });
    if (!pipeline) {
      throw new NotFoundException('Pipeline not found');
    }
    if (pipeline.status !== PipelineStatus.ACTIVE) {
      throw new BadRequestException('Pipeline is not active');
    }

    const startTime = Date.now();
    const success = Math.random() > 0.05;

    pipeline.total_events_processed += 1;
    if (!success) {
      pipeline.total_events_failed += 1;
    }
    pipeline.events_per_second = Math.round(Math.random() * 10000) / 100;
    pipeline.avg_latency_ms = Math.round(Math.random() * 10000) / 100;
    pipeline.last_event_at = new Date();
    await this.pipelineRepository.save(pipeline);

    const metric = this.metricRepository.create({
      organization_id: organizationId,
      pipeline_id: pipelineId,
      metric_name: 'event_processed',
      metric_value: success ? 1 : 0,
      dimensions: { event_type: eventType },
      timestamp: timestamp ?? new Date(),
      tags: { pipeline_id: pipelineId, success: String(success) },
    });
    await this.metricRepository.save(metric);

    return {
      pipelineId,
      event_type: eventType,
      success,
      processed_at: new Date(),
      duration_ms: Date.now() - startTime,
    };
  }

  async getStats(organizationId: string): Promise<any> {
    const pipelines = await this.pipelineRepository.find({
      where: { organization_id: organizationId },
    });
    const metrics = await this.metricRepository.find({
      where: { organization_id: organizationId },
    });
    return {
      total_pipelines: pipelines.length,
      active_pipelines: pipelines.filter(
        (p) => p.status === PipelineStatus.ACTIVE,
      ).length,
      by_status: pipelines.reduce((acc, p) => {
        acc[p.status] = (acc[p.status] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      by_source_type: pipelines.reduce((acc, p) => {
        acc[p.stream_source_type] = (acc[p.stream_source_type] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      total_events_processed: pipelines.reduce(
        (s, p) => s + p.total_events_processed,
        0,
      ),
      total_events_failed: pipelines.reduce(
        (s, p) => s + p.total_events_failed,
        0,
      ),
      total_events_per_second: pipelines.reduce(
        (s, p) => s + Number(p.events_per_second || 0),
        0,
      ),
      avg_latency_ms:
        pipelines.length > 0
          ? Math.round(
              (pipelines.reduce((s, p) => s + Number(p.avg_latency_ms || 0), 0) /
                pipelines.length) *
                100,
            ) / 100
          : 0,
      total_metrics: metrics.length,
    };
  }

  private toResponse(pipeline: StreamPipeline): PipelineResponseDto {
    return {
      id: pipeline.id,
      organization_id: pipeline.organization_id,
      created_by_id: pipeline.created_by_id,
      pipeline_name: pipeline.pipeline_name,
      description: pipeline.description,
      stream_source_type: pipeline.stream_source_type,
      status: pipeline.status,
      source_config: pipeline.source_config,
      processors: pipeline.processors,
      sink_config: pipeline.sink_config,
      window_config: pipeline.window_config,
      scaling_config: pipeline.scaling_config,
      fault_tolerance_config: pipeline.fault_tolerance_config,
      max_parallelism: pipeline.max_parallelism,
      current_parallelism: pipeline.current_parallelism,
      total_events_processed: pipeline.total_events_processed,
      total_events_failed: pipeline.total_events_failed,
      events_per_second: pipeline.events_per_second,
      avg_latency_ms: pipeline.avg_latency_ms,
      last_event_at: pipeline.last_event_at,
      started_at: pipeline.started_at,
      stopped_at: pipeline.stopped_at,
      created_at: pipeline.created_at,
      updated_at: pipeline.updated_at,
    };
  }
}
