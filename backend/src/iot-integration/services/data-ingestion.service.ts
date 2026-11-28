import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';

import {
  DeviceEntity,
} from '../entities/device.entity';
import {
  DataStreamEntity,
  DataStreamType,
  DataStreamEncoding,
  DataStreamStatus,
} from '../entities/data-stream.entity';
import { DigitalTwinService } from '../../digital-twin/digital-twin.service';
import { TelemetryDataType, TelemetryQuality } from '../../digital-twin/entities/digital-twin-telemetry.entity';
import { AiMlModule } from '../../ai-ml/ai-ml.module';

export interface IngestedDataPoint {
  deviceId: string;
  streamName: string;
  timestamp: Date;
  payload: any;
  encoding: DataStreamEncoding;
  metadata?: Record<string, any>;
  quality?: 'good' | 'uncertain' | 'bad';
}

export interface IngestionResult {
  accepted: number;
  rejected: number;
  errors: Array<{ index: number; error: string }>;
  processedAt: Date;
}

export interface StreamProcessor {
  name: string;
  process(dataPoints: IngestedDataPoint[]): Promise<IngestedDataPoint[]>;
}

@Injectable()
export class DataIngestionService {
  private readonly logger = new Logger(DataIngestionService.name);
  private processors: Map<string, StreamProcessor> = new Map();
  private ingestionBuffer: Map<string, IngestedDataPoint[]> = new Map();
  private bufferFlushInterval = 5000; // 5 seconds
  private maxBufferSize = 1000;

  constructor(
    @InjectRepository(DeviceEntity)
    private readonly deviceRepo: Repository<DeviceEntity>,
    @InjectRepository(DataStreamEntity)
    private readonly streamRepo: Repository<DataStreamEntity>,
    private readonly dataSource: DataSource,
    private readonly config: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    @Inject(forwardRef(() => DigitalTwinService))
    private readonly digitalTwinService: DigitalTwinService,
    @Inject(forwardRef(() => AiMlModule))
    private readonly aiMlModule: AiMlModule,
  ) {
    this.registerBuiltInProcessors();
    this.startBufferFlusher();
  }

  private registerBuiltInProcessors(): void {
    this.registerProcessor(new ValidationProcessor());
    this.registerProcessor(new TransformationProcessor());
    this.registerProcessor(new EnrichmentProcessor());
    this.registerProcessor(new AnomalyDetectionProcessor());
    this.registerProcessor(new AggregationProcessor());
  }

  registerProcessor(processor: StreamProcessor): void {
    this.processors.set(processor.name, processor);
    this.logger.log(`Registered stream processor: ${processor.name}`);
  }

  async ingestDataPoint(dataPoint: IngestedDataPoint): Promise<void> {
    await this.ingestBatch([dataPoint]);
  }

  async ingestBatch(dataPoints: IngestedDataPoint[]): Promise<IngestionResult> {
    const errors: Array<{ index: number; error: string }> = [];
    const validPoints: IngestedDataPoint[] = [];

    // Validate each data point
    for (let i = 0; i < dataPoints.length; i++) {
      const point = dataPoints[i];
      try {
        await this.validateDataPoint(point);
        validPoints.push(point);
      } catch (error) {
        errors.push({ index: i, error: error.message });
      }
    }

    // Process through pipeline
    let processedPoints = validPoints;
    for (const processor of this.processors.values()) {
      try {
        processedPoints = await processor.process(processedPoints);
      } catch (error) {
        this.logger.error(`Processor ${processor.name} failed:`, error);
      }
    }

    // Route to destinations
    await this.routeToDestinations(processedPoints);

    // Buffer for batch writes
    for (const point of processedPoints) {
      const key = `${point.deviceId}:${point.streamName}`;
      if (!this.ingestionBuffer.has(key)) {
        this.ingestionBuffer.set(key, []);
      }
      const buffer = this.ingestionBuffer.get(key)!;
      buffer.push(point);

      if (buffer.length >= this.maxBufferSize) {
        await this.flushBuffer(key);
      }
    }

    return {
      accepted: processedPoints.length,
      rejected: errors.length,
      errors,
      processedAt: new Date(),
    };
  }

