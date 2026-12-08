import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  ConflictException,
  InternalServerErrorException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, LessThan, Between, MoreThanOrEqual } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue, Job } from 'bullmq';
import * as crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';

import {
  StreamEntity,
  StreamStatus,
  StreamType,
  ProcessingMode,
} from '../entities/stream.entity';
import {
  StreamEventEntity,
  EventStatus,
} from '../entities/stream-event.entity';
import {
  StreamWindowEntity,
  WindowType,
  WindowStatus,
} from '../entities/stream-window.entity';
import {
  StreamAggregationEntity,
  AggregationType,
  AggregationStatus,
} from '../entities/stream-aggregation.entity';
import {
  StreamAlertEntity,
  AlertSeverity,
  AlertStatus,
} from '../entities/stream-alert.entity';
import {
  StreamPatternEntity,
  PatternType,
  PatternStatus,
} from '../entities/stream-pattern.entity';
import {
  StreamProjectionEntity,
  ProjectionStatus,
} from '../entities/stream-projection.entity';
import {
  StreamCheckpointEntity,
  CheckpointStatus,
} from '../entities/stream-checkpoint.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { AuditService } from '../../audit/audit.service';
import { NotificationService } from '../../notifications/services/notification.service';
import { ActivityService } from '../../activity/activity.service';
import { ConfigService } from '@nestjs/config';
import { SupplyChainDigitalTwinService } from '../../supply-chain-digital-twin/supply-chain-digital-twin.service';
import { AdvancedOptimizationService } from '../../supply-chain-digital-twin/services/advanced-optimization.service';
import { AiAgentSwarmService } from '../../ai-agent-swarm/ai-agent-swarm.service';

interface StreamProcessingContext {
  streamId: string;
  organizationId: string;
  workerId: string;
  startTime: number;
  eventsProcessed: number;
  eventsFailed: number;
  lastWatermark: Date | null;
  checkpoints: Map<string, any>;
  running: boolean;
}

interface WindowContext {
  windowId: string;
  streamId: string;
  key: string;
  startTime: Date;
  endTime: Date;
  events: StreamEventEntity[];
  aggregations: Map<string, StreamAggregationEntity>;
  state: any;
}

interface PatternMatchResult {
  patternId: string;
  matchId: string;
  confidence: number;
  matchedEvents: string[];
  context: Record<string, any>;
  timestamp: Date;
}

@Injectable()
export class RealtimeAnalyticsEngineService {
  private readonly logger = new Logger(RealtimeAnalyticsEngineService.name);
  private activeStreams = new Map<string, StreamProcessingContext>();
  private activeWindows = new Map<string, WindowContext>();
  private patternModels = new Map<string, any>();

  constructor(
    @InjectRepository(StreamEntity)
    private readonly streamRepo: Repository<StreamEntity>,
    @InjectRepository(StreamEventEntity)
    private readonly eventRepo: Repository<StreamEventEntity>,
    @InjectRepository(StreamWindowEntity)
    private readonly windowRepo: Repository<StreamWindowEntity>,
    @InjectRepository(StreamAggregationEntity)
    private readonly aggregationRepo: Repository<StreamAggregationEntity>,
    @InjectRepository(StreamAlertEntity)
    private readonly alertRepo: Repository<StreamAlertEntity>,
    @InjectRepository(StreamPatternEntity)
    private readonly patternRepo: Repository<StreamPatternEntity>,
    @InjectRepository(StreamProjectionEntity)
    private readonly projectionRepo: Repository<StreamProjectionEntity>,
    @InjectRepository(StreamCheckpointEntity)
    private readonly checkpointRepo: Repository<StreamCheckpointEntity>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly dataSource: DataSource,
    private readonly eventEmitter: EventEmitter2,
    @InjectQueue('stream-processing')
    private readonly processingQueue: Queue,
    @InjectQueue('stream-aggregation')
    private readonly aggregationQueue: Queue,
    @InjectQueue('stream-alerting')
    private readonly alertingQueue: Queue,
    @InjectQueue('stream-checkpoint')
    private readonly checkpointQueue: Queue,
    private readonly auditService: AuditService,
    private readonly notificationService: NotificationService,
    private readonly activityService: ActivityService,
    private readonly configService: ConfigService,
    @Inject(forwardRef(() => SupplyChainDigitalTwinService))
    private readonly digitalTwinService: SupplyChainDigitalTwinService,
    @Inject(forwardRef(() => AdvancedOptimizationService))
    private readonly optimizationService: AdvancedOptimizationService,
    @Inject(forwardRef(() => AiAgentSwarmService))
    private readonly swarmService: AiAgentSwarmService,
  ) {}

  // ==================== STREAM MANAGEMENT ====================

