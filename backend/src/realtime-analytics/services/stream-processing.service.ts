import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { StreamEntity, StreamStatus, StreamType, ProcessingMode, StreamSourceConfig, StreamSinkConfig, StreamProcessingConfig, StreamMetrics } from '../entities/stream.entity';
import { RealtimeMetric } from '../entities/realtime-metric.entity';
import { OrganizationEntity } from '../../iam/entities/organization.entity';

export interface StreamRecord {
  key?: string;
  value: any;
  timestamp: Date;
  headers?: Record<string, string>;
  partition?: number;
  offset?: string;
}

export interface ProcessingResult {
  processed: number;
  succeeded: number;
  failed: number;
  latencyMs: number;
  output?: StreamRecord[];
}

export interface StreamOperator {
  name: string;
  process(record: StreamRecord): Promise<StreamRecord | StreamRecord[] | null>;
}

@Injectable()
export class StreamProcessingService implements OnModuleInit, OnModuleDestroy {
  readonly logger = new Logger(StreamProcessingService.name);
  private activeStreams: Map<string, StreamProcessor> = new Map();
  private operators: Map<string, StreamOperator> = new Map();

  constructor(
    @InjectRepository(StreamEntity)
    private readonly streamRepo: Repository<StreamEntity>,
    @InjectRepository(RealtimeMetric)
    private readonly metricRepo: Repository<RealtimeMetric>,
    @InjectRepository(OrganizationEntity)
    private readonly orgRepo: Repository<OrganizationEntity>,
  ) {}

