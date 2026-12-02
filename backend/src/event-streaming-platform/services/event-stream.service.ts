import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, ILike } from 'typeorm';
import { EventStream, EventStreamType, EventStreamStatus, EventSerializationFormat } from '../entities/event-stream.entity';
import { EventStreamTopic } from '../entities/event-stream.entity';
import { EventStreamSchema } from '../entities/event-stream.entity';
import { EventStreamConsumerGroup } from '../entities/event-stream.entity';
import { EventStreamConnector, EventStreamConnectorType, EventStreamConnectorStatus } from '../entities/event-stream.entity';
import { EventStreamProcessingJob, EventStreamMessage } from '../entities/event-stream.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { CreateEventStreamDto, CreateEventStreamTopicDto, CreateEventStreamSchemaDto, CreateEventStreamConsumerGroupDto, CreateEventStreamConnectorDto, CreateEventStreamProcessingJobDto } from '../dto/create-event-stream.dto';

@Injectable()
export class EventStreamService {
  constructor(
    @InjectRepository(EventStream)
    private readonly streamRepository: Repository<EventStream>,
    @InjectRepository(EventStreamTopic)
    private readonly topicRepository: Repository<EventStreamTopic>,
    @InjectRepository(EventStreamSchema)
    private readonly schemaRepository: Repository<EventStreamSchema>,
    @InjectRepository(EventStreamConsumerGroup)
    private readonly consumerGroupRepository: Repository<EventStreamConsumerGroup>,
    @InjectRepository(EventStreamConnector)
    private readonly connectorRepository: Repository<EventStreamConnector>,
    @InjectRepository(EventStreamProcessingJob)
    private readonly processingJobRepository: Repository<EventStreamProcessingJob>,
    @InjectRepository(EventStreamMessage)
    private readonly messageRepository: Repository<EventStreamMessage>,
  ) {}

  // ==================== Event Streams ====================

  async createStream(
    organizationId: string,
    userId: string,
    createStreamDto: CreateEventStreamDto,
  ): Promise<EventStream> {
    const stream = this.streamRepository.create({
      ...createStreamDto,
      organizationId,
      createdById: userId,
      status: EventStreamStatus.CREATING,
    });
    return this.streamRepository.save(stream);
  }

