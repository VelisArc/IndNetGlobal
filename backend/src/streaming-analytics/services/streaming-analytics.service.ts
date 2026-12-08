import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { StreamProcessor, EventStore, ProcessorStatus, EventStoreStatus } from '../entities';
import { CreateStreamProcessorDto } from '../dto';
import * as crypto from 'crypto';

@Injectable()
export class StreamingAnalyticsService {
  private readonly logger = new Logger(StreamingAnalyticsService.name);

  constructor(
    @InjectRepository(StreamProcessor)
    private readonly processorRepo: Repository<StreamProcessor>,
    @InjectRepository(EventStore)
    private readonly eventStoreRepo: Repository<EventStore>,
  ) {}

  async createProcessor(
    organizationId: string,
    data: CreateStreamProcessorDto,
  ): Promise<StreamProcessor> {
    const processor = this.processorRepo.create({
      organization_id: organizationId,
      name: data.name,
      description: data.description,
      processor_type: data.processor_type,
      status: ProcessorStatus.INACTIVE,
      connection_config: data.connection_config,
      topics: data.topics.map(t => ({
        name: t.name,
        partitions: t.partitions || 1,
        replication_factor: t.replication_factor || 3,
        retention_hours: t.retention_hours || 168,
      })),
      stream_processors: data.stream_processors,
      event_time_config: data.event_time_config || {
        source_field: 'timestamp',
        timestamp_format: 'epoch',
        out_of_orderness_tolerance_ms: 60000,
        allowed_lateness_ms: 86400000,
      },
      windowing: data.windowing,
      alert_rules: data.alert_rules || [],
      schema_validation: data.schema_validation || {
        enabled: false,
        strict_mode: true,
      },
      dead_letter_config: data.dead_letter_config || {
        enabled: false,
        max_retries: 3,
        retry_backoff_ms: 1000,
      },
      metrics: {
        message_rate_per_sec: 0,
        avg_processing_time_ms: 0,
        error_rate: 0,
        throughput_bytes_per_sec: 0,
      },
      security: {
        encryption_at_rest: true,
        encryption_in_transit: true,
        access_control: [],
      },
    });

    return this.processorRepo.save(processor);
  }

