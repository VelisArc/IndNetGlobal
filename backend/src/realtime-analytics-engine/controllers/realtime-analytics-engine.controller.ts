import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  UseGuards,
  Request,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { RealtimeAnalyticsEngineService } from '../services/realtime-analytics-engine.service';
import {
  StreamEntity,
  StreamStatus,
  StreamType,
  ProcessingMode,
  WindowType,
  WindowStatus,
  AggregationType,
  AggregationStatus,
  AlertSeverity,
  AlertStatus,
  PatternType,
  PatternStatus,
  ProjectionStatus,
  CheckpointStatus,
} from '../entities';

@ApiTags('Real-time Analytics Engine')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('realtime-analytics')
export class RealtimeAnalyticsEngineController {
  constructor(private readonly analyticsService: RealtimeAnalyticsEngineService) {}

  // ==================== STREAM MANAGEMENT ====================

  @Post('streams')
  @Roles('admin', 'operator', 'developer')
  @ApiOperation({ summary: 'Create a new real-time stream' })
  @ApiResponse({ status: 201, description: 'Stream created successfully' })
  async createStream(
    @CurrentUser('organizationId') organizationId: string,
    @CurrentUser('sub') userId: string,
    @Body() body: {
      name: string;
      description?: string;
      streamType: StreamType;
      processingMode?: ProcessingMode;
      source: {
        type: 'kafka' | 'pulsar' | 'redis' | 'rabbitmq' | 'http' | 'websocket' | 'database' | 'custom';
        connectionString: string;
        topic?: string;
        partition?: number;
        consumerGroup?: string;
        offsetStrategy: 'earliest' | 'latest' | 'timestamp';
        timestamp?: Date;
        authentication: {
          type: 'none' | 'sasl' | 'oauth' | 'certificate' | 'api_key';
          credentials: Record<string, string>;
        };
        schemaRegistry?: { url: string; subject: string; version: 'latest' | number };
      };
      schema?: {
        format: 'avro' | 'protobuf' | 'json' | 'csv' | 'parquet' | 'custom';
        schemaDefinition: Record<string, any>;
        validation: 'strict' | 'lenient' | 'none';
        evolution: 'backward' | 'forward' | 'full' | 'none';
      };
      processing?: {
        parallelism?: number;
        bufferSize?: number;
        flushIntervalMs?: number;
        maxBatchSize?: number;
        watermarkStrategy?: 'periodic' | 'punctuated' | 'none';
        watermarkIntervalMs?: number;
        allowedLatenessMs?: number;
        lateDataOutputTag?: string;
        sideOutputs?: string[];
        stateBackend?: 'memory' | 'rocksdb' | 'custom';
        checkpointing?: {
          enabled: boolean;
          intervalMs: number;
          mode: 'exactly_once' | 'at_least_once';
          timeoutMs: number;
          minPauseMs: number;
          maxConcurrentCheckpoints: number;
          externalizedCheckpointCleanup: 'retain' | 'delete_on_cancellation';
        };
      };
      sinks?: Array<{
        id: string;
        name: string;
        type: 'kafka' | 'pulsar' | 'redis' | 'rabbitmq' | 'http' | 'websocket' | 'database' | 'file' | 'custom';
        connectionString: string;
        topic?: string;
        format: 'json' | 'avro' | 'protobuf' | 'csv' | 'parquet';
        partitioning: 'key' | 'round_robin' | 'custom';
        partitionKey?: string;
        authentication: Record<string, string>;
        enabled: boolean;
        filter?: string;
        transform?: string;
      }>;
      transformations?: Array<{
        id: string;
        name: string;
        type: 'map' | 'filter' | 'flatmap' | 'aggregate' | 'join' | 'window' | 'enrich' | 'deduplicate' | 'custom';
        code?: string;
        config?: Record<string, any>;
        inputStreams: string[];
        outputStream: string;
        enabled: boolean;
        order: number;
      }>;
      enrichments?: Array<{
        id: string;
        name: string;
        source: 'database' | 'api' | 'cache' | 'file' | 'custom';
        connectionString: string;
        lookupKey: string;
        joinType: 'left' | 'inner' | 'right' | 'full';
        cacheConfig: {
          enabled: boolean;
          ttlMs: number;
          maxSize: number;
          refreshIntervalMs: number;
        };
        fields: string[];
        fallbackValue: Record<string, any>;
        enabled?: boolean;
      }>;
      scaling?: {
        enabled: boolean;
        minParallelism: number;
        maxParallelism: number;
        scaleUpThreshold: number;
        scaleDownThreshold: number;
        scaleUpCooldownMs: number;
        scaleDownCooldownMs: number;
        metrics: string[];
      };
      isTemplate?: boolean;
      tags?: string[];
    },
  ): Promise<StreamEntity> {
    return this.analyticsService.createStream(organizationId, userId, body);
  }