  async onModuleInit() {
    try {
      this.registerBuiltinOperators();
      await this.startActiveStreams();
      this.logger.log('StreamProcessingService initialized');
    } catch (error) {
      this.logger.warn(`Non-fatal onModuleInit error: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  async onModuleDestroy() {
    await this.stopAllStreams();
    this.logger.log('StreamProcessingService destroyed');
  }

  private registerBuiltinOperators() {
    this.operators.set('map', {
      name: 'map',
      async process(record: StreamRecord) {
        return record;
      },
    });

    this.operators.set('filter', {
      name: 'filter',
      async process(record: StreamRecord) {
        return record;
      },
    });

    this.operators.set('window', {
      name: 'window',
      async process(record: StreamRecord) {
        return record;
      },
    });

    this.operators.set('aggregate', {
      name: 'aggregate',
      async process(record: StreamRecord) {
        return record;
      },
    });

    this.operators.set('join', {
      name: 'join',
      async process(record: StreamRecord) {
        return record;
      },
    });
  }

  private async startActiveStreams() {
    const streams = await this.streamRepo.find({
      where: { status: StreamStatus.RUNNING },
    });

    for (const stream of streams) {
      try {
        await this.startStream(stream.id);
      } catch (error) {
        this.logger.error(`Failed to start stream ${stream.id}:`, error);
      }
    }
  }

  async createStream(data: {
    organizationId: string;
    name: string;
    description?: string;
    streamType: StreamType;
    processingMode?: ProcessingMode;
    sourceConfig: StreamSourceConfig;
    sinkConfig?: StreamSinkConfig;
    processingConfig?: StreamProcessingConfig;
    parallelism?: number;
    bufferSize?: number;
    checkpointIntervalMs?: number;
    createdBy?: string;
  }): Promise<StreamEntity> {
    const stream = this.streamRepo.create({
      ...data,
      status: StreamStatus.CREATED,
      processingMode: data.processingMode || ProcessingMode.AT_LEAST_ONCE,
      parallelism: data.parallelism || 1,
      bufferSize: data.bufferSize || 1000,
      checkpointIntervalMs: data.checkpointIntervalMs || 5000,
      metrics: this.getInitialMetrics(),
    });

    return this.streamRepo.save(stream);
  }

  async startStream(streamId: string): Promise<void> {
    const stream = await this.streamRepo.findOne({ where: { id: streamId } });
    if (!stream) throw new Error('Stream not found');

    if (stream.status === StreamStatus.RUNNING) {
      this.logger.warn(`Stream ${streamId} is already running`);
      return;
    }

    await this.streamRepo.update(streamId, { status: StreamStatus.STARTING, startedAt: new Date() });

    try {
      const processor = new StreamProcessor(stream, this);
      await processor.start();
      this.activeStreams.set(streamId, processor);

      await this.streamRepo.update(streamId, { status: StreamStatus.RUNNING });
      this.logger.log(`Stream ${streamId} started`);
    } catch (error) {
      await this.streamRepo.update(streamId, { status: StreamStatus.ERROR });
      throw error;
    }
  }

  async stopStream(streamId: string): Promise<void> {
    const processor = this.activeStreams.get(streamId);
    if (!processor) {
      this.logger.warn(`Stream ${streamId} is not running`);
      return;
    }

    await processor.stop();
    this.activeStreams.delete(streamId);

    await this.streamRepo.update(streamId, { status: StreamStatus.STOPPED, stoppedAt: new Date() });
    this.logger.log(`Stream ${streamId} stopped`);
  }

  async pauseStream(streamId: string): Promise<void> {
    const processor = this.activeStreams.get(streamId);
    if (!processor) {
      throw new Error('Stream is not running');
    }

    await processor.pause();
    await this.streamRepo.update(streamId, { status: StreamStatus.PAUSED });
    this.logger.log(`Stream ${streamId} paused`);
  }

  async resumeStream(streamId: string): Promise<void> {
    const processor = this.activeStreams.get(streamId);
    if (!processor) {
      throw new Error('Stream is not running');
    }

    await processor.resume();
    await this.streamRepo.update(streamId, { status: StreamStatus.RUNNING });
    this.logger.log(`Stream ${streamId} resumed`);
  }

  async processRecord(streamId: string, record: StreamRecord): Promise<ProcessingResult> {
    const processor = this.activeStreams.get(streamId);
    if (!processor) {
      throw new Error('Stream is not running');
    }

    return processor.processRecord(record);
  }

  async getStreamMetrics(streamId: string): Promise<StreamMetrics | null> {
    const processor = this.activeStreams.get(streamId);
    if (processor) {
      return processor.getMetrics();
    }

    const stream = await this.streamRepo.findOne({ where: { id: streamId } });
    return stream?.metrics || null;
  }

  async updateStreamMetrics(streamId: string, metrics: Partial<StreamMetrics>): Promise<void> {
    const stream = await this.streamRepo.findOne({ where: { id: streamId } });
    if (!stream) return;

    const updatedMetrics = { ...stream.metrics, ...metrics };
    await this.streamRepo.update(streamId, { metrics: updatedMetrics });

    const processor = this.activeStreams.get(streamId);
    if (processor) {
      processor.updateMetrics(updatedMetrics);
    }
  }

  async listStreams(organizationId: string, status?: StreamStatus): Promise<StreamEntity[]> {
    const where: any = { organizationId };
    if (status) where.status = status;
    return this.streamRepo.find({ where, order: { createdAt: 'DESC' } });
  }

  async getStream(streamId: string): Promise<StreamEntity | null> {
    return this.streamRepo.findOne({ where: { id: streamId } });
  }

  async updateStream(streamId: string, data: Partial<StreamEntity>): Promise<StreamEntity | null> {
    await this.streamRepo.update(streamId, data);
    return this.getStream(streamId);
  }

  async deleteStream(streamId: string): Promise<void> {
    const processor = this.activeStreams.get(streamId);
    if (processor) {
      await processor.stop();
      this.activeStreams.delete(streamId);
    }
    await this.streamRepo.delete(streamId);
  }

  private async stopAllStreams(): Promise<void> {
    for (const [streamId, processor] of this.activeStreams) {
      try {
        await processor.stop();
        await this.streamRepo.update(streamId, { status: StreamStatus.STOPPED });
      } catch (error) {
        this.logger.error(`Failed to stop stream ${streamId}:`, error);
      }
    }
    this.activeStreams.clear();
  }

  getInitialMetrics(): StreamMetrics {
    return {
      recordsIn: 0,
      recordsOut: 0,
      recordsLate: 0,
      recordsDropped: 0,
      processingLatencyMs: 0,
      endToEndLatencyMs: 0,
      throughputPerSecond: 0,
      backpressureRatio: 0,
      checkpointDurationMs: 0,
      lastCheckpointAt: null,
      errorRate: 0,
    };
  }

  registerOperator(name: string, operator: StreamOperator): void {
    this.operators.set(name, operator);
  }

  getOperator(name: string): StreamOperator | undefined {
    return this.operators.get(name);
  }

  async emitMetric(metric: Partial<RealtimeMetric>): Promise<void> {
    const realtimeMetric = this.metricRepo.create({
      ...metric,
      timestamp: metric.timestamp || new Date(),
    });
    await this.metricRepo.save(realtimeMetric);
  }
}

class StreamProcessor {
  private stream: StreamEntity;
  private service: StreamProcessingService;
  private running = false;
  private paused = false;
  private metrics: StreamMetrics;
  private buffer: StreamRecord[] = [];
  private flushInterval?: NodeJS.Timeout;
  private checkpointInterval?: NodeJS.Timeout;

  constructor(stream: StreamEntity, service: StreamProcessingService) {
    this.stream = stream;
    this.service = service;
    this.metrics = stream.metrics || service.getInitialMetrics();
  }

  async start(): Promise<void> {
    this.running = true;
    this.paused = false;

    this.setupSourceConnection();
    this.setupProcessingPipeline();
    this.setupSinkConnection();
    this.startPeriodicTasks();
  }

  async stop(): Promise<void> {
    this.running = false;
    this.paused = false;

    if (this.flushInterval) clearInterval(this.flushInterval);
    if (this.checkpointInterval) clearInterval(this.checkpointInterval);

    await this.flushBuffer();
    await this.closeConnections();
  }

  async pause(): Promise<void> {
    this.paused = true;
  }

  async resume(): Promise<void> {
    this.paused = false;
  }

  async processRecord(record: StreamRecord): Promise<ProcessingResult> {
    const startTime = Date.now();
    this.metrics.recordsIn++;

    if (this.paused) {
      this.buffer.push(record);
      if (this.buffer.length > this.stream.bufferSize) {
        this.metrics.recordsDropped++;
        this.buffer.shift();
      }
      return { processed: 1, succeeded: 0, failed: 1, latencyMs: Date.now() - startTime };
    }

    try {
      let processedRecord: StreamRecord | StreamRecord[] | null = record;

      for (const operatorConfig of this.stream.processingConfig?.customOperators || []) {
        const operator = this.service.getOperator(operatorConfig.name);
        if (operator) {
          if (Array.isArray(processedRecord)) {
            const results: StreamRecord[] = [];
            for (const r of processedRecord) {
              const result = await operator.process(r);
              if (result) {
                if (Array.isArray(result)) results.push(...result);
                else results.push(result);
              }
            }
            processedRecord = results;
          } else if (processedRecord) {
            processedRecord = await operator.process(processedRecord);
          }
        }
      }

      if (processedRecord) {
        const records = Array.isArray(processedRecord) ? processedRecord : [processedRecord];
        for (const r of records) {
          this.metrics.recordsOut++;
          await this.writeToSink(r);
        }
      }

      const latencyMs = Date.now() - startTime;
      this.metrics.processingLatencyMs = (this.metrics.processingLatencyMs + latencyMs) / 2;
      this.metrics.throughputPerSecond = this.metrics.recordsOut / ((Date.now() - (this.stream.startedAt?.getTime() || Date.now())) / 1000);

      return { processed: 1, succeeded: 1, failed: 0, latencyMs };
    } catch (error) {
      this.metrics.recordsDropped++;
      this.metrics.errorRate = this.metrics.recordsDropped / Math.max(this.metrics.recordsIn, 1);
      this.service.logger.error('Record processing failed:', error);
      return { processed: 1, succeeded: 0, failed: 1, latencyMs: Date.now() - startTime };
    }
  }

  getMetrics(): StreamMetrics {
    return { ...this.metrics };
  }

  updateMetrics(metrics: Partial<StreamMetrics>): void {
    this.metrics = { ...this.metrics, ...metrics };
  }

  private setupSourceConnection(): void {
    this.service.logger.debug(`Setting up source connection for stream ${this.stream.id}`);
  }

  private setupProcessingPipeline(): void {
    this.service.logger.debug(`Setting up processing pipeline for stream ${this.stream.id}`);
  }

  private setupSinkConnection(): void {
    this.service.logger.debug(`Setting up sink connection for stream ${this.stream.id}`);
  }

  private startPeriodicTasks(): void {
    this.flushInterval = setInterval(() => this.flushBuffer(), 1000);
    this.checkpointInterval = setInterval(() => this.checkpoint(), this.stream.checkpointIntervalMs);
  }

  private async flushBuffer(): Promise<void> {
    if (this.buffer.length === 0) return;

    const records = [...this.buffer];
    this.buffer = [];

    for (const record of records) {
      await this.processRecord(record);
    }
  }

  private async checkpoint(): Promise<void> {
    const startTime = Date.now();
    this.metrics.lastCheckpointAt = new Date();
    this.metrics.checkpointDurationMs = Date.now() - startTime;
    this.service.logger.debug(`Checkpoint completed for stream ${this.stream.id}`);
  }

  private async writeToSink(record: StreamRecord): Promise<void> {
    this.service.logger.debug(`Writing record to sink for stream ${this.stream.id}`);
  }

  private async closeConnections(): Promise<void> {
    this.service.logger.debug(`Closing connections for stream ${this.stream.id}`);
  }
}