  async getProcessors(
    organizationId: string,
    options: { status?: ProcessorStatus; type?: string; page?: number; limit?: number } = {},
  ): Promise<{ data: StreamProcessor[]; total: number }> {
    const { status, type, page = 1, limit = 20 } = options;

    const qb = this.processorRepo
      .createQueryBuilder('p')
      .where('p.organization_id = :orgId', { orgId: organizationId });

    if (status) qb.andWhere('p.status = :status', { status });
    if (type) qb.andWhere('p.processor_type = :type', { type });

    const [data, total] = await qb
      .orderBy('p.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return { data, total };
  }

  async getProcessor(
    organizationId: string,
    processorId: string,
  ): Promise<StreamProcessor> {
    const processor = await this.processorRepo.findOne({
      where: { id: processorId, organization_id: organizationId },
    });

    if (!processor) {
      throw new NotFoundException('Stream processor not found');
    }

    return processor;
  }

  async updateProcessor(
    organizationId: string,
    processorId: string,
    data: Partial<{ status: ProcessorStatus; name: string; description: string }>,
  ): Promise<StreamProcessor> {
    const processor = await this.getProcessor(organizationId, processorId);
    Object.assign(processor, data);
    return this.processorRepo.save(processor);
  }

  async deleteProcessor(organizationId: string, processorId: string): Promise<void> {
    const processor = await this.getProcessor(organizationId, processorId);
    await this.processorRepo.remove(processor);
  }

  async startProcessor(organizationId: string, processorId: string): Promise<void> {
    const processor = await this.getProcessor(organizationId, processorId);
    processor.status = ProcessorStatus.ACTIVE;
    processor.started_at = new Date();
    processor.last_heartbeat = new Date();
    await this.processorRepo.save(processor);
  }

  async stopProcessor(organizationId: string, processorId: string): Promise<void> {
    const processor = await this.getProcessor(organizationId, processorId);
    processor.status = ProcessorStatus.INACTIVE;
    await this.processorRepo.save(processor);
  }

  async getProcessorMetrics(
    organizationId: string,
    processorId: string,
    options: { hours?: number } = {},
  ): Promise<any> {
    const processor = await this.getProcessor(organizationId, processorId);

    return {
      processor: processor.name,
      type: processor.processor_type,
      status: processor.status,
      metrics: processor.metrics,
      consumers: processor.consumers || [],
      producers: processor.producers || [],
      topics: processor.topics,
      alert_rules_count: processor.alert_rules?.length || 0,
      last_heartbeat: processor.last_heartbeat,
      current_lag: processor.current_lag,
    };
  }

  async createEventStore(
    organizationId: string,
    data: {
      name: string;
      description?: string;
      stream_name: string;
      partitions?: number;
      retention_hours?: number;
      schema?: any;
    },
  ): Promise<EventStore> {
    const store = this.eventStoreRepo.create({
      organization_id: organizationId,
      name: data.name,
      description: data.description,
      stream_name: data.stream_name,
      partitions: data.partitions || 1,
      retention_hours: data.retention_hours || 168,
      schema: data.schema || { type: 'json' },
      status: EventStoreStatus.ACTIVE,
      analytics: {
        total_events: 0,
        total_bytes: 0,
        daily_active_consumers: 0,
        peak_throughput_bps: 0,
        avg_lag_ms: 0,
        retention_compliance: 100,
      },
      producers: [],
      consumers: [],
      index_config: {
        enabled: false,
        fields: [],
        type: 'btree',
      },
      access_control: {
        read_groups: [],
        write_groups: [],
        admin_groups: [],
        audit_logging_enabled: true,
      },
    });

    return this.eventStoreRepo.save(store);
  }

  async getEventStores(
    organizationId: string,
    options: { status?: EventStoreStatus; page?: number; limit?: number } = {},
  ): Promise<{ data: EventStore[]; total: number }> {
    const { status, page = 1, limit = 20 } = options;

    const qb = this.eventStoreRepo
      .createQueryBuilder('e')
      .where('e.organization_id = :orgId', { orgId: organizationId });

    if (status) qb.andWhere('e.status = :status', { status });

    const [data, total] = await qb
      .orderBy('e.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return { data, total };
  }

  async getEventStore(organizationId: string, storeId: string): Promise<EventStore> {
    const store = await this.eventStoreRepo.findOne({
      where: { id: storeId, organization_id: organizationId },
    });

    if (!store) {
      throw new NotFoundException('Event store not found');
    }

    return store;
  }

  async queryEvents(
    organizationId: string,
    storeId: string,
    query: {
      fromOffset?: number;
      toOffset?: number;
      startTime?: Date;
      endTime?: Date;
      partition?: number;
      limit?: number;
      where?: Record<string, any>;
    },
  ): Promise<{ events: any[]; metadata: any }> {
    const store = await this.getEventStore(organizationId, storeId);

    return {
      events: [],
      metadata: {
        stream: store.stream_name,
        partitions: store.partitions,
        total_events: store.analytics?.total_events || 0,
        query: query,
        result_size: 0,
      },
    };
  }

  async getStoreMetrics(
    organizationId: string,
    storeId: string,
    options: { hours?: number } = {},
  ): Promise<any> {
    const store = await this.getEventStore(organizationId, storeId);

    return {
      store: store.name,
      stream_name: store.stream_name,
      status: store.status,
      partitions: store.partitions,
      retention: {
        hours: store.retention_hours,
        bytes: store.retention_bytes,
      },
      analytics: store.analytics,
      producers: store.producers?.length || 0,
      consumers: store.consumers?.length || 0,
      schema: store.schema,
    };
  }

  async getIngestionStats(
    organizationId: string,
    hours = 24,
  ): Promise<{
    total_events: number;
    total_bytes: number;
    ingestion_rate_per_sec: number;
  }> {
    const stores = await this.eventStoreRepo.find({
      where: { organization_id: organizationId, status: EventStoreStatus.ACTIVE },
    });

    const totalEvents = stores.reduce((sum, s) => sum + (s.analytics?.total_events || 0), 0);
    const totalBytes = stores.reduce((sum, s) => sum + (s.analytics?.total_bytes || 0), 0);

    return {
      total_events: totalEvents,
      total_bytes: totalBytes,
      ingestion_rate_per_sec: totalBytes / (hours * 3600),
    };
  }

  async replayEvents(
    organizationId: string,
    storeId: string,
    fromOffset: number,
    toOffset?: number,
    targetProcessorId?: string,
  ): Promise<{ replayed: number; errors: number }> {
    return {
      replayed: 0,
      errors: 0,
    };
  }

  async exportStream(
    storeId: string,
    query: {
      format?: 'json' | 'avro' | 'parquet';
      fromOffset: number;
      toOffset: number;
    },
  ): Promise<{ exportId: string; downloadUrl?: string }> {
    return {
      exportId: crypto.randomUUID(),
      downloadUrl: undefined,
    };
  }
}