  async createStream(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      description?: string;
      streamType: StreamType;
      processingMode?: ProcessingMode;
      source: StreamEntity['source'];
      schema?: StreamEntity['schema'];
      processing?: Partial<StreamEntity['processing']>;
      sinks?: StreamEntity['sinks'];
      transformations?: StreamEntity['transformations'];
      enrichments?: StreamEntity['enrichments'];
      scaling?: StreamEntity['scaling'];
      isTemplate?: boolean;
      tags?: string[];
    },
  ): Promise<StreamEntity> {
    const org = await this.orgRepo.findOneByOrFail({ id: organizationId });
    const user = await this.userRepo.findOneByOrFail({ id: userId });

    // Validate source configuration
    this.validateSourceConfig(data.source);

    const stream = this.streamRepo.create({
      name: data.name,
      description: data.description,
      organizationId,
      createdById: userId,
      streamType: data.streamType,
      status: StreamStatus.DRAFT,
      processingMode: data.processingMode || ProcessingMode.AT_LEAST_ONCE,
      source: data.source,
      schema: data.schema || {
        format: 'json',
        schemaDefinition: {},
        validation: 'lenient',
        evolution: 'backward',
      },
      processing: {
        parallelism: 4,
        bufferSize: 10000,
        flushIntervalMs: 1000,
        maxBatchSize: 100,
        watermarkStrategy: 'periodic',
        watermarkIntervalMs: 1000,
        allowedLatenessMs: 60000,
        lateDataOutputTag: 'late-data',
        sideOutputs: [],
        stateBackend: 'memory',
        checkpointing: {
          enabled: true,
          intervalMs: 60000,
          mode: 'exactly_once',
          timeoutMs: 300000,
          minPauseMs: 1000,
          maxConcurrentCheckpoints: 1,
          externalizedCheckpointCleanup: 'retain',
        },
        ...data.processing,
      },
      sinks: data.sinks || [],
      transformations: data.transformations || [],
      enrichments: data.enrichments || [],
      metrics: {
        eventsReceived: 0,
        eventsProcessed: 0,
        eventsFailed: 0,
        eventsDropped: 0,
        throughputPerSecond: 0,
        avgLatencyMs: 0,
        p50LatencyMs: 0,
        p95LatencyMs: 0,
        p99LatencyMs: 0,
        backpressureCount: 0,
        checkpointCount: 0,
        lastCheckpointAt: null,
        lastEventAt: null,
        uptimePercent: 100,
        errorRate: 0,
      },
      resourceUsage: {
        cpuCores: 0,
        memoryMB: 0,
        networkMbps: 0,
        diskGB: 0,
        peakCpuPercent: 0,
        peakMemoryMB: 0,
      },
      scaling: data.scaling || {
        enabled: false,
        minParallelism: 1,
        maxParallelism: 16,
        scaleUpThreshold: 0.8,
        scaleDownThreshold: 0.3,
        scaleUpCooldownMs: 300000,
        scaleDownCooldownMs: 600000,
        metrics: ['throughputPerSecond', 'avgLatencyMs', 'backpressureCount'],
      },
      isTemplate: data.isTemplate || false,
      tags: data.tags || [],
    });

    const saved = await this.streamRepo.save(stream);

    // Create default windows if stream type supports it
    if (this.supportsWindowing(data.streamType)) {
      await this.createDefaultWindows(saved.id, organizationId);
    }

    // Create default aggregations
    await this.createDefaultAggregations(saved.id, organizationId);

    // Create default patterns
    await this.createDefaultPatterns(saved.id, organizationId);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'stream.create',
      entityType: 'realtime_stream',
      entityId: saved.id,
      metadata: { name: data.name, type: data.streamType },
    });

    return saved;
  }

  private validateSourceConfig(source: StreamEntity['source']): void {
    if (!source || !source.type || !source.connectionString) {
      throw new BadRequestException('Source type and connection string are required');
    }

    const validTypes = ['kafka', 'pulsar', 'redis', 'rabbitmq', 'http', 'websocket', 'database', 'custom'];
    if (!validTypes.includes(source.type)) {
      throw new BadRequestException(`Invalid source type. Must be one of: ${validTypes.join(', ')}`);
    }
  }

  private supportsWindowing(streamType: StreamType): boolean {
    return [
      StreamType.EVENT_STREAM,
      StreamType.TIME_SERIES,
      StreamType.METRIC_STREAM,
      StreamType.TRANSACTION_STREAM,
      StreamType.SENSOR_STREAM,
      StreamType.CLICK_STREAM,
    ].includes(streamType);
  }

  private async createDefaultWindows(streamId: string, organizationId: string): Promise<void> {
    const windowConfigs = [
      { name: '1-minute-tumbling', type: WindowType.TUMBLING, size: 60000 },
      { name: '5-minute-tumbling', type: WindowType.TUMBLING, size: 300000 },
      { name: '1-hour-tumbling', type: WindowType.TUMBLING, size: 3600000 },
      { name: '1-minute-hopping', type: WindowType.HOPPING, size: 60000, slide: 10000 },
      { name: '5-minute-hopping', type: WindowType.HOPPING, size: 300000, slide: 60000 },
      { name: 'session-window', type: WindowType.SESSION, sessionGap: 600000 },
    ];

    for (const config of windowConfigs) {
      const window = this.windowRepo.create({
        streamId,
        organizationId,
        name: config.name,
        windowType: config.type,
        status: WindowStatus.OPEN,
        key: {},
        startTime: new Date(),
        endTime: new Date(Date.now() + (config.size || config.sessionGap || 60000)),
        size: config.size,
        slide: config.slide,
        sessionGap: config.sessionGap,
        trigger: {
          type: 'watermark',
          condition: {},
          earlyFirings: false,
          lateFirings: true,
        },
        allowedLateness: {
          durationMs: 60000,
          sideOutputTag: 'late-data',
        },
        accumulationMode: 'accumulating',
        state: {
          eventCount: 0,
          byteSize: 0,
          minEventTime: null,
          maxEventTime: null,
          aggregations: {},
          customState: {},
        },
        metrics: {
          eventsAdded: 0,
          eventsRemoved: 0,
          mergesCount: 0,
          splitsCount: 0,
          lateEventsCount: 0,
          emittedCount: 0,
          avgProcessingTimeMs: 0,
          stateSizeBytes: 0,
        },
      });
      await this.windowRepo.save(window);
    }
  }

  private async createDefaultAggregations(streamId: string, organizationId: string): Promise<void> {
    const aggConfigs: Array<{
      name: string;
      type: AggregationType;
      valueField?: string;
      percentile?: number;
      k?: number;
      buckets?: number[];
      precision?: number;
    }> = [
      { name: 'event-count', type: AggregationType.COUNT },
      { name: 'event-sum', type: AggregationType.SUM, valueField: 'value' },
      { name: 'event-avg', type: AggregationType.AVG, valueField: 'value' },
      { name: 'event-min', type: AggregationType.MIN, valueField: 'value' },
      { name: 'event-max', type: AggregationType.MAX, valueField: 'value' },
      { name: 'distinct-count', type: AggregationType.COUNT_DISTINCT, valueField: 'id' },
      { name: 'p50', type: AggregationType.PERCENTILE, valueField: 'value', percentile: 50 },
      { name: 'p95', type: AggregationType.PERCENTILE, valueField: 'value', percentile: 95 },
      { name: 'p99', type: AggregationType.PERCENTILE, valueField: 'value', percentile: 99 },
    ];

    for (const config of aggConfigs) {
      const aggregation = this.aggregationRepo.create({
        streamId,
        organizationId,
        name: config.name,
        aggregationType: config.type,
        status: AggregationStatus.INITIALIZING,
        keySelector: { fields: ['key'], expression: 'key' },
        valueSelector: { field: config.valueField || 'value', expression: config.valueField || 'value', type: 'numeric' },
        parameters: {
          percentile: config.percentile,
          k: config.k,
          buckets: config.buckets,
          precision: config.precision,
        },
        filter: { expression: 'true', language: 'sql' },
        groupBy: { fields: ['key'] },
        state: { value: 0, count: 0, sum: 0, min: null, max: null, distinctSet: [], sketches: {}, customState: {} },
        output: { currentValue: 0, previousValue: 0, change: 0, changePercent: 0, trend: 'stable', lastUpdated: new Date(), history: [] },
        metrics: { eventsProcessed: 0, eventsFiltered: 0, updatesCount: 0, resetsCount: 0, avgProcessingTimeMs: 0, stateSizeBytes: 0, memoryUsageBytes: 0 },
      });
      await this.aggregationRepo.save(aggregation);
    }
  }

  private async createDefaultPatterns(streamId: string, organizationId: string): Promise<void> {
    const patternConfigs = [
      { name: 'anomaly-detection', type: PatternType.ANOMALY, method: 'isolation_forest' },
      { name: 'threshold-breach', type: PatternType.SEQUENCE },
      { name: 'rate-spike', type: PatternType.FREQUENCY },
      { name: 'correlation', type: PatternType.CORRELATION },
    ];

    for (const config of patternConfigs) {
      const pattern = this.patternRepo.create({
        streamId,
        organizationId,
        name: config.name,
        patternType: config.type,
        status: PatternStatus.TRAINING,
        definition: this.getDefaultPatternDefinition(config),
        detection: {
          enabled: true,
          minConfidence: 0.7,
          maxDetectionsPerWindow: 100,
          cooldownMs: 60000,
          aggregationWindow: '5m',
          outputStream: 'pattern-matches',
          sideOutputTag: 'pattern-side-output',
        },
        metrics: {
          totalDetections: 0,
          truePositives: 0,
          falsePositives: 0,
          trueNegatives: 0,
          falseNegatives: 0,
          precision: 0,
          recall: 0,
          f1Score: 0,
          avgDetectionLatencyMs: 0,
          avgConfidence: 0,
          lastDetectionAt: null,
        },
        recentDetections: [],
        retrainingSchedule: {
          enabled: true,
          interval: '24h',
          triggerCondition: 'accuracy < 0.8',
          minDataPoints: 1000,
          maxModelAge: '7d',
        },
      });
      await this.patternRepo.save(pattern);
    }
  }

  private getDefaultPatternDefinition(config: any): any {
    switch (config.type) {
      case PatternType.ANOMALY:
        return {
          anomaly: {
            method: config.method || 'isolation_forest',
            features: ['value', 'timestamp'],
            window: '5m',
            sensitivity: 0.95,
          },
        };
      case PatternType.SEQUENCE:
        return {
          sequence: [
            { eventType: 'event', condition: 'value > threshold', within: '1m' },
          ],
        };
      case PatternType.FREQUENCY:
        return {
          frequency: {
            eventType: 'event',
            window: '1m',
            minCount: 100,
          },
        };
      case PatternType.CORRELATION:
        return {
          correlation: {
            eventTypeA: 'event_a',
            eventTypeB: 'event_b',
            window: '5m',
            minCorrelation: 0.7,
          },
        };
      default:
        return {};
    }
  }

  async getStream(organizationId: string, streamId: string): Promise<StreamEntity> {
    const stream = await this.streamRepo.findOne({
      where: { id: streamId, organizationId },
      relations: ['windows', 'aggregations', 'alerts', 'patterns', 'projections', 'checkpoints'],
    });

    if (!stream) {
      throw new NotFoundException('Stream not found');
    }

    return stream;
  }

  async listStreams(
    organizationId: string,
    filters?: {
      status?: StreamStatus;
      streamType?: StreamType;
      isTemplate?: boolean;
      tags?: string[];
      page?: number;
      limit?: number;
    },
  ): Promise<{ data: StreamEntity[]; total: number; page: number; limit: number }> {
    const { status, streamType, isTemplate, tags, page = 1, limit = 20 } = filters || {};

    const query = this.streamRepo
      .createQueryBuilder('stream')
      .where('stream.organizationId = :organizationId', { organizationId });

    if (status) query.andWhere('stream.status = :status', { status });
    if (streamType) query.andWhere('stream.streamType = :streamType', { streamType });
    if (isTemplate !== undefined) query.andWhere('stream.isTemplate = :isTemplate', { isTemplate });
    if (tags && tags.length > 0) query.andWhere('stream.tags && :tags', { tags });

    query.orderBy('stream.createdAt', 'DESC');
    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total, page, limit };
  }

  async updateStream(
    organizationId: string,
    streamId: string,
    userId: string,
    data: Partial<StreamEntity>,
  ): Promise<StreamEntity> {
    const stream = await this.getStream(organizationId, streamId);

    if (stream.status === StreamStatus.RUNNING) {
      throw new BadRequestException('Cannot update running stream. Stop it first.');
    }

    Object.assign(stream, data);
    stream.version += 1;
    const saved = await this.streamRepo.save(stream);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'stream.update',
      entityType: 'realtime_stream',
      entityId: streamId,
      metadata: data,
    });

    return saved;
  }

  async deleteStream(organizationId: string, streamId: string, userId: string): Promise<void> {
    const stream = await this.getStream(organizationId, streamId);

    if (stream.status === StreamStatus.RUNNING) {
      throw new BadRequestException('Cannot delete running stream. Stop it first.');
    }

    await this.streamRepo.delete({ id: streamId, organizationId });

    await this.auditService.log({
      organizationId,
      userId,
      action: 'stream.delete',
      entityType: 'realtime_stream',
      entityId: streamId,
    });
  }

  // ==================== STREAM CONTROL ====================

  async startStream(organizationId: string, streamId: string, userId: string): Promise<StreamEntity> {
    const stream = await this.getStream(organizationId, streamId);

    if (stream.status !== StreamStatus.DRAFT && stream.status !== StreamStatus.STOPPED) {
      throw new BadRequestException('Stream can only be started from draft or stopped state');
    }

    stream.status = StreamStatus.INITIALIZING;
    await this.streamRepo.save(stream);

    // Initialize stream processing
    const context = await this.initializeStreamProcessing(stream, userId);

    // Add job to processing queue
    await this.processingQueue.add('process-stream', {
      streamId: stream.id,
      organizationId,
      userId,
      context,
    }, {
      priority: 10,
      attempts: 3,
      backoff: { type: 'exponential', delay: 5000 },
    });

    stream.status = StreamStatus.RUNNING;
    stream.startedAt = new Date();
    await this.streamRepo.save(stream);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'stream.start',
      entityType: 'realtime_stream',
      entityId: streamId,
    });

    this.eventEmitter.emit('stream.started', { streamId, organizationId });

    return stream;
  }

  private async initializeStreamProcessing(stream: StreamEntity, userId: string): Promise<StreamProcessingContext> {
    const workerId = `worker-${crypto.randomUUID().slice(0, 8)}`;

    const context: StreamProcessingContext = {
      streamId: stream.id,
      organizationId: stream.organizationId,
      workerId,
      startTime: Date.now(),
      eventsProcessed: 0,
      eventsFailed: 0,
      lastWatermark: null,
      checkpoints: new Map(),
      running: true,
    };

    this.activeStreams.set(stream.id, context);

    // Initialize windows
    const windows = await this.windowRepo.find({ where: { streamId: stream.id } });
    for (const window of windows) {
      window.status = WindowStatus.OPEN;
      window.openedAt = new Date();
      await this.windowRepo.save(window);

      this.activeWindows.set(window.id, {
        windowId: window.id,
        streamId: stream.id,
        key: JSON.stringify(window.key),
        startTime: window.startTime,
        endTime: window.endTime,
        events: [],
        aggregations: new Map(),
        state: window.state,
      });
    }

    // Initialize aggregations
    const aggregations = await this.aggregationRepo.find({ where: { streamId: stream.id } });
    for (const agg of aggregations) {
      agg.status = AggregationStatus.RUNNING;
      agg.startedAt = new Date();
      await this.aggregationRepo.save(agg);
    }

    // Load pattern models
    const patterns = await this.patternRepo.find({ where: { streamId: stream.id, status: PatternStatus.TRAINED } });
    for (const pattern of patterns) {
      this.patternModels.set(pattern.id, pattern.model);
    }

    return context;
  }

  async stopStream(organizationId: string, streamId: string, userId: string, graceful: boolean = true): Promise<StreamEntity> {
    const stream = await this.getStream(organizationId, streamId);

    if (stream.status !== StreamStatus.RUNNING && stream.status !== StreamStatus.PAUSED) {
      throw new BadRequestException('Stream is not running');
    }

    stream.status = StreamStatus.STOPPING;
    await this.streamRepo.save(stream);

    const context = this.activeStreams.get(streamId);
    if (context) {
      context.running = false;

      if (graceful) {
        // Wait for in-flight events to complete
        await this.waitForGracefulShutdown(context, 30000);
      }

      // Create final checkpoint
      if (stream.processing?.checkpointing?.enabled) {
        await this.createCheckpoint(streamId, organizationId, 'shutdown');
      }

      this.activeStreams.delete(streamId);
    }

    // Close windows
    const windows = await this.windowRepo.find({ where: { streamId, status: In([WindowStatus.OPEN, WindowStatus.CLOSING]) } });
    for (const window of windows) {
      window.status = WindowStatus.CLOSED;
      window.closedAt = new Date();
      await this.windowRepo.save(window);
      this.activeWindows.delete(window.id);
    }

    // Stop aggregations
    const aggregations = await this.aggregationRepo.find({ where: { streamId, status: AggregationStatus.RUNNING } });
    for (const agg of aggregations) {
      agg.status = AggregationStatus.COMPLETED;
      agg.completedAt = new Date();
      await this.aggregationRepo.save(agg);
    }

    stream.status = StreamStatus.STOPPED;
    stream.stoppedAt = new Date();
    await this.streamRepo.save(stream);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'stream.stop',
      entityType: 'realtime_stream',
      entityId: streamId,
      metadata: { graceful },
    });

    this.eventEmitter.emit('stream.stopped', { streamId, organizationId, graceful });

    return stream;
  }

  private async waitForGracefulShutdown(context: StreamProcessingContext, timeoutMs: number): Promise<void> {
    const startTime = Date.now();
    while (context.eventsProcessed > 0 && Date.now() - startTime < timeoutMs) {
      await new Promise(resolve => setTimeout(resolve, 100));
    }
  }

  async pauseStream(organizationId: string, streamId: string): Promise<StreamEntity> {
    const stream = await this.getStream(organizationId, streamId);

    if (stream.status !== StreamStatus.RUNNING) {
      throw new BadRequestException('Only running streams can be paused');
    }

    stream.status = StreamStatus.PAUSED;
    await this.streamRepo.save(stream);

    const context = this.activeStreams.get(streamId);
    if (context) {
      context.running = false;
    }

    return stream;
  }

  async resumeStream(organizationId: string, streamId: string): Promise<StreamEntity> {
    const stream = await this.getStream(organizationId, streamId);

    if (stream.status !== StreamStatus.PAUSED) {
      throw new BadRequestException('Only paused streams can be resumed');
    }

    stream.status = StreamStatus.RUNNING;
    await this.streamRepo.save(stream);

    const context = this.activeStreams.get(streamId);
    if (context) {
      context.running = true;
    }

    return stream;
  }

  // ==================== EVENT PROCESSING ====================

  async ingestEvent(
    organizationId: string,
    streamId: string,
    event: {
      key?: Record<string, any>;
      value: Record<string, any>;
      headers?: Record<string, string>;
      eventTime?: Date;
      partition?: number;
      offset?: string;
      timestamp?: string;
    },
  ): Promise<StreamEventEntity> {
    const stream = await this.getStream(organizationId, streamId);

    if (stream.status !== StreamStatus.RUNNING) {
      throw new BadRequestException('Stream is not running');
    }

    const context = this.activeStreams.get(streamId);
    if (!context || !context.running) {
      throw new BadRequestException('Stream processing not active');
    }

    // Create event entity
    const streamEvent = this.eventRepo.create({
      streamId,
      organizationId,
      key: event.key,
      value: event.value,
      headers: event.headers,
      eventTime: event.eventTime || new Date(),
      processingTime: new Date(),
      partition: event.partition,
      offset: event.offset,
      timestamp: event.timestamp,
      status: EventStatus.RECEIVED,
      processingMetadata: {
        stage: 'received',
        startTime: new Date(),
        endTime: null,
        durationMs: 0,
        workerId: context.workerId,
        attempt: 1,
        retries: 0,
      },
    });

    const saved = await this.eventRepo.save(streamEvent);

    // Update metrics
    context.eventsProcessed++;
    stream.metrics.eventsReceived++;
    stream.metrics.lastEventAt = new Date();
    await this.streamRepo.save(stream);

    // Process event asynchronously
    this.processEvent(saved, context).catch(err => {
      this.logger.error(`Event processing failed:`, err);
    });

    return saved;
  }

  private async processEvent(event: StreamEventEntity, context: StreamProcessingContext): Promise<void> {
    const startTime = Date.now();

    try {
      // Stage 1: Validation
      event.status = EventStatus.VALIDATING;
      event.processingMetadata.stage = 'validation';
      event.processingMetadata.startTime = new Date();
      await this.eventRepo.save(event);

      const validationResult = await this.validateEvent(event);
      event.validationResult = validationResult;

      if (!validationResult.valid) {
        event.status = EventStatus.VALIDATION_FAILED;
        event.errorMessage = validationResult.errors.map(e => e.message).join('; ');
        await this.eventRepo.save(event);
        context.eventsFailed++;
        return;
      }

      event.status = EventStatus.VALIDATED;
      await this.eventRepo.save(event);

      // Stage 2: Enrichment
      if (event.stream.enrichments && event.stream.enrichments.length > 0) {
        event.status = EventStatus.ENRICHING;
        event.processingMetadata.stage = 'enrichment';
        await this.eventRepo.save(event);

        const enrichmentResults = await this.enrichEvent(event);
        event.enrichmentResults = enrichmentResults;
        event.status = EventStatus.ENRICHED;
        await this.eventRepo.save(event);
      }

      // Stage 3: Transformation
      if (event.stream.transformations && event.stream.transformations.length > 0) {
        event.status = EventStatus.TRANSFORMING;
        event.processingMetadata.stage = 'transformation';
        await this.eventRepo.save(event);

        const transformationResults = await this.transformEvent(event);
        event.transformationResults = transformationResults;
        event.status = EventStatus.TRANSFORMED;
        await this.eventRepo.save(event);
      }

      // Stage 4: Window Assignment
      event.windowAssignments = await this.assignToWindows(event);
      await this.eventRepo.save(event);

      // Stage 5: Pattern Matching
      event.patternMatches = await this.matchPatterns(event);
      await this.eventRepo.save(event);

      // Stage 6: Alert Evaluation
      event.alertTriggers = await this.evaluateAlerts(event);
      await this.eventRepo.save(event);

      // Stage 7: Sink Output
      event.status = EventStatus.SINKING;
      event.processingMetadata.stage = 'sink';
      await this.eventRepo.save(event);

      const sinkResults = await this.writeToSinks(event);
      event.sinkResults = sinkResults;
      event.status = EventStatus.SUNK;

      // Update metrics
      const durationMs = Date.now() - startTime;
      event.processingMetadata.endTime = new Date();
      event.processingMetadata.durationMs = durationMs;
      await this.eventRepo.save(event);

      // Update stream metrics
      const stream = await this.streamRepo.findOneBy({ id: event.streamId });
      if (stream) {
        stream.metrics.eventsProcessed++;
        stream.metrics.avgLatencyMs = (stream.metrics.avgLatencyMs * (stream.metrics.eventsProcessed - 1) + durationMs) / stream.metrics.eventsProcessed;
        stream.metrics.throughputPerSecond = stream.metrics.eventsProcessed / ((Date.now() - (context?.startTime || Date.now())) / 1000);
        await this.streamRepo.save(stream);
      }

      // Update aggregations
      await this.updateAggregations(event);

    } catch (error) {
      event.status = EventStatus.PROCESSING_FAILED;
      event.errorMessage = error.message;
      event.errorDetails = { stack: error.stack };
      event.processingMetadata.endTime = new Date();
      event.processingMetadata.durationMs = Date.now() - startTime;
      await this.eventRepo.save(event);

      context.eventsFailed++;

      const stream = await this.streamRepo.findOneBy({ id: event.streamId });
      if (stream) {
        stream.metrics.eventsFailed++;
        stream.metrics.errorRate = context.eventsFailed / (context.eventsProcessed + context.eventsFailed);
        await this.streamRepo.save(stream);
      }
    }
  }

  private async validateEvent(event: StreamEventEntity): Promise<any> {
    const schema = event.stream.schema;
    if (!schema || schema.validation === 'none') {
      return { valid: true, errors: [], validatedAt: new Date(), schemaVersion: '1.0' };
    }

    // Simplified validation - in production would use schema registry
    const errors: any[] = [];

    // Check required fields
    if (schema.schemaDefinition?.required) {
      for (const field of schema.schemaDefinition.required) {
        if (event.value[field] === undefined) {
          errors.push({ field, code: 'REQUIRED_FIELD_MISSING', message: `Required field '${field}' is missing`, severity: 'error' });
        }
      }
    }

    // Check field types
    if (schema.schemaDefinition?.properties) {
      for (const [field, spec] of Object.entries(schema.schemaDefinition.properties)) {
        const value = event.value[field];
        if (value !== undefined && spec && typeof spec === 'object' && 'type' in spec) {
          const expectedType = (spec as any).type;
          const actualType = Array.isArray(value) ? 'array' : typeof value;
          if (expectedType !== actualType && !(expectedType === 'number' && actualType === 'number')) {
            errors.push({ field, code: 'TYPE_MISMATCH', message: `Field '${field}' expected type ${expectedType}, got ${actualType}`, severity: schema.validation === 'strict' ? 'error' : 'warning' });
          }
        }
      }
    }

    return {
      valid: errors.filter(e => e.severity === 'error').length === 0,
      errors,
      validatedAt: new Date(),
      schemaVersion: '1.0',
    };
  }

  private async enrichEvent(event: StreamEventEntity): Promise<any[]> {
    const results = [];

    for (const enrichment of event.stream.enrichments || []) {
      if (enrichment.enabled === false) continue;

      const startTime = Date.now();
      try {
        // Simulate enrichment lookup
        const lookupKey = event.value[enrichment.lookupKey];
        let data: Record<string, any> = {};

        if (lookupKey) {
          // In production, would query database, API, or cache
          data = { enriched_field: `enriched_${lookupKey}`, enrichment_timestamp: new Date().toISOString() };
        }

        results.push({
          enrichmentId: enrichment.id,
          success: true,
          data,
          error: null,
          durationMs: Date.now() - startTime,
          cached: false,
        });
      } catch (error) {
        results.push({
          enrichmentId: enrichment.id,
          success: false,
          data: enrichment.fallbackValue || {},
          error: error.message,
          durationMs: Date.now() - startTime,
          cached: false,
        });
      }
    }

    return results;
  }

  private async transformEvent(event: StreamEventEntity): Promise<any[]> {
    const results = [];

    for (const transformation of event.stream.transformations || []) {
      if (!transformation.enabled) continue;

      const startTime = Date.now();
      try {
        let output: Record<string, any> = { ...event.value };

        switch (transformation.type) {
          case 'map':
            // Apply mapping
            if (transformation.config?.mapping) {
              output = this.applyMapping(output, transformation.config.mapping);
            }
            break;
          case 'filter':
            // Apply filter
            if (transformation.config?.filter) {
              const passes = this.evaluateFilter(output, transformation.config.filter);
              if (!passes) {
                output = { _filtered: true };
              }
            }
            break;
          case 'flatmap':
            // Expand event
            if (transformation.config?.expand) {
              output = this.expandEvent(output, transformation.config.expand);
            }
            break;
          case 'custom':
            // Custom transformation
            if (transformation.code) {
              output = await this.executeCustomTransform(output, transformation.code);
            }
            break;
        }

        results.push({
          transformationId: transformation.id,
          success: true,
          output,
          error: null,
          durationMs: Date.now() - startTime,
        });
      } catch (error) {
        results.push({
          transformationId: transformation.id,
          success: false,
          output: {},
          error: error.message,
          durationMs: Date.now() - startTime,
        });
      }
    }

    return results;
  }

  private applyMapping(event: any, mapping: Record<string, string>): any {
    const result: any = {};
    for (const [target, source] of Object.entries(mapping)) {
      result[target] = this.getNestedValue(event, source);
    }
    return result;
  }

  private getNestedValue(obj: any, path: string): any {
    return path.split('.').reduce((o, p) => o?.[p], obj);
  }

  private evaluateFilter(event: any, filter: string): boolean {
    try {
      return new Function('event', `with(event) { return ${filter}; }`)(event);
    } catch {
      return true;
    }
  }

  private expandEvent(event: any, config: any): any {
    // Simplified expansion
    return event;
  }

  private async executeCustomTransform(event: any, code: string): Promise<any> {
    // In production, would use isolated VM or sandbox
    return event;
  }

  private async assignToWindows(event: StreamEventEntity): Promise<any[]> {
    const assignments = [];
    const windows = await this.windowRepo.find({ where: { streamId: event.streamId, status: WindowStatus.OPEN } });

    for (const window of windows) {
      const eventTime = event.eventTime?.getTime() || Date.now();
      const windowStart = window.startTime.getTime();
      const windowEnd = window.endTime.getTime();

      if (eventTime >= windowStart && eventTime < windowEnd) {
        // Event belongs to this window
        const key = this.extractWindowKey(event, window.key);
        
        assignments.push({
          windowId: window.id,
          windowType: window.windowType,
          startTime: window.startTime,
          endTime: window.endTime,
          key,
        });

        // Add event to window context
        const windowContext = this.activeWindows.get(window.id);
        if (windowContext) {
          windowContext.events.push(event);
          windowContext.state.eventCount++;
          windowContext.state.byteSize += JSON.stringify(event.value).length;
          if (!windowContext.state.minEventTime || eventTime < windowContext.state.minEventTime.getTime()) {
            windowContext.state.minEventTime = event.eventTime;
          }
          if (!windowContext.state.maxEventTime || eventTime > windowContext.state.maxEventTime.getTime()) {
            windowContext.state.maxEventTime = event.eventTime;
          }
        }
      }
    }

    return assignments;
  }

  private extractWindowKey(event: StreamEventEntity, keySpec: Record<string, any>): string {
    if (!keySpec || Object.keys(keySpec).length === 0) {
      return 'global';
    }
    return Object.entries(keySpec).map(([k, v]) => `${k}=${event.value[v] || event.key?.[v] || 'null'}`).join(',');
  }

  private async matchPatterns(event: StreamEventEntity): Promise<any[]> {
    const matches = [];
    const patterns = await this.patternRepo.find({ 
      where: { streamId: event.streamId, status: PatternStatus.TRAINED, detection: { enabled: true } } 
    });

    for (const pattern of patterns) {
      if (!pattern.detection?.enabled) continue;

      // Check cooldown
      const recentDetections = pattern.recentDetections || [];
      const lastDetection = recentDetections[0];
      if (lastDetection && Date.now() - new Date(lastDetection.timestamp).getTime() < (pattern.detection.cooldownMs || 60000)) {
        continue;
      }

      // Evaluate pattern
      const match = await this.evaluatePattern(event, pattern);
      if (match) {
        matches.push(match);

        // Update pattern metrics
        pattern.metrics.totalDetections++;
        pattern.metrics.avgConfidence = (pattern.metrics.avgConfidence * (pattern.metrics.totalDetections - 1) + match.confidence) / pattern.metrics.totalDetections;
        pattern.metrics.lastDetectionAt = new Date();
        pattern.recentDetections = [match, ...recentDetections.slice(0, 99)];
        await this.patternRepo.save(pattern);

        // Trigger alert if configured
        if (match.confidence >= (pattern.detection.minConfidence || 0.7)) {
          await this.triggerPatternAlert(event, pattern, match);
        }
      }
    }

    return matches;
  }

  private async evaluatePattern(event: StreamEventEntity, pattern: StreamPatternEntity): Promise<any | null> {
    const definition = pattern.definition;

    switch (pattern.patternType) {
      case PatternType.ANOMALY:
        return this.detectAnomaly(event, definition.anomaly);
      case PatternType.SEQUENCE:
        return this.detectSequence(event, definition.sequence);
      case PatternType.FREQUENCY:
        return this.detectFrequency(event, definition.frequency);
      case PatternType.CORRELATION:
        return this.detectCorrelation(event, definition.correlation);
      case PatternType.TREND:
        return this.detectTrend(event, definition.trend);
      default:
        return null;
    }
  }

  private detectAnomaly(event: StreamEventEntity, config: any): any {
    // Simplified anomaly detection using statistical method
    const value = event.value[config.features?.[0] || 'value'];
    if (value === undefined) return null;

    // Use simple z-score based detection
    const mean = 100; // Would be computed from window
    const std = 20;   // Would be computed from window
    const zScore = Math.abs((value - mean) / std);

    if (zScore > 3 * (config.sensitivity || 1)) {
      return {
        detectionId: crypto.randomUUID(),
        timestamp: new Date(),
        confidence: Math.min(0.99, zScore / 5),
        matchedEvents: [event.id],
        context: { zScore, value, mean, std },
        alertTriggered: false,
      };
    }
    return null;
  }

  private detectSequence(event: StreamEventEntity, sequence: any[]): any {
    // Simplified sequence detection
    return null;
  }

  private detectFrequency(event: StreamEventEntity, config: any): any {
    // Simplified frequency detection
    return null;
  }

  private detectCorrelation(event: StreamEventEntity, config: any): any {
    // Simplified correlation detection
    return null;
  }

  private detectTrend(event: StreamEventEntity, config: any): any {
    // Simplified trend detection
    return null;
  }

  private async triggerPatternAlert(event: StreamEventEntity, pattern: StreamPatternEntity, match: any): Promise<void> {
    const alert = this.alertRepo.create({
      streamId: event.streamId,
      organizationId: event.organizationId,
      name: `Pattern Match: ${pattern.name}`,
      description: `Pattern ${pattern.name} detected with confidence ${(match.confidence * 100).toFixed(1)}%`,
      severity: match.confidence > 0.9 ? AlertSeverity.CRITICAL : match.confidence > 0.7 ? AlertSeverity.HIGH : AlertSeverity.MEDIUM,
      status: AlertStatus.FIRING,
      condition: {
        type: 'pattern',
        metric: 'confidence',
        operator: 'gte',
        threshold: pattern.detection?.minConfidence || 0.7,
        evaluationIntervalMs: 0,
        consecutiveTriggers: 1,
        patternId: pattern.id,
        matchId: match.detectionId,
      },
      context: {
        streamName: event.stream?.name || '',
        streamType: event.stream?.streamType || '',
        metricValue: match.confidence,
        thresholdValue: pattern.detection?.minConfidence || 0.7,
        dimensionValues: match.context,
        relatedEvents: match.matchedEvents,
        affectedEntities: [event.streamId],
      },
      firedAt: new Date(),
      fireCount: 1,
    });

    await this.alertRepo.save(alert);

    // Queue notification
    await this.alertingQueue.add('send-alert', { alertId: alert.id }, { priority: 5 });
  }

  private async evaluateAlerts(event: StreamEventEntity): Promise<any[]> {
    const triggers = [];
    const alerts = await this.alertRepo.find({ 
      where: { streamId: event.streamId, status: In([AlertStatus.PENDING, AlertStatus.FIRING]) } 
    });

    for (const alert of alerts) {
      if (alert.suppression?.enabled) {
        // Check suppression rules
        const suppressed = alert.suppression.rules?.some(rule => {
          try {
            return new Function('event', `with(event) { return ${rule.condition}; }`)(event.value);
          } catch {
            return false;
          }
        });
        if (suppressed) continue;
      }

      const condition = alert.condition;
      const metricValue = this.getMetricValue(event, condition.metric);
      
      if (metricValue === undefined) continue;

      let triggered = false;
      const numericThreshold = Array.isArray(condition.threshold)
        ? condition.threshold[0]
        : condition.threshold;
      switch (condition.operator) {
        case 'gt': triggered = metricValue > numericThreshold; break;
        case 'gte': triggered = metricValue >= numericThreshold; break;
        case 'lt': triggered = metricValue < numericThreshold; break;
        case 'lte': triggered = metricValue <= numericThreshold; break;
        case 'eq': triggered = metricValue === numericThreshold; break;
        case 'neq': triggered = metricValue !== numericThreshold; break;
        case 'between': 
          triggered = metricValue >= (condition.threshold as number[])[0] && metricValue <= (condition.threshold as number[])[1]; 
          break;
        case 'not_between': 
          triggered = metricValue < (condition.threshold as number[])[0] || metricValue > (condition.threshold as number[])[1]; 
          break;
      }

      if (triggered) {
        alert.status = AlertStatus.FIRING;
        alert.firedAt = new Date();
        alert.fireCount++;
        alert.context = {
          ...alert.context,
          metricValue,
          thresholdValue: numericThreshold,
          dimensionValues: this.extractDimensions(event),
          relatedEvents: [event.id],
        };
        await this.alertRepo.save(alert);

        triggers.push({ alertId: alert.id, severity: alert.severity, message: alert.description });

        // Queue notification
        await this.alertingQueue.add('send-alert', { alertId: alert.id }, { priority: 5 });
      }
    }

    return triggers;
  }

  private getMetricValue(event: StreamEventEntity, metric: string): number | undefined {
    // Extract metric from event value or compute from window
    return event.value[metric];
  }

  private extractDimensions(event: StreamEventEntity): Record<string, any> {
    return { key: event.key, partition: event.partition };
  }

  private async writeToSinks(event: StreamEventEntity): Promise<any[]> {
    const results = [];

    for (const sink of event.stream.sinks || []) {
      if (!sink.enabled) continue;

      const startTime = Date.now();
      try {
        // Apply filter
        if (sink.filter) {
          const passes = this.evaluateFilter(event.value, sink.filter);
          if (!passes) {
            results.push({ sinkId: sink.id, success: true, error: null, durationMs: Date.now() - startTime, timestamp: new Date(), filtered: true });
            continue;
          }
        }

        // Apply transformation
        let output = { ...event.value };
        if (sink.transform) {
          output = await this.executeCustomTransform(output, sink.transform);
        }

        // In production, would write to actual sink (Kafka, database, etc.)
        // For now, simulate success
        await new Promise(resolve => setTimeout(resolve, 1));

        results.push({ sinkId: sink.id, success: true, error: null, durationMs: Date.now() - startTime, timestamp: new Date() });
      } catch (error) {
        results.push({ sinkId: sink.id, success: false, error: error.message, durationMs: Date.now() - startTime, timestamp: new Date() });
      }
    }

    return results;
  }

  private async updateAggregations(event: StreamEventEntity): Promise<void> {
    const aggregations = await this.aggregationRepo.find({ 
      where: { streamId: event.streamId, status: AggregationStatus.RUNNING } 
    });

    for (const agg of aggregations) {
      // Check filter
      if (agg.filter) {
        const passes = this.evaluateFilter(event.value, agg.filter.expression);
        if (!passes) {
          agg.metrics.eventsFiltered++;
          await this.aggregationRepo.save(agg);
          continue;
        }
      }

      // Extract key and value
      const key = this.extractAggregationKey(event, agg.keySelector);
      const value = this.extractAggregationValue(event, agg.valueSelector);

      // Update aggregation state
      this.updateAggregationState(agg, key, value);

      agg.metrics.eventsProcessed++;
      agg.metrics.updatesCount++;
      agg.metrics.avgProcessingTimeMs = (agg.metrics.avgProcessingTimeMs * (agg.metrics.updatesCount - 1) + 1) / agg.metrics.updatesCount;
      await this.aggregationRepo.save(agg);
    }
  }

  private extractAggregationKey(event: StreamEventEntity, keySelector: any): string {
    if (!keySelector || !keySelector.fields) return 'global';
    return keySelector.fields.map(f => event.value[f] || event.key?.[f] || 'null').join(',');
  }

  private extractAggregationValue(event: StreamEventEntity, valueSelector: any): any {
    if (!valueSelector) return 1;
    return event.value[valueSelector.field] || 1;
  }

  private updateAggregationState(agg: StreamAggregationEntity, key: string, value: any): void {
    const state = agg.state;
    const output = agg.output;

    switch (agg.aggregationType) {
      case AggregationType.COUNT:
        state.count = (state.count || 0) + 1;
        output.currentValue = state.count;
        break;
      case AggregationType.SUM:
        state.sum = (state.sum || 0) + Number(value);
        output.currentValue = state.sum;
        break;
      case AggregationType.AVG:
        state.count = (state.count || 0) + 1;
        state.sum = (state.sum || 0) + Number(value);
        output.currentValue = state.sum / state.count;
        break;
      case AggregationType.MIN:
        state.min = state.min !== null && state.min !== undefined ? Math.min(state.min, Number(value)) : Number(value);
        output.currentValue = state.min;
        break;
      case AggregationType.MAX:
        state.max = state.max !== null && state.max !== undefined ? Math.max(state.max, Number(value)) : Number(value);
        output.currentValue = state.max;
        break;
      case AggregationType.COUNT_DISTINCT:
        state.distinctSet = state.distinctSet || [];
        if (!state.distinctSet.includes(value)) {
          state.distinctSet.push(value);
        }
        output.currentValue = state.distinctSet.length;
        break;
      case AggregationType.PERCENTILE:
        // Would use t-digest or similar
        output.currentValue = value;
        break;
    }

    output.previousValue = output.currentValue;
    output.change = output.currentValue - output.previousValue;
    output.changePercent = output.previousValue !== 0 ? (output.change / output.previousValue) * 100 : 0;
    output.trend = output.change > 0 ? 'increasing' : output.change < 0 ? 'decreasing' : 'stable';
    output.lastUpdated = new Date();
    output.history.push({ timestamp: new Date(), value: output.currentValue, count: state.count });
    if (output.history.length > 1000) output.history.shift();
  }

  // ==================== CHECKPOINTING ====================

  async createCheckpoint(
    streamId: string,
    organizationId: string,
    trigger: 'periodic' | 'manual' | 'savepoint' | 'recovery' | 'shutdown' = 'manual',
  ): Promise<StreamCheckpointEntity> {
    const stream = await this.getStream(organizationId, streamId);
    const context = this.activeStreams.get(streamId);

    const checkpoint = this.checkpointRepo.create({
      streamId,
      organizationId,
      checkpointId: `chk-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
      status: CheckpointStatus.IN_PROGRESS,
      state: {
        operatorStates: [],
        keyedStates: [],
        broadcastStates: [],
      },
      metadata: {
        triggeredBy: trigger,
        alignmentTimeout: false,
        unalignedCheckpoint: false,
        checkpointOptions: {},
      },
      metrics: {
        durationMs: 0,
        stateSizeBytes: 0,
        bufferedBytes: 0,
        numOperators: 0,
        numKeyedStates: 0,
        numBroadcastStates: 0,
        alignmentDurationMs: 0,
        syncDurationMs: 0,
        asyncDurationMs: 0,
      },
      storage: {
        type: 'filesystem',
        path: `/checkpoints/${streamId}`,
        encryption: true,
        compression: true,
      },
      startedAt: new Date(),
    });

    const saved = await this.checkpointRepo.save(checkpoint);

    // Simulate checkpoint creation
    setTimeout(async () => {
      try {
        // Collect state from all operators
        const operatorStates = this.collectOperatorStates(streamId);
        const keyedStates = this.collectKeyedStates(streamId);
        
        saved.state = { operatorStates, keyedStates, broadcastStates: [] };
        saved.metrics = {
          durationMs: 100,
          stateSizeBytes: JSON.stringify(saved.state).length,
          bufferedBytes: 0,
          numOperators: operatorStates.length,
          numKeyedStates: keyedStates.length,
          numBroadcastStates: 0,
          alignmentDurationMs: 10,
          syncDurationMs: 50,
          asyncDurationMs: 40,
        };
        saved.status = CheckpointStatus.COMPLETED;
        saved.completedAt = new Date();
        await this.checkpointRepo.save(saved);

        // Update stream metrics
        stream.metrics.checkpointCount++;
        stream.metrics.lastCheckpointAt = new Date();
        await this.streamRepo.save(stream);

        this.eventEmitter.emit('checkpoint.completed', { checkpointId: saved.id, streamId });
      } catch (error) {
        saved.status = CheckpointStatus.FAILED;
        saved.errorMessage = error.message;
        saved.errorDetails = { stack: error.stack };
        saved.completedAt = new Date();
        await this.checkpointRepo.save(saved);
      }
    }, 100);

    return saved;
  }

  private collectOperatorStates(streamId: string): any[] {
    // In production, would collect from actual operators
    return [];
  }

  private collectKeyedStates(streamId: string): any[] {
    // In production, would collect from keyed state backend
    return [];
  }

  // ==================== WINDOW MANAGEMENT ====================

  @Cron(CronExpression.EVERY_10_SECONDS)
  async manageWindows(): Promise<void> {
    const openWindows = await this.windowRepo.find({ where: { status: WindowStatus.OPEN } });

    for (const window of openWindows) {
      const now = Date.now();
      const windowEnd = window.endTime.getTime();

      if (now >= windowEnd) {
        // Close window
        await this.closeWindow(window);
      } else if (now >= windowEnd - 10000) {
        // Preparing to close
        window.status = WindowStatus.CLOSING;
        await this.windowRepo.save(window);
      }
    }
  }

  private async closeWindow(window: StreamWindowEntity): Promise<void> {
    window.status = WindowStatus.CLOSED;
    window.closedAt = new Date();
    await this.windowRepo.save(window);

    // Fire window
    await this.fireWindow(window);

    // Create new window if sliding/hopping
    if ([WindowType.HOPPING, WindowType.SLIDING].includes(window.windowType)) {
      await this.createNextWindow(window);
    }

    this.activeWindows.delete(window.id);
  }

  private async fireWindow(window: StreamWindowEntity): Promise<void> {
    const context = this.activeWindows.get(window.id);
    if (!context) return;

    // Compute aggregations for this window
    const aggregations = await this.aggregationRepo.find({ where: { streamId: window.streamId, windowId: window.id } });

    const outputAggregations: Record<string, any> = {};
    for (const agg of aggregations) {
      outputAggregations[agg.name] = agg.output.currentValue;
      // Reset for next window if tumbling
      if (window.windowType === WindowType.TUMBLING) {
        agg.state = { value: 0, count: 0, sum: 0, min: null, max: null, distinctSet: [], sketches: {}, customState: {} };
        agg.output = { currentValue: 0, previousValue: 0, change: 0, changePercent: 0, trend: 'stable', lastUpdated: new Date(), history: [] };
        await this.aggregationRepo.save(agg);
      }
    }

    window.output = {
      events: context.events.slice(-100), // Keep last 100 events
      aggregations: outputAggregations,
      schema: {},
    };
    window.status = WindowStatus.EMITTED;
    window.emittedAt = new Date();
    window.metrics.emittedCount++;
    await this.windowRepo.save(window);

    // Emit window results
    this.eventEmitter.emit('window.emitted', {
      windowId: window.id,
      streamId: window.streamId,
      aggregations: outputAggregations,
      eventCount: context.events.length,
    });
  }

  private async createNextWindow(previousWindow: StreamWindowEntity): Promise<void> {
    const slide = previousWindow.slide || previousWindow.size;
    const newWindow = this.windowRepo.create({
      streamId: previousWindow.streamId,
      organizationId: previousWindow.organizationId,
      name: `${previousWindow.name}-${Date.now()}`,
      windowType: previousWindow.windowType,
      status: WindowStatus.OPEN,
      key: previousWindow.key,
      startTime: previousWindow.endTime,
      endTime: new Date(previousWindow.endTime.getTime() + (previousWindow.size || slide)),
      size: previousWindow.size,
      slide: previousWindow.slide,
      sessionGap: previousWindow.sessionGap,
      trigger: previousWindow.trigger,
      allowedLateness: previousWindow.allowedLateness,
      accumulationMode: previousWindow.accumulationMode,
      state: {
        eventCount: 0,
        byteSize: 0,
        minEventTime: null,
        maxEventTime: null,
        aggregations: {},
        customState: {},
      },
      metrics: {
        eventsAdded: 0,
        eventsRemoved: 0,
        mergesCount: 0,
        splitsCount: 0,
        lateEventsCount: 0,
        emittedCount: 0,
        avgProcessingTimeMs: 0,
        stateSizeBytes: 0,
      },
    });

    await this.windowRepo.save(newWindow);
    this.activeWindows.set(newWindow.id, {
      windowId: newWindow.id,
      streamId: newWindow.streamId,
      key: JSON.stringify(newWindow.key),
      startTime: newWindow.startTime,
      endTime: newWindow.endTime,
      events: [],
      aggregations: new Map(),
      state: newWindow.state,
    });
  }

  // ==================== PATTERN TRAINING ====================

  async trainPattern(organizationId: string, patternId: string, userId: string): Promise<StreamPatternEntity> {
    const pattern = await this.patternRepo.findOne({ where: { id: patternId, organizationId } });
    if (!pattern) throw new NotFoundException('Pattern not found');

    pattern.status = PatternStatus.TRAINING;
    await this.patternRepo.save(pattern);

    // Get training data from stream events
    const events = await this.eventRepo.find({
      where: { streamId: pattern.streamId },
      order: { eventTime: 'ASC' },
      take: 10000,
    });

    // Train model based on pattern type
    const model = await this.trainPatternModel(pattern, events);

    pattern.model = model;
    pattern.status = PatternStatus.TRAINED;
    pattern.trainedAt = new Date();
    pattern.retrainCount++;
    await this.patternRepo.save(pattern);

    // Cache model
    this.patternModels.set(pattern.id, model);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'pattern.train',
      entityType: 'stream_pattern',
      entityId: patternId,
    });

    return pattern;
  }

  private async trainPatternModel(pattern: StreamPatternEntity, events: StreamEventEntity[]): Promise<any> {
    const startTime = Date.now();
    const dataPoints = events.length;

    // Simulate training based on pattern type
    let accuracy = 0.85;
    let precision = 0.82;
    let recall = 0.80;
    let f1Score = 0.81;
    let auc = 0.88;

    switch (pattern.patternType) {
      case PatternType.ANOMALY:
        // Isolation Forest simulation
        accuracy = 0.90;
        precision = 0.88;
        recall = 0.85;
        f1Score = 0.86;
        auc = 0.92;
        break;
      case PatternType.FORECASTING:
        // ARIMA/Prophet simulation
        accuracy = 0.82;
        precision = 0.80;
        recall = 0.78;
        f1Score = 0.79;
        auc = 0.85;
        break;
    }

    return {
      version: `v${pattern.retrainCount + 1}.0.0`,
      trainedAt: new Date(),
      trainingDataPoints: dataPoints,
      trainingDurationMs: Date.now() - startTime,
      accuracy,
      precision,
      recall,
      f1Score,
      auc,
      hyperparameters: pattern.definition?.anomaly?.modelConfig || pattern.definition?.forecasting?.modelConfig || {},
      featureImportance: { value: 0.6, timestamp: 0.3, other: 0.1 },
      modelArtifact: `models/${pattern.id}/${Date.now()}.pkl`,
    };
  }

  // ==================== ALERT MANAGEMENT ====================

  async acknowledgeAlert(organizationId: string, alertId: string, userId: string): Promise<StreamAlertEntity> {
    const alert = await this.alertRepo.findOne({ where: { id: alertId, organizationId } });
    if (!alert) throw new NotFoundException('Alert not found');

    alert.status = AlertStatus.ACKNOWLEDGED;
    alert.acknowledgedAt = new Date();
    alert.acknowledgedById = userId;
    alert.acknowledgementCount++;
    await this.alertRepo.save(alert);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'alert.acknowledge',
      entityType: 'stream_alert',
      entityId: alertId,
    });

    return alert;
  }

  async resolveAlert(organizationId: string, alertId: string, userId: string, notes?: string): Promise<StreamAlertEntity> {
    const alert = await this.alertRepo.findOne({ where: { id: alertId, organizationId } });
    if (!alert) throw new NotFoundException('Alert not found');

    alert.status = AlertStatus.RESOLVED;
    alert.resolvedAt = new Date();
    alert.resolvedById = userId;
    alert.resolutionNotes = notes;
    await this.alertRepo.save(alert);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'alert.resolve',
      entityType: 'stream_alert',
      entityId: alertId,
      metadata: { notes },
    });

    return alert;
  }

  // ==================== PROJECTIONS ====================

  async createProjection(
    organizationId: string,
    userId: string,
    data: {
      streamId: string;
      name: string;
      description?: string;
      definition: StreamProjectionEntity['definition'];
      schema: StreamProjectionEntity['schema'];
      storage: StreamProjectionEntity['storage'];
    },
  ): Promise<StreamProjectionEntity> {
    const stream = await this.getStream(organizationId, data.streamId);

    const projection = this.projectionRepo.create({
      streamId: data.streamId,
      organizationId,
      name: data.name,
      description: data.description,
      status: ProjectionStatus.INITIALIZING,
      definition: data.definition,
      schema: data.schema,
      storage: data.storage,
      state: {
        rowCount: 0,
        byteSize: 0,
        lastEventTime: null,
        lastProcessedOffset: null,
        checkpoint: {},
      },
      metrics: {
        eventsProcessed: 0,
        rowsInserted: 0,
        rowsUpdated: 0,
        rowsDeleted: 0,
        rebuildsCount: 0,
        avgRefreshTimeMs: 0,
        queryLatencyP50Ms: 0,
        queryLatencyP95Ms: 0,
        queryLatencyP99Ms: 0,
        storageSizeBytes: 0,
        lastRefreshedAt: null,
      },
      queries: [],
    });

    const saved = await this.projectionRepo.save(projection);

    // Start projection build
    this.buildProjection(saved).catch(err => this.logger.error(`Projection build failed:`, err));

    await this.auditService.log({
      organizationId,
      userId,
      action: 'projection.create',
      entityType: 'stream_projection',
      entityId: saved.id,
    });

    return saved;
  }

  private async buildProjection(projection: StreamProjectionEntity): Promise<void> {
    projection.status = ProjectionStatus.RUNNING;
    projection.startedAt = new Date();
    await this.projectionRepo.save(projection);

    // In production, would execute Flink SQL / KSQL / custom query
    // Simulate build
    await new Promise(resolve => setTimeout(resolve, 5000));

    projection.status = ProjectionStatus.COMPLETED;
    projection.completedAt = new Date();
    projection.state = {
      rowCount: 10000,
      byteSize: 1024 * 1024 * 10,
      lastEventTime: new Date(),
      lastProcessedOffset: '10000',
      checkpoint: {},
    };
    projection.metrics = {
      eventsProcessed: 10000,
      rowsInserted: 10000,
      rowsUpdated: 0,
      rowsDeleted: 0,
      rebuildsCount: 0,
      avgRefreshTimeMs: 100,
      queryLatencyP50Ms: 50,
      queryLatencyP95Ms: 150,
      queryLatencyP99Ms: 300,
      storageSizeBytes: 1024 * 1024 * 10,
      lastRefreshedAt: new Date(),
    };
    await this.projectionRepo.save(projection);
  }

  async refreshProjection(organizationId: string, projectionId: string): Promise<StreamProjectionEntity> {
    const projection = await this.projectionRepo.findOne({ where: { id: projectionId, organizationId } });
    if (!projection) throw new NotFoundException('Projection not found');

    if (projection.status === ProjectionStatus.RUNNING) {
      throw new BadRequestException('Projection is already refreshing');
    }

    projection.status = ProjectionStatus.REBUILDING;
    await this.projectionRepo.save(projection);

    this.buildProjection(projection).catch(err => this.logger.error(`Projection refresh failed:`, err));

    return projection;
  }

  // ==================== ANALYTICS & MONITORING ====================

  async getStreamMetrics(organizationId: string, streamId: string): Promise<any> {
    const stream = await this.getStream(organizationId, streamId);
    const context = this.activeStreams.get(streamId);

    return {
      stream: {
        id: stream.id,
        name: stream.name,
        status: stream.status,
        streamType: stream.streamType,
        uptimePercent: stream.metrics.uptimePercent,
      },
      metrics: {
        ...stream.metrics,
        eventsInFlight: context?.eventsProcessed || 0,
        activeWindows: Array.from(this.activeWindows.values()).filter(w => w.streamId === streamId).length,
        activeAggregations: (await this.aggregationRepo.count({ where: { streamId, status: AggregationStatus.RUNNING } })),
        activePatterns: (await this.patternRepo.count({ where: { streamId, status: PatternStatus.TRAINED } })),
        activeAlerts: (await this.alertRepo.count({ where: { streamId, status: In([AlertStatus.FIRING, AlertStatus.ACKNOWLEDGED]) } })),
      },
      resourceUsage: stream.resourceUsage,
      scaling: stream.scaling,
      lastUpdated: new Date(),
    };
  }

  async getWindowMetrics(organizationId: string, streamId: string): Promise<any> {
    const windows = await this.windowRepo.find({ where: { streamId } });
    return windows.map(w => ({
      id: w.id,
      name: w.name,
      type: w.windowType,
      status: w.status,
      startTime: w.startTime,
      endTime: w.endTime,
      eventCount: w.state?.eventCount || 0,
      metrics: w.metrics,
    }));
  }

  async getAggregationMetrics(organizationId: string, streamId: string): Promise<any> {
    const aggregations = await this.aggregationRepo.find({ where: { streamId } });
    return aggregations.map(a => ({
      id: a.id,
      name: a.name,
      type: a.aggregationType,
      status: a.status,
      currentValue: a.output?.currentValue,
      trend: a.output?.trend,
      changePercent: a.output?.changePercent,
      metrics: a.metrics,
    }));
  }

  async getAlertMetrics(organizationId: string, streamId: string): Promise<any> {
    const alerts = await this.alertRepo.find({ where: { streamId } });
    const firing = alerts.filter(a => a.status === AlertStatus.FIRING);
    const acknowledged = alerts.filter(a => a.status === AlertStatus.ACKNOWLEDGED);
    const resolved = alerts.filter(a => a.status === AlertStatus.RESOLVED);

    return {
      total: alerts.length,
      firing: firing.length,
      acknowledged: acknowledged.length,
      resolved: resolved.length,
      bySeverity: alerts.reduce((acc, a) => { acc[a.severity] = (acc[a.severity] || 0) + 1; return acc; }, {} as Record<string, number>),
      avgTimeToAcknowledge: firing.length > 0 ? firing.reduce((s, a) => s + (a.metrics?.avgTimeToAcknowledgeMs || 0), 0) / firing.length : 0,
      avgTimeToResolve: resolved.length > 0 ? resolved.reduce((s, a) => s + (a.metrics?.avgTimeToResolveMs || 0), 0) / resolved.length : 0,
      mttr: resolved.length > 0 ? resolved.reduce((s, a) => s + (a.metrics?.mttrMs || 0), 0) / resolved.length : 0,
      falsePositiveRate: alerts.length > 0 ? alerts.reduce((s, a) => s + (a.metrics?.falsePositiveRate || 0), 0) / alerts.length : 0,
    };
  }

  async getPatternMetrics(organizationId: string, streamId: string): Promise<any> {
    const patterns = await this.patternRepo.find({ where: { streamId } });
    return patterns.map(p => ({
      id: p.id,
      name: p.name,
      type: p.patternType,
      status: p.status,
      accuracy: p.model?.accuracy,
      precision: p.model?.precision,
      recall: p.model?.recall,
      f1Score: p.model?.f1Score,
      totalDetections: p.metrics?.totalDetections,
      avgConfidence: p.metrics?.avgConfidence,
      lastDetectionAt: p.metrics?.lastDetectionAt,
    }));
  }

  // ==================== INTEGRATION WITH OTHER SERVICES ====================

  async enrichWithDigitalTwin(event: StreamEventEntity): Promise<any> {
    // Enrich event with supply chain digital twin data
    if (event.value.supply_chain_context) {
      const context = event.value.supply_chain_context;
      const twinData = await this.digitalTwinService.getRealTimeState(context.organization_id, {
        node_id: context.node_id,
        product_id: context.product_id,
        hours: 1,
      });
      return { digital_twin: twinData };
    }
    return {};
  }

  async triggerOptimization(event: StreamEventEntity): Promise<any> {
    // Trigger optimization based on stream events
    if (event.value.optimization_trigger) {
      const trigger = event.value.optimization_trigger;
      return this.optimizationService.solveOptimizationProblem(
        event.organizationId,
        'system',
        trigger.problem,
      );
    }
    return null;
  }

  async delegateToSwarm(event: StreamEventEntity): Promise<any> {
    // Delegate complex processing to AI agent swarm
    if (event.value.swarm_task) {
      const task = event.value.swarm_task;
      return this.swarmService.createExecution(
        event.organizationId,
        task.user_id || 'system',
        {
          swarmId: task.swarm_id,
          name: task.name || 'stream-triggered-execution',
          description: task.description,
          triggerData: task.input,
        },
      );
    }
    return null;
  }
}