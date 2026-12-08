import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, IsNull, Not, DeepPartial, FindOptionsWhere, FindOptionsOrder } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { v4 as uuidv4 } from 'uuid';

import {
  EventStream,
  EventSchema,
  SchemaCompatibilityCheck,
  StreamProcessor,
  ProcessorInstance,
  EventReplay,
  ReplayCheckpoint,
  DeadLetterQueue,
  DeadLetterRetryPolicy,
  ConsumerGroup,
  ConsumerGroupMember,
  ConsumerGroupOffset,
  EventCorrelation,
  CorrelationRule,
  EventStreamStatus,
  DeadLetterStatus,
  ReplayStatus,
} from '../entities';

@Injectable()
export class EventStreamingPlatformV2Service {
  private readonly logger = new Logger(EventStreamingPlatformV2Service.name);

  constructor(
    @InjectRepository(EventStream)
    private readonly eventStreamRepo: Repository<EventStream>,
    @InjectRepository(EventSchema)
    private readonly eventSchemaRepo: Repository<EventSchema>,
    @InjectRepository(SchemaCompatibilityCheck)
    private readonly schemaCompatibilityCheckRepo: Repository<SchemaCompatibilityCheck>,
    @InjectRepository(StreamProcessor)
    private readonly streamProcessorRepo: Repository<StreamProcessor>,
    @InjectRepository(ProcessorInstance)
    private readonly processorInstanceRepo: Repository<ProcessorInstance>,
    @InjectRepository(EventReplay)
    private readonly eventReplayRepo: Repository<EventReplay>,
    @InjectRepository(ReplayCheckpoint)
    private readonly replayCheckpointRepo: Repository<ReplayCheckpoint>,
    @InjectRepository(DeadLetterQueue)
    private readonly deadLetterQueueRepo: Repository<DeadLetterQueue>,
    @InjectRepository(DeadLetterRetryPolicy)
    private readonly deadLetterRetryPolicyRepo: Repository<DeadLetterRetryPolicy>,
    @InjectRepository(ConsumerGroup)
    private readonly consumerGroupRepo: Repository<ConsumerGroup>,
    @InjectRepository(ConsumerGroupMember)
    private readonly consumerGroupMemberRepo: Repository<ConsumerGroupMember>,
    @InjectRepository(ConsumerGroupOffset)
    private readonly consumerGroupOffsetRepo: Repository<ConsumerGroupOffset>,
    @InjectRepository(EventCorrelation)
    private readonly eventCorrelationRepo: Repository<EventCorrelation>,
    @InjectRepository(CorrelationRule)
    private readonly correlationRuleRepo: Repository<CorrelationRule>,
    private readonly eventEmitter: EventEmitter2,
    private readonly httpService: HttpService,
  ) {}

  // ============================================================
  // Event Streams
  // ============================================================

  async createEventStream(
    organizationId: string,
    createdBy: string,
    data: Partial<EventStream>,
  ): Promise<EventStream> {
    const stream = this.eventStreamRepo.create({
      ...data,
      organizationId,
      createdBy,
      status: data.status || EventStreamStatus.ACTIVE,
    });
    return this.eventStreamRepo.save(stream);
  }

  async findEventStream(id: string, organizationId: string): Promise<EventStream> {
    const stream = await this.eventStreamRepo.findOne({
      where: { id, organizationId },
    });
    if (!stream) {
      throw new NotFoundException(`Event stream ${id} not found`);
    }
    return stream;
  }