  @Get('streams')
  @Roles('admin', 'operator', 'developer', 'viewer')
  @ApiOperation({ summary: 'List all streams' })
  @ApiResponse({ status: 200, description: 'List of streams' })
  async listStreams(
    @CurrentUser('organizationId') organizationId: string,
    @Query('status') status?: StreamStatus,
    @Query('streamType') streamType?: StreamType,
    @Query('isTemplate') isTemplate?: boolean,
    @Query('tags') tags?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ): Promise<{ data: StreamEntity[]; total: number; page: number; limit: number }> {
    return this.analyticsService.listStreams(organizationId, {
      status,
      streamType,
      isTemplate,
      tags: tags?.split(',') || [],
      page,
      limit,
    });
  }

  @Get('streams/:streamId')
  @Roles('admin', 'operator', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get stream by ID' })
  @ApiResponse({ status: 200, description: 'Stream details' })
  async getStream(
    @CurrentUser('organizationId') organizationId: string,
    @Param('streamId') streamId: string,
  ): Promise<StreamEntity> {
    return this.analyticsService.getStream(organizationId, streamId);
  }

  @Put('streams/:streamId')
  @Roles('admin', 'operator', 'developer')
  @ApiOperation({ summary: 'Update stream' })
  @ApiResponse({ status: 200, description: 'Stream updated successfully' })
  async updateStream(
    @CurrentUser('organizationId') organizationId: string,
    @CurrentUser('sub') userId: string,
    @Param('streamId') streamId: string,
    @Body() body: Partial<StreamEntity>,
  ): Promise<StreamEntity> {
    return this.analyticsService.updateStream(organizationId, streamId, userId, body);
  }

  @Delete('streams/:streamId')
  @Roles('admin', 'operator')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete stream' })
  @ApiResponse({ status: 204, description: 'Stream deleted successfully' })
  async deleteStream(
    @CurrentUser('organizationId') organizationId: string,
    @CurrentUser('sub') userId: string,
    @Param('streamId') streamId: string,
  ): Promise<void> {
    return this.analyticsService.deleteStream(organizationId, streamId, userId);
  }

  // ==================== STREAM CONTROL ====================

  @Post('streams/:streamId/start')
  @Roles('admin', 'operator', 'developer')
  @ApiOperation({ summary: 'Start a stream' })
  @ApiResponse({ status: 200, description: 'Stream started' })
  async startStream(
    @CurrentUser('organizationId') organizationId: string,
    @CurrentUser('sub') userId: string,
    @Param('streamId') streamId: string,
  ): Promise<StreamEntity> {
    return this.analyticsService.startStream(organizationId, streamId, userId);
  }

  @Post('streams/:streamId/stop')
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Stop a stream' })
  @ApiResponse({ status: 200, description: 'Stream stopped' })
  async stopStream(
    @CurrentUser('organizationId') organizationId: string,
    @CurrentUser('sub') userId: string,
    @Param('streamId') streamId: string,
    @Body() body: { graceful?: boolean },
  ): Promise<StreamEntity> {
    return this.analyticsService.stopStream(organizationId, streamId, userId, body.graceful ?? true);
  }

  @Post('streams/:streamId/pause')
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Pause a stream' })
  @ApiResponse({ status: 200, description: 'Stream paused' })
  async pauseStream(
    @CurrentUser('organizationId') organizationId: string,
    @Param('streamId') streamId: string,
  ): Promise<StreamEntity> {
    return this.analyticsService.pauseStream(organizationId, streamId);
  }

  @Post('streams/:streamId/resume')
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Resume a stream' })
  @ApiResponse({ status: 200, description: 'Stream resumed' })
  async resumeStream(
    @CurrentUser('organizationId') organizationId: string,
    @Param('streamId') streamId: string,
  ): Promise<StreamEntity> {
    return this.analyticsService.resumeStream(organizationId, streamId);
  }

  // ==================== EVENT INGESTION ====================

  @Post('streams/:streamId/events')
  @Roles('admin', 'operator', 'developer', 'system')
  @ApiOperation({ summary: 'Ingest an event into a stream' })
  @ApiResponse({ status: 201, description: 'Event ingested' })
  async ingestEvent(
    @CurrentUser('organizationId') organizationId: string,
    @Param('streamId') streamId: string,
    @Body() body: {
      key?: Record<string, any>;
      value: Record<string, any>;
      headers?: Record<string, string>;
      eventTime?: Date;
      partition?: number;
      offset?: string;
      timestamp?: string;
    },
  ) {
    return this.analyticsService.ingestEvent(organizationId, streamId, body);
  }

  @Post('streams/:streamId/events/batch')
  @Roles('admin', 'operator', 'developer', 'system')
  @ApiOperation({ summary: 'Ingest multiple events into a stream' })
  @ApiResponse({ status: 201, description: 'Events ingested' })
  async ingestEventsBatch(
    @CurrentUser('organizationId') organizationId: string,
    @Param('streamId') streamId: string,
    @Body() body: { events: Array<{
      key?: Record<string, any>;
      value: Record<string, any>;
      headers?: Record<string, string>;
      eventTime?: Date;
      partition?: number;
      offset?: string;
      timestamp?: string;
    }> },
  ) {
    const results = [];
    for (const event of body.events) {
      try {
        const result = await this.analyticsService.ingestEvent(organizationId, streamId, event);
        results.push({ success: true, eventId: result.id });
      } catch (error) {
        results.push({ success: false, error: error.message });
      }
    }
    return { results, total: body.events.length, successful: results.filter(r => r.success).length };
  }

  // ==================== CHECKPOINTING ====================

  @Post('streams/:streamId/checkpoints')
  @Roles('admin', 'operator', 'developer')
  @ApiOperation({ summary: 'Create a checkpoint' })
  @ApiResponse({ status: 201, description: 'Checkpoint created' })
  async createCheckpoint(
    @CurrentUser('organizationId') organizationId: string,
    @Param('streamId') streamId: string,
    @Body() body: { trigger?: 'periodic' | 'manual' | 'savepoint' | 'recovery' | 'shutdown' },
  ) {
    return this.analyticsService.createCheckpoint(organizationId, streamId, body.trigger || 'manual');
  }

  // ==================== METRICS & MONITORING ====================

  @Get('streams/:streamId/metrics')
  @Roles('admin', 'operator', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get stream metrics' })
  @ApiResponse({ status: 200, description: 'Stream metrics' })
  async getStreamMetrics(
    @CurrentUser('organizationId') organizationId: string,
    @Param('streamId') streamId: string,
  ) {
    return this.analyticsService.getStreamMetrics(organizationId, streamId);
  }

  @Get('streams/:streamId/windows')
  @Roles('admin', 'operator', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get window metrics' })
  @ApiResponse({ status: 200, description: 'Window metrics' })
  async getWindowMetrics(
    @CurrentUser('organizationId') organizationId: string,
    @Param('streamId') streamId: string,
  ) {
    return this.analyticsService.getWindowMetrics(organizationId, streamId);
  }

  @Get('streams/:streamId/aggregations')
  @Roles('admin', 'operator', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get aggregation metrics' })
  @ApiResponse({ status: 200, description: 'Aggregation metrics' })
  async getAggregationMetrics(
    @CurrentUser('organizationId') organizationId: string,
    @Param('streamId') streamId: string,
  ) {
    return this.analyticsService.getAggregationMetrics(organizationId, streamId);
  }

  @Get('streams/:streamId/alerts')
  @Roles('admin', 'operator', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get alert metrics' })
  @ApiResponse({ status: 200, description: 'Alert metrics' })
  async getAlertMetrics(
    @CurrentUser('organizationId') organizationId: string,
    @Param('streamId') streamId: string,
  ) {
    return this.analyticsService.getAlertMetrics(organizationId, streamId);
  }

  @Get('streams/:streamId/patterns')
  @Roles('admin', 'operator', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get pattern metrics' })
  @ApiResponse({ status: 200, description: 'Pattern metrics' })
  async getPatternMetrics(
    @CurrentUser('organizationId') organizationId: string,
    @Param('streamId') streamId: string,
  ) {
    return this.analyticsService.getPatternMetrics(organizationId, streamId);
  }

  // ==================== ALERT MANAGEMENT ====================

  @Post('alerts/:alertId/acknowledge')
  @Roles('admin', 'operator', 'developer')
  @ApiOperation({ summary: 'Acknowledge an alert' })
  @ApiResponse({ status: 200, description: 'Alert acknowledged' })
  async acknowledgeAlert(
    @CurrentUser('organizationId') organizationId: string,
    @CurrentUser('sub') userId: string,
    @Param('alertId') alertId: string,
  ) {
    return this.analyticsService.acknowledgeAlert(organizationId, alertId, userId);
  }

  @Post('alerts/:alertId/resolve')
  @Roles('admin', 'operator', 'developer')
  @ApiOperation({ summary: 'Resolve an alert' })
  @ApiResponse({ status: 200, description: 'Alert resolved' })
  async resolveAlert(
    @CurrentUser('organizationId') organizationId: string,
    @CurrentUser('sub') userId: string,
    @Param('alertId') alertId: string,
    @Body() body: { notes?: string },
  ) {
    return this.analyticsService.resolveAlert(organizationId, alertId, userId, body.notes);
  }

  // ==================== PROJECTIONS ====================

  @Post('projections')
  @Roles('admin', 'operator', 'developer')
  @ApiOperation({ summary: 'Create a projection' })
  @ApiResponse({ status: 201, description: 'Projection created' })
  async createProjection(
    @CurrentUser('organizationId') organizationId: string,
    @CurrentUser('sub') userId: string,
    @Body() body: {
      streamId: string;
      name: string;
      description?: string;
      definition: {
        type: 'materialized_view' | 'aggregated_table' | 'lookup_table' | 'index' | 'custom';
        query: string;
        language: 'sql' | 'flink_sql' | 'ksql' | 'custom';
        partitionBy: string[];
        orderBy: Array<{ field: string; direction: 'asc' | 'desc' }>;
        ttl?: string;
        refreshIntervalMs: number;
        incrementalUpdate: boolean;
      };
      schema: {
        fields: Array<{ name: string; type: string; nullable: boolean; primaryKey: boolean }>;
        indexes: Array<{ name: string; fields: string[]; unique: boolean }>;
      };
      storage: {
        type: 'postgresql' | 'clickhouse' | 'druid' | 'pinot' | 'redis' | 'cassandra' | 'custom';
        connectionString: string;
        tableName: string;
        partitionConfig?: Record<string, any>;
        compression?: string;
      };
    },
  ) {
    return this.analyticsService.createProjection(organizationId, userId, body);
  }

  @Post('projections/:projectionId/refresh')
  @Roles('admin', 'operator', 'developer')
  @ApiOperation({ summary: 'Refresh a projection' })
  @ApiResponse({ status: 200, description: 'Projection refresh started' })
  async refreshProjection(
    @CurrentUser('organizationId') organizationId: string,
    @Param('projectionId') projectionId: string,
  ) {
    return this.analyticsService.refreshProjection(organizationId, projectionId);
  }

  // ==================== PATTERN TRAINING ====================

  @Post('patterns/:patternId/train')
  @Roles('admin', 'operator', 'developer')
  @ApiOperation({ summary: 'Train a pattern model' })
  @ApiResponse({ status: 200, description: 'Pattern training started' })
  async trainPattern(
    @CurrentUser('organizationId') organizationId: string,
    @CurrentUser('sub') userId: string,
    @Param('patternId') patternId: string,
  ) {
    return this.analyticsService.trainPattern(organizationId, patternId, userId);
  }
}