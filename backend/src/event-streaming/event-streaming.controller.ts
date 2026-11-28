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
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiParam, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../iam/entities/user.entity';
import { EventStreamingService } from './event-streaming.service';
import { SchemaRegistryService } from './schema-registry.service';
import { TopicManagerService } from './topic-manager.service';
import { DeadLetterQueueService } from './dead-letter-queue.service';
import { EventTopic, TopicStatus } from './entities/event-topic.entity';
import { EventSubscription, SubscriptionStatus, SubscriptionType } from './entities/event-subscription.entity';
import { EventMessage, MessageStatus } from './entities/event-message.entity';
import { DeadLetterEntry, DeadLetterStatus } from './entities/dead-letter-entry.entity';
import { EventSchema, SchemaType, SchemaStatus } from './entities/event-schema.entity';
import { ConsumerGroup } from './entities/consumer-group.entity';
import { ProcessingMetrics } from './entities/processing-metrics.entity';

interface Actor {
  id: string;
  organization_id: string;
  role: string;
  first_name?: string;
  last_name?: string;
}

@ApiTags('event-streaming')
@ApiBearerAuth()
@Controller('api/v1/private/event-streaming')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class EventStreamingController {
  constructor(
    private readonly eventStreaming: EventStreamingService,
    private readonly schemaRegistry: SchemaRegistryService,
    private readonly topicManager: TopicManagerService,
    private readonly dlqService: DeadLetterQueueService,
  ) {}

  private getActor(user: User): Actor {
    return {
      id: user.id,
      organization_id: user.organization_id,
      role: user.role,
      first_name: user.first_name,
      last_name: user.last_name,
    };
  }

  // ============ TOPICS ============

  @Post('topics')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'event_admin', 'event_operator')
  @ApiOperation({ summary: 'Create event topic' })
  async createTopic(
    @CurrentUser() user: User,
    @Body() dto: {
      name: string;
      category: string;
      description?: string;
      partitions?: number;
      replicationFactor?: number;
      retentionMs?: number;
      retentionBytes?: number;
      config?: Record<string, any>;
    }
  ) {
    return this.eventStreaming.createTopic({
      ...dto,
      organizationId: this.getActor(user).organization_id,
    });
  }

  @Get('topics')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'event_admin', 'event_operator', 'event_viewer')
  @ApiOperation({ summary: 'List event topics' })
  @ApiQuery({ name: 'category', required: false })
  @ApiQuery({ name: 'status', required: false, enum: TopicStatus })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  async listTopics(
    @CurrentUser() user: User,
    @Query() query: {
      category?: string;
      status?: TopicStatus;
      limit?: number;
      offset?: number;
    }
  ) {
    return this.eventStreaming.listTopics(this.getActor(user).organization_id, query);
  }

  @Get('topics/:name')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'event_admin', 'event_operator', 'event_viewer')
  @ApiOperation({ summary: 'Get topic details' })
  @ApiParam({ name: 'name', description: 'Topic name' })
  async getTopic(@CurrentUser() user: User, @Param('name') name: string) {
    return this.eventStreaming.getTopic(name, this.getActor(user).organization_id);
  }

  @Put('topics/:name')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'event_admin')
  @ApiOperation({ summary: 'Update topic' })
  @ApiParam({ name: 'name', description: 'Topic name' })
  async updateTopic(
    @CurrentUser() user: User,
    @Param('name') name: string,
    @Body() dto: Partial<Pick<EventTopic, 'description' | 'category' | 'status' | 'metadata' | 'tags'>>
  ) {
    return this.eventStreaming.updateTopic(name, this.getActor(user).organization_id, dto);
  }

  @Delete('topics/:name')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'event_admin')
  @ApiOperation({ summary: 'Delete topic' })
  @ApiParam({ name: 'name', description: 'Topic name' })
  @HttpCode(HttpStatus.OK)
  async deleteTopic(@CurrentUser() user: User, @Param('name') name: string) {
    return this.eventStreaming.deleteTopic(name, this.getActor(user).organization_id);
  }

  // ============ EVENT PUBLISHING ============

  @Post('publish')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'event_admin', 'event_operator', 'event_publisher')
  @ApiOperation({ summary: 'Publish single event' })
  async publishEvent(
    @CurrentUser() user: User,
    @Body() dto: {
      topic: string;
      key?: string;
      payload: any;
      headers?: Record<string, string>;
      correlationId?: string;
      causationId?: string;
      deliveryGuarantee?: 'at_most_once' | 'at_least_once' | 'exactly_once';
      schemaId?: string;
      expiresAt?: string;
      partition?: number;
    }
  ) {
    return this.eventStreaming.publishEvent({
      ...dto,
      organizationId: this.getActor(user).organization_id,
      expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : undefined,
    });
  }

  @Post('publish/batch')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'event_admin', 'event_operator', 'event_publisher')
  @ApiOperation({ summary: 'Publish batch of events' })
  async publishBatch(
    @CurrentUser() user: User,
    @Body() dto: {
      topic: string;
      events: Array<{
        key?: string;
        payload: any;
        headers?: Record<string, string>;
        correlationId?: string;
        causationId?: string;
        deliveryGuarantee?: 'at_most_once' | 'at_least_once' | 'exactly_once';
        expiresAt?: string;
        partition?: number;
      }>;
    }
  ) {
    return this.eventStreaming.publishBatch({
      ...dto,
      organizationId: this.getActor(user).organization_id,
      events: dto.events.map((event) => ({
        ...event,
        expiresAt: event.expiresAt ? new Date(event.expiresAt) : undefined,
      })),
    });
  }

  // ============ SUBSCRIPTIONS ============

  @Post('subscriptions')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'event_admin', 'event_operator')
  @ApiOperation({ summary: 'Create subscription' })
  async createSubscription(
    @CurrentUser() user: User,
    @Body() dto: {
      topic: string;
      consumerGroup: string;
      subscriberId: string;
      subscriberName: string;
      type?: 'consumer_group' | 'exactly_once' | 'at_least_once' | 'at_most_once';
      offsetReset?: 'earliest' | 'latest' | 'none';
      filter?: any;
      deadLetterConfig?: any;
    }
  ) {
    return this.eventStreaming.createSubscription({
      ...dto,
      organizationId: this.getActor(user).organization_id,
    });
  }

  @Get('subscriptions')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'event_admin', 'event_operator', 'event_viewer')
  @ApiOperation({ summary: 'List subscriptions' })
  @ApiQuery({ name: 'topic', required: false })
  @ApiQuery({ name: 'status', required: false, enum: SubscriptionStatus })
  @ApiQuery({ name: 'subscriberId', required: false })
  async listSubscriptions(
    @CurrentUser() user: User,
    @Query() query: {
      topic?: string;
      status?: SubscriptionStatus;
      subscriberId?: string;
    }
  ) {
    return this.eventStreaming.listSubscriptions(this.getActor(user).organization_id, query);
  }

  @Get('subscriptions/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'event_admin', 'event_operator', 'event_viewer')
  @ApiOperation({ summary: 'Get subscription details' })
  @ApiParam({ name: 'id', description: 'Subscription ID' })
  async getSubscription(@CurrentUser() user: User, @Param('id') id: string) {
    return this.eventStreaming.getSubscription(id, this.getActor(user).organization_id);
  }

  @Post('subscriptions/:id/pause')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'event_admin', 'event_operator')
  @ApiOperation({ summary: 'Pause subscription' })
  @ApiParam({ name: 'id', description: 'Subscription ID' })
  @HttpCode(HttpStatus.OK)
  async pauseSubscription(@CurrentUser() user: User, @Param('id') id: string) {
    return this.eventStreaming.pauseSubscription(id, this.getActor(user).organization_id);
  }

  @Post('subscriptions/:id/resume')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'event_admin', 'event_operator')
  @ApiOperation({ summary: 'Resume subscription' })
  @ApiParam({ name: 'id', description: 'Subscription ID' })
  @HttpCode(HttpStatus.OK)
  async resumeSubscription(@CurrentUser() user: User, @Param('id') id: string) {
    return this.eventStreaming.resumeSubscription(id, this.getActor(user).organization_id);
  }

  @Delete('subscriptions/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'event_admin')
  @ApiOperation({ summary: 'Delete subscription' })
  @ApiParam({ name: 'id', description: 'Subscription ID' })
  @HttpCode(HttpStatus.OK)
  async deleteSubscription(@CurrentUser() user: User, @Param('id') id: string) {
    return this.eventStreaming.deleteSubscription(id, this.getActor(user).organization_id);
  }

  // ============ DEAD LETTER QUEUE ============

  @Get('dlq')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'event_admin', 'event_operator', 'event_viewer')
  @ApiOperation({ summary: 'List dead letter entries' })
  @ApiQuery({ name: 'topicId', required: false })
  @ApiQuery({ name: 'subscriptionId', required: false })
  @ApiQuery({ name: 'status', required: false, enum: DeadLetterStatus })
  @ApiQuery({ name: 'errorType', required: false })
  @ApiQuery({ name: 'fromDate', required: false })
  @ApiQuery({ name: 'toDate', required: false })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  async listDeadLetters(
    @CurrentUser() user: User,
    @Query() query: {
      topicId?: string;
      subscriptionId?: string;
      status?: DeadLetterStatus;
      errorType?: string;
      fromDate?: string;
      toDate?: string;
      limit?: number;
      offset?: number;
    }
  ) {
    return this.dlqService.getEntries({
      organizationId: this.getActor(user).organization_id,
      topicId: query.topicId,
      subscriptionId: query.subscriptionId,
      status: query.status,
      errorType: query.errorType,
      fromDate: query.fromDate ? new Date(query.fromDate) : undefined,
      toDate: query.toDate ? new Date(query.toDate) : undefined,
      limit: query.limit,
      offset: query.offset,
    });
  }

  @Get('dlq/stats')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'event_admin', 'event_operator', 'event_viewer')
  @ApiOperation({ summary: 'Get DLQ statistics' })
  @ApiQuery({ name: 'fromDate', required: false })
  @ApiQuery({ name: 'toDate', required: false })
  async getDLQStats(
    @CurrentUser() user: User,
    @Query() query: { fromDate?: string; toDate?: string }
  ) {
    return this.dlqService.getStats({
      organizationId: this.getActor(user).organization_id,
      fromDate: query.fromDate ? new Date(query.fromDate) : undefined,
      toDate: query.toDate ? new Date(query.toDate) : undefined,
    });
  }

  @Get('dlq/analysis')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'event_admin', 'event_viewer')
  @ApiOperation({ summary: 'Get DLQ error analysis' })
  @ApiQuery({ name: 'days', required: false, type: Number })
  async getDLQAnalysis(
    @CurrentUser() user: User,
    @Query('days') days?: number
  ) {
    return this.dlqService.getErrorAnalysis(this.getActor(user).organization_id, days || 7);
  }

  @Get('dlq/export')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'event_admin')
  @ApiOperation({ summary: 'Export DLQ entries' })
  @ApiQuery({ name: 'format', required: false, enum: ['json', 'csv'] })
  @ApiQuery({ name: 'topicId', required: false })
  @ApiQuery({ name: 'status', required: false, enum: DeadLetterStatus })
  async exportDLQ(
    @CurrentUser() user: User,
    @Query() query: { format?: 'json' | 'csv'; topicId?: string; status?: DeadLetterStatus }
  ) {
    const content = await this.dlqService.exportEntries(
      {
        organizationId: this.getActor(user).organization_id,
        topicId: query.topicId,
        status: query.status,
      },
      query.format || 'json'
    );

    return { content, format: query.format || 'json' };
  }

  @Get('dlq/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'event_admin', 'event_operator', 'event_viewer')
  @ApiOperation({ summary: 'Get dead letter entry' })
  @ApiParam({ name: 'id', description: 'DLQ entry ID' })
  async getDLQEntry(@CurrentUser() user: User, @Param('id') id: string) {
    return this.dlqService.getEntry(id, this.getActor(user).organization_id);
  }

  @Post('dlq/:id/retry')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'event_admin', 'event_operator')
  @ApiOperation({ summary: 'Retry dead letter entry' })
  @ApiParam({ name: 'id', description: 'DLQ entry ID' })
  async retryDLQEntry(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: { modifiedPayload?: any; redirectTopic?: string }
  ) {
    return this.dlqService.retryEntry(id, dto, this.getActor(user).organization_id);
  }

  @Post('dlq/batch-retry')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'event_admin', 'event_operator')
  @ApiOperation({ summary: 'Batch retry dead letter entries' })
  async batchRetryDLQ(
    @CurrentUser() user: User,
    @Body() dto: { ids: string[]; modifiedPayload?: any; redirectTopic?: string }
  ) {
    return this.dlqService.retryBatch(dto.ids, dto, this.getActor(user).organization_id);
  }

  @Post('dlq/:id/resolve')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'event_admin', 'event_operator')
  @ApiOperation({ summary: 'Resolve dead letter entry' })
  @ApiParam({ name: 'id', description: 'DLQ entry ID' })
  async resolveDLQEntry(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: { action: 'manual' | 'retry' | 'skip' | 'redirect' | 'modify_payload'; modifiedPayload?: any; redirectTopic?: string; notes?: string }
  ) {
    return this.dlqService.resolveEntry(id, {
      ...dto,
      resolvedBy: this.getActor(user).id,
    }, this.getActor(user).organization_id);
  }

  @Post('dlq/:id/discard')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'event_admin')
  @ApiOperation({ summary: 'Discard dead letter entry' })
  @ApiParam({ name: 'id', description: 'DLQ entry ID' })
  async discardDLQEntry(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: { reason: string }
  ) {
    return this.dlqService.discardEntry(id, this.getActor(user).id, dto.reason, this.getActor(user).organization_id);
  }

  @Post('dlq/:id/redirect')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'event_admin', 'event_operator')
  @ApiOperation({ summary: 'Redirect dead letter entry to another topic' })
  @ApiParam({ name: 'id', description: 'DLQ entry ID' })
  async redirectDLQEntry(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: { targetTopic: string; modifiedPayload?: any }
  ) {
    return this.dlqService.redirectEntry(id, dto.targetTopic, dto.modifiedPayload, this.getActor(user).organization_id);
  }

  @Delete('dlq/purge')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'event_admin')
  @ApiOperation({ summary: 'Purge old DLQ entries' })
  @ApiQuery({ name: 'olderThanDays', required: true, type: Number })
  @ApiQuery({ name: 'statuses', required: false, type: [String] })
  @HttpCode(HttpStatus.OK)
  async purgeDLQ(
    @Query('olderThanDays') olderThanDays: number,
    @Query('statuses') statuses?: string[]
  ) {
    const count = await this.dlqService.purgeEntries(olderThanDays, statuses as any);
    return { purged: count };
  }

  // ============ SCHEMAS ============

  @Post('schemas')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'event_admin', 'schema_admin')
  @ApiOperation({ summary: 'Register event schema' })
  async registerSchema(
    @CurrentUser() user: User,
    @Body() dto: {
      subject: string;
      type: SchemaType;
      schema: string;
      compatibility?: 'BACKWARD' | 'FORWARD' | 'FULL' | 'NONE';
      topicId?: string;
    }
  ) {
    return this.schemaRegistry.registerSchema({
      ...dto,
      organizationId: this.getActor(user).organization_id,
      createdBy: this.getActor(user).id,
    });
  }

  @Get('schemas')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'event_admin', 'schema_admin', 'schema_viewer')
  @ApiOperation({ summary: 'List schemas' })
  @ApiQuery({ name: 'subject', required: false })
  @ApiQuery({ name: 'topicId', required: false })
  async listSchemas(
    @CurrentUser() user: User,
    @Query() query: { subject?: string; topicId?: string }
  ) {
    if (query.subject) {
      return this.schemaRegistry.getSchemasBySubject(query.subject);
    }
    if (query.topicId) {
      return this.schemaRegistry.getSchemasByTopic(query.topicId);
    }
    // Would return all schemas
    return [];
  }

  @Get('schemas/:subject')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'event_admin', 'schema_admin', 'schema_viewer')
  @ApiOperation({ summary: 'Get latest schema for subject' })
  @ApiParam({ name: 'subject', description: 'Schema subject' })
  async getLatestSchema(@Param('subject') subject: string) {
    return this.schemaRegistry.getSchema(subject);
  }

  @Get('schemas/:subject/:version')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'event_admin', 'schema_admin', 'schema_viewer')
  @ApiOperation({ summary: 'Get specific schema version' })
  @ApiParam({ name: 'subject', description: 'Schema subject' })
  @ApiParam({ name: 'version', description: 'Schema version' })
  async getSchemaVersion(
    @Param('subject') subject: string,
    @Param('version') version: number
  ) {
    return this.schemaRegistry.getSchema(subject, version);
  }

  @Post('schemas/validate')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'event_admin', 'schema_admin', 'event_publisher')
  @ApiOperation({ summary: 'Validate event against schema' })
  async validateEvent(
    @Body() dto: { schemaId: string; payload: any }
  ) {
    return this.schemaRegistry.validateEvent(dto.schemaId, dto.payload);
  }

  @Post('schemas/:subject/deprecate')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'schema_admin')
  @ApiOperation({ summary: 'Deprecate schema version' })
  @ApiParam({ name: 'subject', description: 'Schema subject' })
  @ApiQuery({ name: 'version', required: true, type: Number })
  async deprecateSchema(
    @Param('subject') subject: string,
    @Query('version') version: number
  ) {
    return this.schemaRegistry.deprecateSchema(subject, version);
  }

  // ============ METRICS & HEALTH ============

  @Get('metrics/topic/:topicId')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'event_admin', 'event_operator', 'event_viewer')
  @ApiOperation({ summary: 'Get topic metrics' })
  @ApiParam({ name: 'topicId', description: 'Topic ID' })
  @ApiQuery({ name: 'from', required: true })
  @ApiQuery({ name: 'to', required: true })
  async getTopicMetrics(
    @Param('topicId') topicId: string,
    @Query('from') from: string,
    @Query('to') to: string
  ) {
    return this.eventStreaming.getTopicMetrics(topicId, new Date(from), new Date(to));
  }

  @Get('metrics/subscription/:subscriptionId')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'event_admin', 'event_operator', 'event_viewer')
  @ApiOperation({ summary: 'Get subscription metrics' })
  @ApiParam({ name: 'subscriptionId', description: 'Subscription ID' })
  @ApiQuery({ name: 'from', required: true })
  @ApiQuery({ name: 'to', required: true })
  async getSubscriptionMetrics(
    @Param('subscriptionId') subscriptionId: string,
    @Query('from') from: string,
    @Query('to') to: string
  ) {
    return this.eventStreaming.getSubscriptionMetrics(subscriptionId, new Date(from), new Date(to));
  }

  @Get('health')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'event_admin', 'event_operator', 'event_viewer')
  @ApiOperation({ summary: 'Get system health' })
  async getHealth() {
    return this.eventStreaming.getSystemHealth();
  }

  @Get('consumer-groups/:groupId/lag')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'event_admin', 'event_operator', 'event_viewer')
  @ApiOperation({ summary: 'Get consumer group lag' })
  @ApiParam({ name: 'groupId', description: 'Consumer group ID' })
  async getConsumerGroupLag(@Param('groupId') groupId: string) {
    return this.eventStreaming.getConsumerGroupLag(groupId);
  }

  // ============ TOPIC MANAGEMENT (Advanced) ============

  @Get('topics/:name/configs')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'event_admin', 'event_operator', 'event_viewer')
  @ApiOperation({ summary: 'Get topic configurations' })
  @ApiParam({ name: 'name', description: 'Topic name' })
  async getTopicConfigs(@Param('name') name: string) {
    return this.topicManager.getTopicConfigs(name);
  }

  @Put('topics/:name/configs')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'event_admin')
  @ApiOperation({ summary: 'Update topic configurations' })
  @ApiParam({ name: 'name', description: 'Topic name' })
  async updateTopicConfigs(
    @Param('name') name: string,
    @Body() dto: { configs: Record<string, string> }
  ) {
    return this.topicManager.updateTopicConfig(name, dto.configs);
  }

  @Post('topics/:name/partitions')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'event_admin')
  @ApiOperation({ summary: 'Increase topic partitions' })
  @ApiParam({ name: 'name', description: 'Topic name' })
  async increasePartitions(
    @Param('name') name: string,
    @Body() dto: { count: number }
  ) {
    return this.topicManager.createPartitions(name, dto.count);
  }

  @Put('topics/:name/retention')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'event_admin')
  @ApiOperation({ summary: 'Update topic retention' })
  @ApiParam({ name: 'name', description: 'Topic name' })
  async updateRetention(
    @Param('name') name: string,
    @Body() dto: { retentionMs: number; retentionBytes?: number }
  ) {
    return this.topicManager.setTopicRetention(name, dto.retentionMs, dto.retentionBytes);
  }

  @Put('topics/:name/cleanup-policy')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'event_admin')
  @ApiOperation({ summary: 'Update topic cleanup policy' })
  @ApiParam({ name: 'name', description: 'Topic name' })
  async updateCleanupPolicy(
    @Param('name') name: string,
    @Body() dto: { policy: 'delete' | 'compact' | 'compact,delete' }
  ) {
    return this.topicManager.setTopicCleanupPolicy(name, dto.policy);
  }
}