  private async validateDataPoint(point: IngestedDataPoint): Promise<void> {
    // Check device exists
    const device = await this.deviceRepo.findOne({ where: { id: point.deviceId } });
    if (!device) throw new BadRequestException('Device not found');

    // Check stream exists
    const stream = await this.streamRepo.findOne({
      where: { deviceId: point.deviceId, name: point.streamName }
    });
    if (!stream) throw new BadRequestException('Data stream not found');
    if (stream.status !== DataStreamStatus.ACTIVE) {
      throw new BadRequestException('Data stream is not active');
    }

    // Validate timestamp
    if (!point.timestamp || isNaN(point.timestamp.getTime())) {
      throw new BadRequestException('Invalid timestamp');
    }

    // Validate encoding
    if (!Object.values(DataStreamEncoding).includes(point.encoding)) {
      throw new BadRequestException('Invalid encoding');
    }
  }

  private async routeToDestinations(dataPoints: IngestedDataPoint[]): Promise<void> {
    // Group by stream for routing
    const byStream = new Map<string, IngestedDataPoint[]>();

    for (const point of dataPoints) {
      const key = `${point.deviceId}:${point.streamName}`;
      if (!byStream.has(key)) byStream.set(key, []);
      byStream.get(key)!.push(point);
    }

    for (const [streamKey, points] of byStream) {
      const [deviceId, streamName] = streamKey.split(':');
      const stream = await this.streamRepo.findOne({
        where: { deviceId, name: streamName }
      });

      if (!stream?.routing?.destinations) continue;

      for (const destination of stream.routing.destinations) {
        try {
          await this.sendToDestination(destination, points, stream);
        } catch (error) {
          this.logger.error(`Failed to send to destination ${destination.type}:`, error);
        }
      }
    }
  }

  private async sendToDestination(
    destination: any,
    dataPoints: IngestedDataPoint[],
    stream: DataStreamEntity,
  ): Promise<void> {
    switch (destination.type) {
      case 'kafka':
        await this.sendToKafka(destination.config, dataPoints);
        break;
      case 'mqtt':
        await this.sendToMQTT(destination.config, dataPoints);
        break;
      case 'http':
        await this.sendToHTTP(destination.config, dataPoints);
        break;
      case 'websocket':
        await this.sendToWebSocket(destination.config, dataPoints);
        break;
      case 'timeseries_db':
        await this.sendToTimeseriesDB(destination.config, dataPoints);
        break;
      case 'cold_storage':
        await this.sendToColdStorage(destination.config, dataPoints);
        break;
      case 'stream_processor':
        await this.sendToStreamProcessor(destination.config, dataPoints);
        break;
      case 'alerting':
        await this.sendToAlerting(destination.config, dataPoints);
        break;
      case 'ml_pipeline':
        await this.sendToMLPipeline(destination.config, dataPoints);
        break;
      default:
        this.logger.warn(`Unknown destination type: ${destination.type}`);
    }
  }

  private async sendToKafka(config: any, dataPoints: IngestedDataPoint[]): Promise<void> {
    // Implementation would use KafkaJS or similar
    this.logger.debug(`Sending ${dataPoints.length} points to Kafka: ${config.topic}`);
  }

  private async sendToMQTT(config: any, dataPoints: IngestedDataPoint[]): Promise<void> {
    // Implementation would use MQTT.js
    this.logger.debug(`Sending ${dataPoints.length} points to MQTT: ${config.topic}`);
  }

  private async sendToHTTP(config: any, dataPoints: IngestedDataPoint[]): Promise<void> {
    // Implementation would use fetch/axios
    this.logger.debug(`Sending ${dataPoints.length} points to HTTP: ${config.url}`);
  }