  async findStreams(
    organizationId: string,
    filters: {
      status?: EventStreamStatus;
      streamType?: EventStreamType;
      search?: string;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: EventStream[]; total: number }> {
    const query = this.streamRepository
      .createQueryBuilder('stream')
      .where('stream.organizationId = :organizationId', { organizationId });

    if (filters.status) {
      query.andWhere('stream.status = :status', { status: filters.status });
    }
    if (filters.streamType) {
      query.andWhere('stream.streamType = :streamType', { streamType: filters.streamType });
    }
    if (filters.search) {
      query.andWhere('(stream.name ILIKE :search OR stream.description ILIKE :search)', {
        search: `%${filters.search}%`,
      });
    }

    query.orderBy('stream.createdAt', 'DESC');

    const page = filters.page || 1;
    const limit = filters.limit || 20;
    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async getDashboard(organizationId: string) {
    const streams = await this.streamRepository.find({
      where: { organizationId },
      select: {
        id: true,
        status: true,
        messagesProduced: true,
        bytesProduced: true,
        bytesConsumed: true,
        produceLatencyP50Ms: true,
        consumeLatencyP50Ms: true,
      },
    });
    const streamIds = streams.map((stream) => stream.id);
    const [totalTopics, connectors, processingJobs] = await Promise.all([
      streamIds.length
        ? this.topicRepository.count({ where: { streamId: In(streamIds) } })
        : Promise.resolve(0),
      this.connectorRepository.find({ where: { organizationId }, select: { status: true } }),
      this.processingJobRepository.find({ where: { organizationId }, select: { status: true } }),
    ]);
    const average = (values: number[]) =>
      values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;

    return {
      totalStreams: streams.length,
      activeStreams: streams.filter((stream) => stream.status === EventStreamStatus.ACTIVE).length,
      pausedStreams: streams.filter((stream) => stream.status === EventStreamStatus.PAUSED).length,
      totalTopics,
      totalMessages: streams.reduce((sum, stream) => sum + Number(stream.messagesProduced || 0), 0),
      totalBytes: streams.reduce((sum, stream) => sum + Number(stream.bytesProduced || 0) + Number(stream.bytesConsumed || 0), 0),
      avgProduceLatencyMs: average(streams.map((stream) => Number(stream.produceLatencyP50Ms || 0)).filter((value) => value > 0)),
      avgConsumeLatencyMs: average(streams.map((stream) => Number(stream.consumeLatencyP50Ms || 0)).filter((value) => value > 0)),
      connectors: {
        total: connectors.length,
        running: connectors.filter((connector) => connector.status === EventStreamConnectorStatus.RUNNING).length,
        paused: connectors.filter((connector) => connector.status === EventStreamConnectorStatus.PAUSED).length,
        failed: connectors.filter((connector) => connector.status === EventStreamConnectorStatus.FAILED).length,
      },
      processingJobs: {
        total: processingJobs.length,
        running: processingJobs.filter((job) => job.status === 'running').length,
        completed: processingJobs.filter((job) => job.status === 'completed').length,
        failed: processingJobs.filter((job) => job.status === 'failed').length,
      },
      generatedAt: new Date(),
    };
  }

  async findStreamById(organizationId: string, streamId: string): Promise<EventStream> {
    const stream = await this.streamRepository.findOne({
      where: { id: streamId, organizationId },
      relations: ['organization', 'createdBy', 'topics', 'consumerGroups'],
    });

    if (!stream) {
      throw new NotFoundException('Event stream not found');
    }
    return stream;
  }

  async updateStream(
    organizationId: string,
    streamId: string,
    updateData: Partial<EventStream>,
  ): Promise<EventStream> {
    const stream = await this.findStreamById(organizationId, streamId);
    Object.assign(stream, updateData);
    return this.streamRepository.save(stream);
  }

  async deleteStream(organizationId: string, streamId: string): Promise<void> {
    const stream = await this.findStreamById(organizationId, streamId);
    stream.status = EventStreamStatus.DELETING;
    await this.streamRepository.save(stream);
    await this.streamRepository.remove(stream);
  }

  async activateStream(organizationId: string, streamId: string): Promise<EventStream> {
    const stream = await this.findStreamById(organizationId, streamId);
    stream.status = EventStreamStatus.ACTIVE;
    return this.streamRepository.save(stream);
  }

  async pauseStream(organizationId: string, streamId: string): Promise<EventStream> {
    const stream = await this.findStreamById(organizationId, streamId);
    stream.status = EventStreamStatus.PAUSED;
    return this.streamRepository.save(stream);
  }

  async updateStreamMetrics(
    organizationId: string,
    streamId: string,
    metrics: {
      messagesProduced?: number;
      messagesConsumed?: number;
      bytesProduced?: number;
      bytesConsumed?: number;
      produceLatencyP50Ms?: number;
      produceLatencyP99Ms?: number;
      consumeLatencyP50Ms?: number;
      consumeLatencyP99Ms?: number;
    },
  ): Promise<EventStream> {
    const stream = await this.findStreamById(organizationId, streamId);
    Object.assign(stream, metrics);
    if (metrics.messagesProduced) stream.lastProducedAt = new Date();
    if (metrics.messagesConsumed) stream.lastConsumedAt = new Date();
    return this.streamRepository.save(stream);
  }

  // ==================== Topics ====================

  async createTopic(
    organizationId: string,
    streamId: string,
    createTopicDto: CreateEventStreamTopicDto,
  ): Promise<EventStreamTopic> {
    const stream = await this.findStreamById(organizationId, streamId);

    const topic = this.topicRepository.create({
      ...createTopicDto,
      streamId,
      status: 'active',
    });
    return this.topicRepository.save(topic);
  }

  async findTopics(
    organizationId: string,
    streamId: string,
    filters: { status?: string; search?: string; page?: number; limit?: number } = {},
  ): Promise<{ data: EventStreamTopic[]; total: number }> {
    await this.findStreamById(organizationId, streamId);
    const query = this.topicRepository
      .createQueryBuilder('topic')
      .where('topic.streamId = :streamId', { streamId });

    if (filters.status) {
      query.andWhere('topic.status = :status', { status: filters.status });
    }
    if (filters.search) {
      query.andWhere('(topic.name ILIKE :search OR topic.description ILIKE :search)', {
        search: `%${filters.search}%`,
      });
    }

    query.orderBy('topic.createdAt', 'DESC');

    const page = filters.page || 1;
    const limit = filters.limit || 50;
    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async findTopicById(organizationId: string, topicId: string): Promise<EventStreamTopic> {
    const topic = await this.topicRepository.findOne({
      where: { id: topicId },
      relations: ['stream', 'schemas'],
    });

    if (!topic || topic.stream?.organizationId !== organizationId) {
      throw new NotFoundException('Topic not found');
    }
    return topic;
  }

  async updateTopicMetrics(
    organizationId: string,
    topicId: string,
    metrics: { messageCount?: number; sizeBytes?: number },
  ): Promise<EventStreamTopic> {
    const topic = await this.findTopicById(organizationId, topicId);
    Object.assign(topic, metrics);
    if (metrics.messageCount) topic.lastMessageAt = new Date();
    return this.topicRepository.save(topic);
  }

  // ==================== Schemas ====================

  async registerSchema(
    organizationId: string,
    topicId: string,
    createSchemaDto: CreateEventStreamSchemaDto,
  ): Promise<EventStreamSchema> {
    const topic = await this.findTopicById(organizationId, topicId);

    // Mark previous latest schema as not latest
    await this.schemaRepository.update(
      { topicId, isLatest: true },
      { isLatest: false },
    );

    const latestSchema = await this.schemaRepository
      .createQueryBuilder('schema')
      .where('schema.topicId = :topicId', { topicId })
      .orderBy('schema.version', 'DESC')
      .getOne();

    const nextVersion = (latestSchema?.version || 0) + 1;

    const schema = this.schemaRepository.create({
      ...createSchemaDto,
      topicId,
      version: nextVersion,
      isLatest: true,
    });
    return this.schemaRepository.save(schema);
  }

  async findSchemas(
    organizationId: string,
    topicId: string,
    filters: { isLatest?: boolean; page?: number; limit?: number } = {},
  ): Promise<{ data: EventStreamSchema[]; total: number }> {
    await this.findTopicById(organizationId, topicId);
    const query = this.schemaRepository
      .createQueryBuilder('schema')
      .where('schema.topicId = :topicId', { topicId });

    if (filters.isLatest !== undefined) {
      query.andWhere('schema.isLatest = :isLatest', { isLatest: filters.isLatest });
    }

    query.orderBy('schema.version', 'DESC');

    const page = filters.page || 1;
    const limit = filters.limit || 20;
    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async getLatestSchema(organizationId: string, topicId: string): Promise<EventStreamSchema | null> {
    await this.findTopicById(organizationId, topicId);
    return this.schemaRepository.findOne({
      where: { topicId, isLatest: true },
    });
  }

  async getSchemaVersion(
    organizationId: string,
    topicId: string,
    version: number,
  ): Promise<EventStreamSchema> {
    if (!Number.isInteger(version) || version < 1) {
      throw new BadRequestException('Schema version must be a positive integer');
    }
    await this.findTopicById(organizationId, topicId);
    const schema = await this.schemaRepository.findOne({ where: { topicId, version } });
    if (!schema) throw new NotFoundException('Schema version not found');
    return schema;
  }

  async checkSchemaCompatibility(
    organizationId: string,
    topicId: string,
    newSchema: Record<string, any>,
  ): Promise<{ compatible: boolean; issues: string[] }> {
    const latestSchema = await this.getLatestSchema(organizationId, topicId);
    if (!latestSchema) {
      return { compatible: true, issues: [] };
    }

    // Basic compatibility check (simplified)
    const issues: string[] = [];
    // Add actual schema compatibility logic here
    return { compatible: issues.length === 0, issues };
  }

  // ==================== Consumer Groups ====================

  async createConsumerGroup(
    organizationId: string,
    streamId: string,
    createConsumerGroupDto: CreateEventStreamConsumerGroupDto,
  ): Promise<EventStreamConsumerGroup> {
    const stream = await this.findStreamById(organizationId, streamId);

    const consumerGroup = this.consumerGroupRepository.create({
      ...createConsumerGroupDto,
      streamId,
      status: 'inactive',
    });
    return this.consumerGroupRepository.save(consumerGroup);
  }

  async findConsumerGroups(
    organizationId: string,
    streamId: string,
    filters: { status?: string; page?: number; limit?: number } = {},
  ): Promise<{ data: EventStreamConsumerGroup[]; total: number }> {
    await this.findStreamById(organizationId, streamId);
    const query = this.consumerGroupRepository
      .createQueryBuilder('cg')
      .where('cg.streamId = :streamId', { streamId });

    if (filters.status) {
      query.andWhere('cg.status = :status', { status: filters.status });
    }

    query.orderBy('cg.createdAt', 'DESC');

    const page = filters.page || 1;
    const limit = filters.limit || 50;
    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async updateConsumerGroupMetrics(
    organizationId: string,
    consumerGroupId: string,
    metrics: { memberCount?: number; lag?: number; consumeRatePerSec?: number },
  ): Promise<EventStreamConsumerGroup> {
    const cg = await this.consumerGroupRepository.findOne({
      where: { id: consumerGroupId },
      relations: ['stream'],
    });
    if (!cg || cg.stream?.organizationId !== organizationId) {
      throw new NotFoundException('Consumer group not found');
    }
    Object.assign(cg, metrics);
    if (metrics.consumeRatePerSec) cg.lastOffsetCommitAt = new Date();
    return this.consumerGroupRepository.save(cg);
  }

  async getConsumerLag(organizationId: string, consumerGroupId: string) {
    const group = await this.consumerGroupRepository.findOne({
      where: { id: consumerGroupId },
      relations: ['stream'],
    });
    if (!group || group.stream?.organizationId !== organizationId) {
      throw new NotFoundException('Consumer group not found');
    }
    return {
      lag: Number(group.lag || 0),
      lastConsumedAt: group.lastOffsetCommitAt ?? undefined,
    };
  }

  async resetConsumerOffset(
    organizationId: string,
    consumerGroupId: string,
    topicId: string,
    partition: number,
  ): Promise<{ consumerGroupId: string; topicId: string; partition: number; offset: number; lag: number }> {
    if (!Number.isInteger(partition) || partition < 0) throw new BadRequestException('partition must be a non-negative integer');
    const group = await this.consumerGroupRepository.findOne({ where: { id: consumerGroupId }, relations: ['stream'] });
    if (!group || group.stream?.organizationId !== organizationId) throw new NotFoundException('Consumer group not found');
    const topic = await this.findTopicById(organizationId, topicId);
    if (topic.streamId !== group.streamId) throw new BadRequestException('Topic is not part of this consumer group stream');
    if (partition >= topic.partitionCount) throw new BadRequestException('partition is outside the topic partition range');

    const offsets = { ...(group.metadata?.consumerOffsets ?? {}) };
    offsets[`${topicId}:${partition}`] = 0;
    group.metadata = { ...(group.metadata ?? {}), consumerOffsets: offsets, lastOffsetResetAt: new Date().toISOString() };
    group.lag = Number(topic.messageCount ?? 0);
    group.lastOffsetCommitAt = new Date();
    await this.consumerGroupRepository.save(group);
    return { consumerGroupId, topicId, partition, offset: 0, lag: Number(group.lag) };
  }

  // ==================== Connectors ====================

  async createConnector(
    organizationId: string,
    userId: string,
    createConnectorDto: CreateEventStreamConnectorDto,
  ): Promise<EventStreamConnector> {
    const connector = this.connectorRepository.create({
      ...createConnectorDto,
      organizationId,
      createdById: userId,
      status: EventStreamConnectorStatus.CREATING,
    });
    return this.connectorRepository.save(connector);
  }

  async findConnectors(
    organizationId: string,
    filters: {
      status?: EventStreamConnectorStatus;
      connectorType?: EventStreamConnectorType;
      streamId?: string;
      search?: string;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: EventStreamConnector[]; total: number }> {
    const query = this.connectorRepository
      .createQueryBuilder('connector')
      .where('connector.organizationId = :organizationId', { organizationId });

    if (filters.status) {
      query.andWhere('connector.status = :status', { status: filters.status });
    }
    if (filters.connectorType) {
      query.andWhere('connector.connectorType = :connectorType', { connectorType: filters.connectorType });
    }
    if (filters.streamId) {
      query.andWhere('connector.streamId = :streamId', { streamId: filters.streamId });
    }
    if (filters.search) {
      query.andWhere('(connector.name ILIKE :search OR connector.description ILIKE :search)', {
        search: `%${filters.search}%`,
      });
    }

    query.orderBy('connector.createdAt', 'DESC');

    const page = filters.page || 1;
    const limit = filters.limit || 20;
    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async findConnectorById(organizationId: string, connectorId: string): Promise<EventStreamConnector> {
    const connector = await this.connectorRepository.findOne({
      where: { id: connectorId, organizationId },
      relations: ['stream'],
    });
    if (!connector) throw new NotFoundException('Connector not found');
    return connector;
  }

  async startConnector(organizationId: string, connectorId: string): Promise<EventStreamConnector> {
    const connector = await this.connectorRepository.findOne({
      where: { id: connectorId, organizationId },
    });
    if (!connector) {
      throw new NotFoundException('Connector not found');
    }
    connector.status = EventStreamConnectorStatus.RUNNING;
    return this.connectorRepository.save(connector);
  }

  async pauseConnector(organizationId: string, connectorId: string): Promise<EventStreamConnector> {
    const connector = await this.connectorRepository.findOne({
      where: { id: connectorId, organizationId },
    });
    if (!connector) {
      throw new NotFoundException('Connector not found');
    }
    connector.status = EventStreamConnectorStatus.PAUSED;
    return this.connectorRepository.save(connector);
  }

  async updateConnectorMetrics(
    organizationId: string,
    connectorId: string,
    metrics: { runningTasks?: number; messagesProcessed?: number; messagesFailed?: number; lastError?: string },
  ): Promise<EventStreamConnector> {
    const connector = await this.connectorRepository.findOne({ where: { id: connectorId, organizationId } });
    if (!connector) {
      throw new NotFoundException('Connector not found');
    }
    Object.assign(connector, metrics);
    if (metrics.lastError) {
      connector.lastErrorAt = new Date();
      connector.status = EventStreamConnectorStatus.FAILED;
    }
    return this.connectorRepository.save(connector);
  }

  async testConnector(organizationId: string, connectorId: string): Promise<{ success: boolean; errors: string[] }> {
    const connector = await this.findConnectorById(organizationId, connectorId);
    const errors: string[] = [];
    if (!connector.connectorClass?.trim()) errors.push('Connector class is required.');
    if (!connector.config || Object.keys(connector.config).length === 0) errors.push('Connector configuration is empty.');
    if (connector.streamId) {
      const stream = await this.findStreamById(organizationId, connector.streamId);
      if (stream.status !== EventStreamStatus.ACTIVE) errors.push('The linked stream is not active.');
    } else {
      errors.push('A stream must be linked before this connector can run.');
    }
    connector.lastError = errors.length ? errors.join(' ') : null as any;
    connector.lastErrorAt = errors.length ? new Date() : null as any;
    if (errors.length) connector.status = EventStreamConnectorStatus.FAILED;
    await this.connectorRepository.save(connector);
    return { success: errors.length === 0, errors };
  }

  async triggerConnectorSync(organizationId: string, connectorId: string): Promise<{ synced: number; durationMs: number; status: string; message?: string }> {
    const startedAt = Date.now();
    const connector = await this.findConnectorById(organizationId, connectorId);
    if (connector.status !== EventStreamConnectorStatus.RUNNING) {
      throw new BadRequestException('Connector must be running before sync is requested');
    }
    connector.metadata = {
      ...(connector.metadata ?? {}),
      lastSyncRequest: { requestedAt: new Date().toISOString(), status: 'runtime_unavailable' },
    };
    await this.connectorRepository.save(connector);
    return {
      synced: 0,
      durationMs: Date.now() - startedAt,
      status: 'runtime_unavailable',
      message: 'No connector execution runtime is configured for this connector.',
    };
  }

  // ==================== Processing Jobs ====================

  async createProcessingJob(
    organizationId: string,
    userId: string,
    createProcessingJobDto: CreateEventStreamProcessingJobDto,
  ): Promise<EventStreamProcessingJob> {
    const job = this.processingJobRepository.create({
      ...createProcessingJobDto,
      organizationId,
      createdById: userId,
      status: 'created',
    });
    return this.processingJobRepository.save(job);
  }

  async findProcessingJobs(
    organizationId: string,
    filters: { status?: string; streamId?: string; page?: number; limit?: number } = {},
  ): Promise<{ data: EventStreamProcessingJob[]; total: number }> {
    const query = this.processingJobRepository
      .createQueryBuilder('job')
      .where('job.organizationId = :organizationId', { organizationId });

    if (filters.status) {
      query.andWhere('job.status = :status', { status: filters.status });
    }
    if (filters.streamId) {
      query.andWhere('job.streamId = :streamId', { streamId: filters.streamId });
    }

    query.orderBy('job.createdAt', 'DESC');

    const page = filters.page || 1;
    const limit = filters.limit || 20;
    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async findProcessingJobById(organizationId: string, jobId: string): Promise<EventStreamProcessingJob> {
    const job = await this.processingJobRepository.findOne({
      where: { id: jobId, organizationId },
      relations: ['stream'],
    });
    if (!job) throw new NotFoundException('Processing job not found');
    return job;
  }

  async startProcessingJob(organizationId: string, jobId: string): Promise<EventStreamProcessingJob> {
    const job = await this.processingJobRepository.findOne({
      where: { id: jobId, organizationId },
    });
    if (!job) {
      throw new NotFoundException('Processing job not found');
    }
    job.status = 'running';
    job.startedAt = new Date();
    return this.processingJobRepository.save(job);
  }

  async stopProcessingJob(organizationId: string, jobId: string): Promise<EventStreamProcessingJob> {
    const job = await this.processingJobRepository.findOne({
      where: { id: jobId, organizationId },
    });
    if (!job) {
      throw new NotFoundException('Processing job not found');
    }
    job.status = 'cancelled';
    job.completedAt = new Date();
    return this.processingJobRepository.save(job);
  }

  async getProcessingJobLogs(organizationId: string, jobId: string, lines = 100): Promise<string> {
    const job = await this.findProcessingJobById(organizationId, jobId);
    const limit = Math.min(1000, Math.max(1, Math.floor(Number(lines) || 100)));
    const logs = job.metadata?.logs;
    if (Array.isArray(logs)) return logs.slice(-limit).map((entry) => String(entry)).join('\n');
    if (typeof logs === 'string') return logs.split(/\r?\n/).slice(-limit).join('\n');
    return '';
  }

  async publishMessage(
    organizationId: string,
    input: { streamId: string; topicId: string; key?: string; value: Record<string, any>; headers?: Record<string, string> },
  ): Promise<{ messageId: string; timestamp: Date; partition: number; offset: number }> {
    const stream = await this.findStreamById(organizationId, input.streamId);
    if (stream.status !== EventStreamStatus.ACTIVE) throw new BadRequestException('Event stream must be active before publishing');
    const topic = await this.findTopicById(organizationId, input.topicId);
    if (topic.streamId !== stream.id) throw new BadRequestException('Topic does not belong to the supplied stream');
    if (topic.status !== 'active') throw new BadRequestException('Topic must be active before publishing');
    if (!input.value || typeof input.value !== 'object' || Array.isArray(input.value)) {
      throw new BadRequestException('Message value must be a JSON object');
    }
    const partitionKey = input.key ?? `${Date.now()}-${Math.random()}`;
    let hash = 0;
    for (const character of partitionKey) hash = (Math.imul(hash, 31) + character.charCodeAt(0)) >>> 0;
    const partition = hash % Math.max(1, topic.partitionCount);
    const payloadBytes = Buffer.byteLength(JSON.stringify({ key: input.key, value: input.value, headers: input.headers ?? {} }), 'utf8');

    const message = await this.messageRepository.manager.transaction(async (manager) => {
      const topicRepo = manager.getRepository(EventStreamTopic);
      const supportsPessimisticLock = manager.connection.options.type === 'postgres';
      const lockedTopic = await topicRepo.findOne({
        where: { id: topic.id, streamId: stream.id },
        ...(supportsPessimisticLock ? { lock: { mode: 'pessimistic_write' as const } } : {}),
      });
      if (!lockedTopic) throw new NotFoundException('Topic not found');
      if (lockedTopic.status !== 'active') throw new BadRequestException('Topic must be active before publishing');
      const messageRepo = manager.getRepository(EventStreamMessage);
      const lastOffset = await messageRepo.createQueryBuilder('message')
        .select('MAX(message.offset)', 'lastOffset')
        .where('message.topicId = :topicId AND message.partition = :partition', { topicId: topic.id, partition })
        .getRawOne();
      const offset = Number(lastOffset?.lastOffset ?? -1) + 1;
      const saved = await messageRepo.save(messageRepo.create({
        organizationId,
        streamId: stream.id,
        topicId: topic.id,
        partition,
        offset,
        key: input.key ?? null,
        value: input.value,
        headers: input.headers ?? {},
        publishedAt: new Date(),
      }));
      await topicRepo.increment({ id: topic.id }, 'messageCount', 1);
      await topicRepo.increment({ id: topic.id }, 'sizeBytes', payloadBytes);
      await topicRepo.update({ id: topic.id }, { lastMessageAt: saved.publishedAt });
      const streamRepo = manager.getRepository(EventStream);
      await streamRepo.increment({ id: stream.id, organizationId }, 'messagesProduced', 1);
      await streamRepo.increment({ id: stream.id, organizationId }, 'bytesProduced', payloadBytes);
      return saved;
    });
    return { messageId: message.id, timestamp: message.publishedAt, partition: message.partition, offset: Number(message.offset) };
  }
}
