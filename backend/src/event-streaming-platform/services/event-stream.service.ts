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
import { EventStreamProcessingJob } from '../entities/event-stream.entity';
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

    if (!topic) {
      throw new NotFoundException('Topic not found');
    }
    return topic;
  }

  async updateTopicMetrics(
    topicId: string,
    metrics: { messageCount?: number; sizeBytes?: number },
  ): Promise<EventStreamTopic> {
    const topic = await this.topicRepository.findOne({ where: { id: topicId } });
    if (!topic) {
      throw new NotFoundException('Topic not found');
    }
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
    topicId: string,
    filters: { isLatest?: boolean; page?: number; limit?: number } = {},
  ): Promise<{ data: EventStreamSchema[]; total: number }> {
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

  async getLatestSchema(topicId: string): Promise<EventStreamSchema | null> {
    return this.schemaRepository.findOne({
      where: { topicId, isLatest: true },
    });
  }

  async checkSchemaCompatibility(
    topicId: string,
    newSchema: Record<string, any>,
  ): Promise<{ compatible: boolean; issues: string[] }> {
    const latestSchema = await this.getLatestSchema(topicId);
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
    consumerGroupId: string,
    metrics: { memberCount?: number; lag?: number; consumeRatePerSec?: number },
  ): Promise<EventStreamConsumerGroup> {
    const cg = await this.consumerGroupRepository.findOne({ where: { id: consumerGroupId } });
    if (!cg) {
      throw new NotFoundException('Consumer group not found');
    }
    Object.assign(cg, metrics);
    if (metrics.consumeRatePerSec) cg.lastOffsetCommitAt = new Date();
    return this.consumerGroupRepository.save(cg);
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
    connectorId: string,
    metrics: { runningTasks?: number; messagesProcessed?: number; messagesFailed?: number; lastError?: string },
  ): Promise<EventStreamConnector> {
    const connector = await this.connectorRepository.findOne({ where: { id: connectorId } });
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
}