  private async sendToWebSocket(config: any, dataPoints: IngestedDataPoint[]): Promise<void> {
    // Implementation would use WebSocket server
    this.logger.debug(`Sending ${dataPoints.length} points to WebSocket`);
  }

  private async sendToTimeseriesDB(config: any, dataPoints: IngestedDataPoint[]): Promise<void> {
    // Implementation would write to InfluxDB, TimescaleDB, etc.
    this.logger.debug(`Writing ${dataPoints.length} points to Timeseries DB`);
  }

  private async sendToColdStorage(config: any, dataPoints: IngestedDataPoint[]): Promise<void> {
    // Implementation would write to S3, Azure Blob, GCS
    this.logger.debug(`Archiving ${dataPoints.length} points to Cold Storage`);
  }

  private async sendToStreamProcessor(config: any, dataPoints: IngestedDataPoint[]): Promise<void> {
    // Implementation would send to Flink, Kafka Streams, etc.
    this.logger.debug(`Sending ${dataPoints.length} points to Stream Processor`);
  }

  private async sendToAlerting(config: any, dataPoints: IngestedDataPoint[]): Promise<void> {
    // Implementation would check thresholds and trigger alerts
    this.logger.debug(`Checking ${dataPoints.length} points for Alerts`);
  }

  private async sendToMLPipeline(config: any, dataPoints: IngestedDataPoint[]): Promise<void> {
    // Implementation would send to ML inference pipeline
    this.logger.debug(`Sending ${dataPoints.length} points to ML Pipeline`);
  }

  private startBufferFlusher(): void {
    setInterval(async () => {
      for (const key of this.ingestionBuffer.keys()) {
        if (this.ingestionBuffer.get(key)!.length > 0) {
          await this.flushBuffer(key);
        }
      }
    }, this.bufferFlushInterval);
  }

  private async flushBuffer(streamKey: string): Promise<void> {
    const buffer = this.ingestionBuffer.get(streamKey);
    if (!buffer || buffer.length === 0) return;

    const pointsToWrite = buffer.splice(0, buffer.length);

    try {
      // Write to timeseries database
      await this.writeToTimeseriesDB(pointsToWrite);

      // Update digital twin if linked
      for (const point of pointsToWrite) {
        const device = await this.deviceRepo.findOne({ where: { id: point.deviceId } });
        if (device?.digitalTwinId && device?.digitalTwinAssetId) {
          await this.digitalTwinService.ingestTelemetry({
            digitalTwinId: device.digitalTwinId,
            assetId: device.digitalTwinAssetId,
            metricName: point.streamName,
            metricValue: typeof point.payload === 'number' ? point.payload : undefined,
            metricValueText: typeof point.payload === 'string' ? point.payload : undefined,
            metricValueJson: typeof point.payload === 'object' && point.payload !== null
              ? Array.isArray(point.payload) ? { items: point.payload } : point.payload
              : undefined,
            dataType: this.inferDigitalTwinDataType(point.payload),
            unitOfMeasure: point.metadata?.unit,
            quality: point.quality === 'uncertain'
              ? TelemetryQuality.UNCERTAIN
              : point.quality === 'bad'
                ? TelemetryQuality.BAD
                : TelemetryQuality.GOOD,
            metadata: point.metadata,
            timestamp: point.timestamp,
          });
        }
      }
    } catch (error) {
      this.logger.error(`Failed to flush buffer for ${streamKey}:`, error);
      // Put back in buffer for retry
      buffer.unshift(...pointsToWrite);
    }
  }

  private async writeToTimeseriesDB(dataPoints: IngestedDataPoint[]): Promise<void> {
    // Implementation would batch write to InfluxDB/TimescaleDB
    this.logger.debug(`Batch writing ${dataPoints.length} points to Timeseries DB`);
  }

