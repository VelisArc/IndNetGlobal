import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Param,
  Query,
  Body,
  HttpCode,
  HttpStatus,
  ParseUUIDPipe,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiQuery, ApiParam, ApiBearerAuth } from '@nestjs/swagger';
import { EventStreamingService, StreamFilters, SubscriptionFilters, SchemaFilters, LogFilters } from '../services/event-streaming.service';
import * as __decoratedTypes0 from '../services/event-streaming.service';
import { EventProducerService, ProduceOptions } from '../services/event-producer.service';
import * as __decoratedTypes2 from '../services/event-producer.service';
import { EventConsumerService, ConsumerConfig } from '../services/event-consumer.service';
import { EventSchemaRegistryService, SchemaRegistrationRequest, SchemaValidationResult, SchemaCompatibilityResult, SchemaEvolutionPlan } from '../services/event-schema-registry.service';
import * as __decoratedTypes1 from '../services/event-schema-registry.service';
import { EventReplayService, ReplayConfig, ReplayJob, ReplayFilters, ReplayJobStatus } from '../services/event-replay.service';
import * as __decoratedTypes3 from '../services/event-replay.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import type { JwtUser } from '../../auth/types/auth.types';
import { UserRole } from '../../types';
import { EventStream, EventStreamStatus, EventStreamType, EventDeliveryGuarantee } from '../entities/event-stream.entity';
import { EventSubscription, EventSubscriptionStatus, EventSubscriptionType, EventProcessingMode } from '../entities/event-subscription.entity';
import { EventSchema, EventSchemaType, EventSchemaStatus, SchemaCompatibility } from '../entities/event-schema.entity';
import { EventProcessingLog, EventProcessingStatus, EventProcessingStage } from '../entities/event-processing-log.entity';

const EVENT_STREAMING_ROLES = [
  UserRole.OWNER,
  UserRole.SUPER_ADMIN,
  UserRole.WORKSPACE_OWNER,
  UserRole.ORG_ADMIN,
  UserRole.PROCUREMENT_MANAGER,
] as const;
const EVENT_STREAMING_READ_ROLES = [...EVENT_STREAMING_ROLES, UserRole.VIEWER, UserRole.FINANCE_VIEWER] as const;