  async listEventStreams(
    organizationId: string,
    filters: { status?: EventStreamStatus; category?: string; page?: number; limit?: number } = {},
  ): Promise<{ data: EventStream[]; total: number }> {
    const query = this.eventStreamRepo.createQueryBuilder('stream')
      .where('stream.organizationId = :organizationId', { organizationId });

    if (filters.status) {
      query.andWhere('stream.status = :status', { status: filters.status });
    }
    if (filters.category) {
      query.andWhere('stream.category = :category', { category: filters.category });
    }

    const page = filters.page || 1;
    const limit = filters.limit || 25;

    query.orderBy('stream.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async updateEventStream(
    id: string,
    organizationId: string,
    data: Partial<EventStream>,
  ): Promise<EventStream> {
    const stream = await this.findEventStream(id, organizationId);
    Object.assign(stream, data);
    return this.eventStreamRepo.save(stream);
  }

  async deleteEventStream(id: string, organizationId: string): Promise<void> {
    const stream = await this.findEventStream(id, organizationId);
    stream.status = EventStreamStatus.ARCHIVED;
    await this.eventStreamRepo.save(stream);
  }

  // ============================================================
  // Event Schemas
  // ============================================================

  async createEventSchema(
    organizationId: string,
    createdBy: string,
    data: Partial<EventSchema>,
  ): Promise<EventSchema> {
    const schema = this.eventSchemaRepo.create({
      ...data,
      organizationId,
      createdBy,
    });
    return this.eventSchemaRepo.save(schema);
  }

  async findEventSchema(id: string, organizationId: string): Promise<EventSchema> {
    const schema = await this.eventSchemaRepo.findOne({
      where: { id, organizationId },
    });
    if (!schema) {
      throw new NotFoundException(`Event schema ${id} not found`);
    }
    return schema;
  }

  async listEventSchemas(
    organizationId: string,
    filters: { streamId?: string; page?: number; limit?: number } = {},
  ): Promise<{ data: EventSchema[]; total: number }> {
    const query = this.eventSchemaRepo.createQueryBuilder('schema')
      .where('schema.organizationId = :organizationId', { organizationId });

    if (filters.streamId) {
      query.andWhere('schema.streamId = :streamId', { streamId: filters.streamId });
    }

    const page = filters.page || 1;
    const limit = filters.limit || 25;

    query.orderBy('schema.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  // ============================================================
  // Stream Processors
  // ============================================================

  async createStreamProcessor(
    organizationId: string,
    createdBy: string,
    data: Partial<StreamProcessor>,
  ): Promise<StreamProcessor> {
    const processor = this.streamProcessorRepo.create({
      ...data,
      organizationId,
      createdBy,
    });
    return this.streamProcessorRepo.save(processor);
  }

  async findStreamProcessor(id: string, organizationId: string): Promise<StreamProcessor> {
    const processor = await this.streamProcessorRepo.findOne({
      where: { id, organizationId },
    });
    if (!processor) {
      throw new NotFoundException(`Stream processor ${id} not found`);
    }
    return processor;
  }

  async listStreamProcessors(
    organizationId: string,
    filters: { streamId?: string; status?: string; page?: number; limit?: number } = {},
  ): Promise<{ data: StreamProcessor[]; total: number }> {
    const query = this.streamProcessorRepo.createQueryBuilder('processor')
      .where('processor.organizationId = :organizationId', { organizationId });

    if (filters.streamId) {
      query.andWhere('processor.streamId = :streamId', { streamId: filters.streamId });
    }
    if (filters.status) {
      query.andWhere('processor.status = :status', { status: filters.status });
    }

    const page = filters.page || 1;
    const limit = filters.limit || 25;

    query.orderBy('processor.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  // ============================================================
  // Consumer Groups
  // ============================================================

  async createConsumerGroup(
    organizationId: string,
    createdBy: string,
    data: Partial<ConsumerGroup>,
  ): Promise<ConsumerGroup> {
    const group = this.consumerGroupRepo.create({
      ...data,
      organizationId,
      createdBy,
    });
    return this.consumerGroupRepo.save(group);
  }

  async findConsumerGroup(id: string, organizationId: string): Promise<ConsumerGroup> {
    const group = await this.consumerGroupRepo.findOne({
      where: { id, organizationId },
    });
    if (!group) {
      throw new NotFoundException(`Consumer group ${id} not found`);
    }
    return group;
  }

  async listConsumerGroups(
    organizationId: string,
    filters: { streamId?: string; page?: number; limit?: number } = {},
  ): Promise<{ data: ConsumerGroup[]; total: number }> {
    const query = this.consumerGroupRepo.createQueryBuilder('group')
      .where('group.organizationId = :organizationId', { organizationId });

    if (filters.streamId) {
      query.andWhere('group.streamId = :streamId', { streamId: filters.streamId });
    }

    const page = filters.page || 1;
    const limit = filters.limit || 25;

    query.orderBy('group.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  // ============================================================
  // Dead Letter Queue
  // ============================================================

  async listDeadLetterQueue(
    organizationId: string,
    filters: { streamId?: string; processorId?: string; page?: number; limit?: number } = {},
  ): Promise<{ data: DeadLetterQueue[]; total: number }> {
    const query = this.deadLetterQueueRepo.createQueryBuilder('dlq')
      .where('dlq.organizationId = :organizationId', { organizationId });

    if (filters.streamId) {
      query.andWhere('dlq.streamId = :streamId', { streamId: filters.streamId });
    }
    if (filters.processorId) {
      query.andWhere('dlq.processorId = :processorId', { processorId: filters.processorId });
    }

    const page = filters.page || 1;
    const limit = filters.limit || 25;

    query.orderBy('dlq.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async retryDeadLetter(
    id: string,
    organizationId: string,
  ): Promise<DeadLetterQueue> {
    const dlq = await this.deadLetterQueueRepo.findOne({
      where: { id, organizationId },
    });
    if (!dlq) {
      throw new NotFoundException(`Dead letter ${id} not found`);
    }
    dlq.retryCount += 1;
    dlq.lastRetryAt = new Date();
    dlq.status = DeadLetterStatus.RETRYING;
    return this.deadLetterQueueRepo.save(dlq);
  }

  // ============================================================
  // Event Replay
  // ============================================================

  async createEventReplay(
    organizationId: string,
    createdBy: string,
    data: Partial<EventReplay>,
  ): Promise<EventReplay> {
    const replay = this.eventReplayRepo.create({
      ...data,
      organizationId,
      createdBy,
      status: ReplayStatus.PENDING,
    });
    return this.eventReplayRepo.save(replay);
  }

  async findEventReplay(id: string, organizationId: string): Promise<EventReplay> {
    const replay = await this.eventReplayRepo.findOne({
      where: { id, organizationId },
    });
    if (!replay) {
      throw new NotFoundException(`Event replay ${id} not found`);
    }
    return replay;
  }

  // ============================================================
  // Scheduled Jobs
  // ============================================================

  @Cron(CronExpression.EVERY_5_MINUTES)
  async processDeadLetters(): Promise<void> {
    this.logger.debug('Processing dead letter queue...');
    // Implementation for processing dead letters
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async checkProcessorHealth(): Promise<void> {
    this.logger.debug('Checking processor health...');
    // Implementation for checking processor health
  }
}