  private inferDigitalTwinDataType(payload: unknown): TelemetryDataType {
    if (typeof payload === 'number') return TelemetryDataType.NUMERIC;
    if (typeof payload === 'boolean') return TelemetryDataType.BOOLEAN;
    if (typeof payload === 'string') return TelemetryDataType.STRING;
    if (Array.isArray(payload)) return TelemetryDataType.ARRAY;
    return payload === null || payload === undefined
      ? TelemetryDataType.STRING
      : TelemetryDataType.JSON;
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async flushAllBuffers(): Promise<void> {
    for (const key of this.ingestionBuffer.keys()) {
      await this.flushBuffer(key);
    }
  }

  // Query API
  async queryData(
    deviceId: string,
    streamName: string,
    from: Date,
    to: Date,
    options?: {
      aggregation?: 'raw' | 'mean' | 'sum' | 'min' | 'max' | 'count' | 'first' | 'last';
      interval?: string;
      limit?: number;
      offset?: number;
    },
  ): Promise<any[]> {
    // Implementation would query timeseries database
    this.logger.debug(`Querying data for ${deviceId}:${streamName} from ${from} to ${to}`);
    return [];
  }

  async getLatestValue(deviceId: string, streamName: string): Promise<any> {
    // Implementation would get latest value from timeseries DB
    return null;
  }

  async getStatistics(
    deviceId: string,
    streamName: string,
    from: Date,
    to: Date,
  ): Promise<{
    count: number;
    min: number;
    max: number;
    mean: number;
    sum: number;
    stddev: number;
  }> {
    // Implementation would query timeseries DB for statistics
    return { count: 0, min: 0, max: 0, mean: 0, sum: 0, stddev: 0 };
  }
}

// Built-in Stream Processors

class ValidationProcessor implements StreamProcessor {
  name = 'validation';

  async process(dataPoints: IngestedDataPoint[]): Promise<IngestedDataPoint[]> {
    return dataPoints.filter(point => {
      // Basic validation
      if (point.payload === null || point.payload === undefined) return false;
      if (typeof point.payload === 'number' && !isFinite(point.payload)) return false;
      return true;
    });
  }
}

class TransformationProcessor implements StreamProcessor {
  name = 'transformation';

  async process(dataPoints: IngestedDataPoint[]): Promise<IngestedDataPoint[]> {
    return dataPoints.map(point => {
      // Apply stream-specific transformations
      // This would be configured per stream
      return point;
    });
  }
}

class EnrichmentProcessor implements StreamProcessor {
  name = 'enrichment';

  async process(dataPoints: IngestedDataPoint[]): Promise<IngestedDataPoint[]> {
    // Enrich with device metadata, location, etc.
    return dataPoints.map(point => ({
      ...point,
      metadata: {
        ...point.metadata,
        enriched: true,
        enrichedAt: new Date().toISOString(),
      },
    }));
  }
}

class AnomalyDetectionProcessor implements StreamProcessor {
  name = 'anomaly_detection';

  async process(dataPoints: IngestedDataPoint[]): Promise<IngestedDataPoint[]> {
    // Simple threshold-based anomaly detection
    // In production, use ML models
    return dataPoints.map(point => {
      if (typeof point.payload === 'number') {
        // Check against configured thresholds
        const thresholds = point.metadata?.thresholds;
        if (thresholds) {
          let isAnomaly = false;
          if (thresholds.max !== undefined && point.payload > thresholds.max) isAnomaly = true;
          if (thresholds.min !== undefined && point.payload < thresholds.min) isAnomaly = true;

          if (isAnomaly) {
            point.metadata = {
              ...point.metadata,
              anomaly: true,
              anomalyDetectedAt: new Date().toISOString(),
              anomalyValue: point.payload,
            };
          }
        }
      }
      return point;
    });
  }
}

class AggregationProcessor implements StreamProcessor {
  name = 'aggregation';

  async process(dataPoints: IngestedDataPoint[]): Promise<IngestedDataPoint[]> {
    // Pre-aggregate data for common intervals
    // This would create aggregated data points
    return dataPoints;
  }
}