@ApiTags('event-streaming')
@ApiBearerAuth()
@Controller('api/v1/private/event-streaming')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class EventStreamingController {
  constructor(
    private readonly eventStreamingService: EventStreamingService,
    private readonly eventProducerService: EventProducerService,
    private readonly eventConsumerService: EventConsumerService,
    private readonly eventSchemaRegistryService: EventSchemaRegistryService,
    private readonly eventReplayService: EventReplayService,
  ) {}

  // ==================== Dashboard ====================

  @Get('dashboard')
  @Roles(...EVENT_STREAMING_READ_ROLES)
  @ApiOperation({ summary: 'Get event streaming dashboard' })
  async getDashboard(@CurrentUser() user: JwtUser) {
    return this.eventStreamingService.getStreamingDashboard(user.organization_id);
  }

  // ==================== Event Stream Endpoints ====================

  @Post('streams')
  @Roles(...EVENT_STREAMING_ROLES)
  @ApiOperation({ summary: 'Create a new event stream' })
  @ApiResponse({ status: 201, description: 'Event stream created', type: EventStream })
  async createEventStream(
    @CurrentUser() user: JwtUser,
    @Body() body: {
      key: string;
      name: string;
      description?: string;
      type: EventStreamType;
      connection_config: EventStream['connection_config'];
      delivery_guarantee?: EventDeliveryGuarantee;
      partitions?: number;
      replication_factor?: number;
      retention_config?: EventStream['retention_config'];
      producer_config?: EventStream['producer_config'];
      consumer_config?: EventStream['consumer_config'];
      schema_config?: EventStream['schema_config'];
      monitoring_config?: EventStream['monitoring_config'];
      dead_letter_config?: EventStream['dead_letter_config'];
      transformation_config?: EventStream['transformation_config'];
      access_control?: EventStream['access_control'];
      tags?: Record<string, string>;
      metadata?: Record<string, any>;
    },
  ): Promise<EventStream> {
    return this.eventStreamingService.createEventStream(user.organization_id, body);
  }

  @Get('streams')
  @Roles(...EVENT_STREAMING_READ_ROLES)
  @ApiOperation({ summary: 'List event streams' })
  @ApiQuery({ name: 'status', required: false, isArray: true, enum: EventStreamStatus })
  @ApiQuery({ name: 'type', required: false, isArray: true, enum: EventStreamType })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listEventStreams(
    @CurrentUser() user: JwtUser,
    @Query() query: __decoratedTypes0.StreamFilters,
  ): Promise<{ items: EventStream[]; total: number }> {
    return this.eventStreamingService.getEventStreams(user.organization_id, query);
  }

  @Get('streams/:id')
  @Roles(...EVENT_STREAMING_READ_ROLES)
  @ApiOperation({ summary: 'Get event stream by ID' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async getEventStream(
    @CurrentUser() user: JwtUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<EventStream | null> {
    return this.eventStreamingService.getEventStreamById(user.organization_id, id);
  }

  @Put('streams/:id')
  @Roles(...EVENT_STREAMING_ROLES)
  @ApiOperation({ summary: 'Update event stream' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async updateEventStream(
    @CurrentUser() user: JwtUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Partial<Pick<EventStream,
      'name' | 'description' | 'connection_config' | 'delivery_guarantee' | 'partitions' |
      'replication_factor' | 'retention_config' | 'producer_config' | 'consumer_config' |
      'schema_config' | 'monitoring_config' | 'dead_letter_config' | 'transformation_config' |
      'access_control' | 'tags' | 'metadata' | 'status'
    >>,
  ): Promise<EventStream> {
    return this.eventStreamingService.updateEventStream(user.organization_id, id, body);
  }

  @Delete('streams/:id')
  @Roles(...EVENT_STREAMING_ROLES)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete event stream' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async deleteEventStream(
    @CurrentUser() user: JwtUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.eventStreamingService.deleteEventStream(user.organization_id, id);
  }

  @Get('streams/:id/stats')
  @Roles(...EVENT_STREAMING_READ_ROLES)
  @ApiOperation({ summary: 'Get event stream processing statistics' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiQuery({ name: 'timeWindowHours', required: false, type: Number })
  async getStreamStats(
    @CurrentUser() user: JwtUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('timeWindowHours') timeWindowHours?: number,
  ) {
    return this.eventStreamingService.getProcessingStats(user.organization_id, id, timeWindowHours || 24);
  }

  // ==================== Subscription Endpoints ====================

  @Post('subscriptions')
  @Roles(...EVENT_STREAMING_ROLES)
  @ApiOperation({ summary: 'Create a new event subscription' })
  @ApiResponse({ status: 201, description: 'Subscription created', type: EventSubscription })
  async createSubscription(
    @CurrentUser() user: JwtUser,
    @Body() body: {
      event_stream_id: string;
      name: string;
      description?: string;
      subscription_type?: EventSubscriptionType;
      consumer_group?: string;
      client_id?: string;
      processing_mode?: EventProcessingMode;
      filter_config?: EventSubscription['filter_config'];
      processing_config?: EventSubscription['processing_config'];
      handler_config?: EventSubscription['handler_config'];
      output_config?: EventSubscription['output_config'];
      scaling_config?: EventSubscription['scaling_config'];
      monitoring_config?: EventSubscription['monitoring_config'];
      metadata?: Record<string, any>;
    },
  ): Promise<EventSubscription> {
    return this.eventStreamingService.createSubscription(user.organization_id, body);
  }

  @Get('subscriptions')
  @Roles(...EVENT_STREAMING_READ_ROLES)
  @ApiOperation({ summary: 'List event subscriptions' })
  @ApiQuery({ name: 'event_stream_id', required: false })
  @ApiQuery({ name: 'status', required: false, isArray: true, enum: EventSubscriptionStatus })
  @ApiQuery({ name: 'subscription_type', required: false, isArray: true, enum: EventSubscriptionType })
  @ApiQuery({ name: 'consumer_group', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listSubscriptions(
    @CurrentUser() user: JwtUser,
    @Query() query: __decoratedTypes0.SubscriptionFilters,
  ): Promise<{ items: EventSubscription[]; total: number }> {
    return this.eventStreamingService.getSubscriptions(user.organization_id, query);
  }

  @Get('subscriptions/:id')
  @Roles(...EVENT_STREAMING_READ_ROLES)
  @ApiOperation({ summary: 'Get subscription by ID' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async getSubscription(
    @CurrentUser() user: JwtUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<EventSubscription | null> {
    return this.eventStreamingService.getSubscriptionById(user.organization_id, id);
  }

  @Put('subscriptions/:id')
  @Roles(...EVENT_STREAMING_ROLES)
  @ApiOperation({ summary: 'Update subscription' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async updateSubscription(
    @CurrentUser() user: JwtUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Partial<Pick<EventSubscription,
      'name' | 'description' | 'filter_config' | 'processing_config' | 'handler_config' |
      'output_config' | 'scaling_config' | 'monitoring_config' | 'metadata' | 'status'
    >>,
  ): Promise<EventSubscription> {
    return this.eventStreamingService.updateSubscription(user.organization_id, id, body);
  }

  @Delete('subscriptions/:id')
  @Roles(...EVENT_STREAMING_ROLES)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete subscription' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async deleteSubscription(
    @CurrentUser() user: JwtUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.eventStreamingService.deleteSubscription(user.organization_id, id);
  }

  @Post('subscriptions/:id/pause')
  @Roles(...EVENT_STREAMING_ROLES)
  @ApiOperation({ summary: 'Pause subscription' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async pauseSubscription(
    @CurrentUser() user: JwtUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<EventSubscription> {
    return this.eventStreamingService.pauseSubscription(user.organization_id, id);
  }

  @Post('subscriptions/:id/resume')
  @Roles(...EVENT_STREAMING_ROLES)
  @ApiOperation({ summary: 'Resume subscription' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async resumeSubscription(
    @CurrentUser() user: JwtUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<EventSubscription> {
    return this.eventStreamingService.resumeSubscription(user.organization_id, id);
  }

  // ==================== Schema Registry Endpoints ====================

  @Post('schemas')
  @Roles(...EVENT_STREAMING_ROLES)
  @ApiOperation({ summary: 'Register a new event schema' })
  @ApiResponse({ status: 201, description: 'Schema registered', type: EventSchema })
  async registerSchema(
    @CurrentUser() user: JwtUser,
    @Body() body: __decoratedTypes1.SchemaRegistrationRequest,
  ): Promise<EventSchema> {
    return this.eventSchemaRegistryService.registerSchema(user.organization_id, body);
  }

  @Get('schemas')
  @Roles(...EVENT_STREAMING_READ_ROLES)
  @ApiOperation({ summary: 'List event schemas' })
  @ApiQuery({ name: 'event_stream_id', required: false })
  @ApiQuery({ name: 'eventStreamId', required: false, deprecated: true })
  @ApiQuery({ name: 'subject', required: false })
  async listSchemas(
    @CurrentUser() user: JwtUser,
    @Query('event_stream_id') eventStreamId?: string,
    @Query('eventStreamId') legacyEventStreamId?: string,
    @Query('subject') subject?: string,
  ): Promise<{ items: EventSchema[]; total: number }> {
    const items = await this.eventSchemaRegistryService.listSchemas(
      user.organization_id,
      eventStreamId || legacyEventStreamId,
      subject,
    );
    return { items, total: items.length };
  }

  @Get('schemas/:id')
  @Roles(...EVENT_STREAMING_READ_ROLES)
  @ApiOperation({ summary: 'Get schema by ID' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async getSchema(
    @CurrentUser() user: JwtUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<EventSchema | null> {
    return this.eventSchemaRegistryService.getSchema(user.organization_id, id);
  }

  @Get('streams/:streamId/schemas/:subject')
  @Roles(...EVENT_STREAMING_READ_ROLES)
  @ApiOperation({ summary: 'Get schema by subject (latest or specific version)' })
  @ApiParam({ name: 'streamId', format: 'uuid' })
  @ApiParam({ name: 'subject' })
  @ApiQuery({ name: 'version', required: false, type: Number })
  async getSchemaBySubject(
    @CurrentUser() user: JwtUser,
    @Param('streamId', ParseUUIDPipe) streamId: string,
    @Param('subject') subject: string,
    @Query('version') version?: number,
  ): Promise<EventSchema | null> {
    return this.eventSchemaRegistryService.getSchemaBySubject(user.organization_id, streamId, subject, version);
  }

  @Get('streams/:streamId/schemas/:subject/versions')
  @Roles(...EVENT_STREAMING_READ_ROLES)
  @ApiOperation({ summary: 'Get all versions of a schema subject' })
  @ApiParam({ name: 'streamId', format: 'uuid' })
  @ApiParam({ name: 'subject' })
  async getSchemaVersions(
    @CurrentUser() user: JwtUser,
    @Param('streamId', ParseUUIDPipe) streamId: string,
    @Param('subject') subject: string,
  ): Promise<EventSchema[]> {
    return this.eventSchemaRegistryService.getSchemaVersions(user.organization_id, streamId, subject);
  }

  @Post('schemas/validate')
  @Roles(...EVENT_STREAMING_ROLES)
  @ApiOperation({ summary: 'Validate an event against a schema' })
  async validateEvent(
    @CurrentUser() user: JwtUser,
    @Body() body: {
      eventStreamId: string;
      subject: string;
      event: any;
    },
  ): Promise<SchemaValidationResult> {
    return this.eventSchemaRegistryService.validateEvent(user.organization_id, body.eventStreamId, body.subject, body.event);
  }

  @Post('schemas/compatibility')
  @Roles(...EVENT_STREAMING_ROLES)
  @ApiOperation({ summary: 'Check schema compatibility' })
  async checkCompatibility(
    @CurrentUser() user: JwtUser,
    @Body() body: {
      eventStreamId: string;
      subject: string;
      newSchemaDefinition: string;
      newSchemaType: EventSchemaType;
      compatibility?: SchemaCompatibility;
    },
  ): Promise<SchemaCompatibilityResult> {
    const currentSchema = await this.eventSchemaRegistryService.getSchemaBySubject(
      user.organization_id,
      body.eventStreamId,
      body.subject,
    );
    if (!currentSchema) {
      throw new Error('Current schema not found');
    }

    return this.eventSchemaRegistryService.checkCompatibility(
      currentSchema.schema_definition,
      body.newSchemaDefinition,
      body.newSchemaType,
      body.compatibility || currentSchema.compatibility,
    );
  }

  @Post('schemas/evolution-plan')
  @Roles(...EVENT_STREAMING_ROLES)
  @ApiOperation({ summary: 'Plan schema evolution' })
  async planEvolution(
    @CurrentUser() user: JwtUser,
    @Body() body: {
      eventStreamId: string;
      subject: string;
      targetSchemaDefinition: string;
      targetSchemaType: EventSchemaType;
    },
  ): Promise<SchemaEvolutionPlan> {
    return this.eventSchemaRegistryService.planSchemaEvolution(
      user.organization_id,
      body.eventStreamId,
      body.subject,
      body.targetSchemaDefinition,
      body.targetSchemaType,
    );
  }

  @Post('schemas/:id/deprecate')
  @Roles(...EVENT_STREAMING_ROLES)
  @ApiOperation({ summary: 'Deprecate a schema' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async deprecateSchema(
    @CurrentUser() user: JwtUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { reason: string },
  ): Promise<EventSchema> {
    return this.eventSchemaRegistryService.deprecateSchema(user.organization_id, id, body.reason);
  }

  @Get('streams/:streamId/schema-usage')
  @Roles(...EVENT_STREAMING_READ_ROLES)
  @ApiOperation({ summary: 'Get schema usage statistics' })
  @ApiParam({ name: 'streamId', format: 'uuid' })
  async getSchemaUsageStats(
    @CurrentUser() user: JwtUser,
    @Param('streamId', ParseUUIDPipe) streamId: string,
  ) {
    return this.eventSchemaRegistryService.getSchemaUsageStats(user.organization_id, streamId);
  }

  // ==================== Processing Logs ====================

  @Get('logs')
  @Roles(...EVENT_STREAMING_READ_ROLES)
  @ApiOperation({ summary: 'List event processing logs' })
  @ApiQuery({ name: 'event_stream_id', required: false })
  @ApiQuery({ name: 'subscription_id', required: false })
  @ApiQuery({ name: 'status', required: false, isArray: true, enum: EventProcessingStatus })
  @ApiQuery({ name: 'stage', required: false, isArray: true, enum: EventProcessingStage })
  @ApiQuery({ name: 'correlation_id', required: false })
  @ApiQuery({ name: 'event_id', required: false })
  @ApiQuery({ name: 'timestamp_after', required: false })
  @ApiQuery({ name: 'timestamp_before', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listProcessingLogs(
    @CurrentUser() user: JwtUser,
    @Query() query: __decoratedTypes0.LogFilters,
  ): Promise<{ items: EventProcessingLog[]; total: number }> {
    return this.eventStreamingService.getProcessingLogs(user.organization_id, query);
  }

  // ==================== Producer Endpoints ====================

  @Post('producers')
  @Roles(...EVENT_STREAMING_ROLES)
  @ApiOperation({ summary: 'Create a producer for an event stream' })
  async createProducer(
    @CurrentUser() user: JwtUser,
    @Body() body: {
      streamId: string;
      clientId?: string;
      acks?: 'all' | '1' | '0';
      retries?: number;
      batchSize?: number;
      lingerMs?: number;
      compressionType?: 'none' | 'gzip' | 'snappy' | 'lz4' | 'zstd';
      enableIdempotence?: boolean;
      transactionalId?: string;
    },
  ): Promise<{ producerId: string }> {
    const producerId = await this.eventProducerService.createProducer(user.organization_id, body);
    return { producerId };
  }

  @Post('producers/:producerId/produce')
  @Roles(...EVENT_STREAMING_ROLES)
  @ApiOperation({ summary: 'Produce an event' })
  @ApiParam({ name: 'producerId' })
  async produceEvent(
    @CurrentUser() user: JwtUser,
    @Param('producerId') producerId: string,
    @Body() body: __decoratedTypes2.ProduceOptions,
  ): Promise<{ topic: string; partition: number; offset: string; timestamp: Date }> {
    return this.eventProducerService.produce(producerId, body);
  }

  @Post('producers/:producerId/produce-batch')
  @Roles(...EVENT_STREAMING_ROLES)
  @ApiOperation({ summary: 'Produce a batch of events' })
  @ApiParam({ name: 'producerId' })
  async produceBatch(
    @CurrentUser() user: JwtUser,
    @Param('producerId') producerId: string,
    @Body() body: { records: ProduceOptions[] },
  ): Promise<Array<{ topic: string; partition: number; offset: string; timestamp: Date }>> {
    return this.eventProducerService.produceBatch(producerId, body.records);
  }

  @Post('producers/:producerId/transaction/begin')
  @Roles(...EVENT_STREAMING_ROLES)
  @ApiOperation({ summary: 'Begin a transaction' })
  @ApiParam({ name: 'producerId' })
  async beginTransaction(
    @CurrentUser() user: JwtUser,
    @Param('producerId') producerId: string,
  ): Promise<{ transactionId: string }> {
    const transactionId = await this.eventProducerService.beginTransaction(producerId);
    return { transactionId };
  }

  @Post('producers/:producerId/transaction/:transactionId/send')
  @Roles(...EVENT_STREAMING_ROLES)
  @ApiOperation({ summary: 'Send event in transaction' })
  @ApiParam({ name: 'producerId' })
  @ApiParam({ name: 'transactionId' })
  async sendInTransaction(
    @CurrentUser() user: JwtUser,
    @Param('producerId') producerId: string,
    @Param('transactionId') transactionId: string,
    @Body() body: __decoratedTypes2.ProduceOptions,
  ): Promise<void> {
    return this.eventProducerService.sendInTransaction(producerId, transactionId, body);
  }

  @Post('producers/:producerId/transaction/:transactionId/commit')
  @Roles(...EVENT_STREAMING_ROLES)
  @ApiOperation({ summary: 'Commit transaction' })
  @ApiParam({ name: 'producerId' })
  @ApiParam({ name: 'transactionId' })
  async commitTransaction(
    @CurrentUser() user: JwtUser,
    @Param('producerId') producerId: string,
    @Param('transactionId') transactionId: string,
  ): Promise<void> {
    return this.eventProducerService.commitTransaction(producerId, transactionId);
  }

  @Post('producers/:producerId/transaction/:transactionId/abort')
  @Roles(...EVENT_STREAMING_ROLES)
  @ApiOperation({ summary: 'Abort transaction' })
  @ApiParam({ name: 'producerId' })
  @ApiParam({ name: 'transactionId' })
  async abortTransaction(
    @CurrentUser() user: JwtUser,
    @Param('producerId') producerId: string,
    @Param('transactionId') transactionId: string,
  ): Promise<void> {
    return this.eventProducerService.abortTransaction(producerId, transactionId);
  }

  @Delete('producers/:producerId')
  @Roles(...EVENT_STREAMING_ROLES)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Close producer' })
  @ApiParam({ name: 'producerId' })
  async closeProducer(
    @CurrentUser() user: JwtUser,
    @Param('producerId') producerId: string,
  ): Promise<void> {
    return this.eventProducerService.closeProducer(producerId);
  }

  // ==================== Consumer Endpoints ====================

  @Post('consumers')
  @Roles(...EVENT_STREAMING_ROLES)
  @ApiOperation({ summary: 'Start a consumer for a subscription' })
  async startConsumer(
    @CurrentUser() user: JwtUser,
    @Body() body: {
      subscriptionId: string;
      workerId?: string;
      handler: string; // Handler function name or reference
      concurrency?: number;
    },
  ): Promise<{ consumerId: string }> {
    // Note: In practice, the handler would be registered separately
    // This is a simplified API for demonstration
    const consumerId = await this.eventConsumerService.startConsumer(user.organization_id, {
      subscriptionId: body.subscriptionId,
      workerId: body.workerId,
      handler: async () => {}, // Placeholder
      concurrency: body.concurrency,
    });
    return { consumerId };
  }

  @Post('consumers/:consumerId/pause')
  @Roles(...EVENT_STREAMING_ROLES)
  @ApiOperation({ summary: 'Pause consumer' })
  @ApiParam({ name: 'consumerId' })
  async pauseConsumer(
    @CurrentUser() user: JwtUser,
    @Param('consumerId') consumerId: string,
  ): Promise<void> {
    return this.eventConsumerService.pauseConsumer(consumerId);
  }

  @Post('consumers/:consumerId/resume')
  @Roles(...EVENT_STREAMING_ROLES)
  @ApiOperation({ summary: 'Resume consumer' })
  @ApiParam({ name: 'consumerId' })
  async resumeConsumer(
    @CurrentUser() user: JwtUser,
    @Param('consumerId') consumerId: string,
  ): Promise<void> {
    return this.eventConsumerService.resumeConsumer(consumerId);
  }

  @Delete('consumers/:consumerId')
  @Roles(...EVENT_STREAMING_ROLES)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Stop consumer' })
  @ApiParam({ name: 'consumerId' })
  async stopConsumer(
    @CurrentUser() user: JwtUser,
    @Param('consumerId') consumerId: string,
  ): Promise<void> {
    return this.eventConsumerService.stopConsumer(consumerId);
  }

  @Get('consumers/:consumerId/metrics')
  @Roles(...EVENT_STREAMING_READ_ROLES)
  @ApiOperation({ summary: 'Get consumer metrics' })
  @ApiParam({ name: 'consumerId' })
  async getConsumerMetrics(
    @CurrentUser() user: JwtUser,
    @Param('consumerId') consumerId: string,
  ) {
    return this.eventConsumerService.getConsumerMetrics(consumerId);
  }

  // ==================== Replay Endpoints ====================

  @Post('replay')
  @Roles(...EVENT_STREAMING_ROLES)
  @ApiOperation({ summary: 'Create a replay job' })
  @ApiResponse({ status: 201, description: 'Replay job created' })
  async createReplayJob(
    @CurrentUser() user: JwtUser,
    @Body() body: __decoratedTypes3.ReplayConfig,
  ): Promise<ReplayJob> {
    return this.eventReplayService.createReplayJob(user.organization_id, body);
  }

  @Get('replay')
  @Roles(...EVENT_STREAMING_READ_ROLES)
  @ApiOperation({ summary: 'List replay jobs' })
  @ApiQuery({ name: 'eventStreamId', required: false })
  @ApiQuery({ name: 'subscriptionId', required: false })
  @ApiQuery({ name: 'status', required: false, isArray: true, enum: ReplayJobStatus })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listReplayJobs(
    @CurrentUser() user: JwtUser,
    @Query() query: __decoratedTypes3.ReplayFilters,
  ): Promise<{ items: ReplayJob[]; total: number }> {
    return this.eventReplayService.listReplayJobs(user.organization_id, query);
  }

  @Get('replay/:jobId')
  @Roles(...EVENT_STREAMING_READ_ROLES)
  @ApiOperation({ summary: 'Get replay job by ID' })
  @ApiParam({ name: 'jobId' })
  async getReplayJob(
    @CurrentUser() user: JwtUser,
    @Param('jobId') jobId: string,
  ): Promise<ReplayJob | null> {
    return this.eventReplayService.getReplayJob(jobId);
  }

  @Post('replay/:jobId/pause')
  @Roles(...EVENT_STREAMING_ROLES)
  @ApiOperation({ summary: 'Pause replay job' })
  @ApiParam({ name: 'jobId' })
  async pauseReplayJob(
    @CurrentUser() user: JwtUser,
    @Param('jobId') jobId: string,
  ): Promise<void> {
    return this.eventReplayService.pauseReplayJob(jobId);
  }

  @Post('replay/:jobId/resume')
  @Roles(...EVENT_STREAMING_ROLES)
  @ApiOperation({ summary: 'Resume replay job' })
  @ApiParam({ name: 'jobId' })
  async resumeReplayJob(
    @CurrentUser() user: JwtUser,
    @Param('jobId') jobId: string,
  ): Promise<void> {
    return this.eventReplayService.resumeReplayJob(jobId);
  }

  @Post('replay/:jobId/cancel')
  @Roles(...EVENT_STREAMING_ROLES)
  @ApiOperation({ summary: 'Cancel replay job' })
  @ApiParam({ name: 'jobId' })
  async cancelReplayJob(
    @CurrentUser() user: JwtUser,
    @Param('jobId') jobId: string,
  ): Promise<void> {
    return this.eventReplayService.cancelReplayJob(jobId);
  }

  @Get('replay/stats')
  @Roles(...EVENT_STREAMING_READ_ROLES)
  @ApiOperation({ summary: 'Get replay statistics' })
  async getReplayStats(@CurrentUser() user: JwtUser) {
    return this.eventReplayService.getReplayStats(user.organization_id);
  }

  @Post('replay/cleanup')
  @Roles(...EVENT_STREAMING_ROLES)
  @ApiOperation({ summary: 'Cleanup old replay jobs' })
  async cleanupReplayJobs(
    @CurrentUser() user: JwtUser,
    @Body() body: { olderThanDays?: number },
  ): Promise<{ cleaned: number }> {
    const cleaned = await this.eventReplayService.cleanupOldJobs(user.organization_id, body.olderThanDays || 30);
    return { cleaned };
  }
}
