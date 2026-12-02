import {
  Controller,
  BadRequestException,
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
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { EventStreamService } from '../services/event-stream.service';
import { CreateEventStreamDto, CreateEventStreamTopicDto, CreateEventStreamSchemaDto, CreateEventStreamConsumerGroupDto, CreateEventStreamConnectorDto, CreateEventStreamProcessingJobDto } from '../dto/create-event-stream.dto';
import { CurrentUser } from '../../auth/current-user.decorator';
import { OrganizationContext } from '../../iam/decorators/organization-context.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { User } from '../../iam/entities/user.entity';

@ApiTags('Event Streaming Platform')
@ApiBearerAuth()
@Controller(['api/v1/event-streaming-platform', 'api/v1/private/event-streaming-platform', 'event-streaming-platform'])
@UseGuards(JwtAuthGuard)
export class EventStreamController {
  constructor(private readonly eventStreamService: EventStreamService) {}

  @Get('dashboard')
  @ApiOperation({ summary: 'Get event streaming dashboard metrics' })
  async getDashboard(@OrganizationContext() organizationId: string) {
    return this.eventStreamService.getDashboard(organizationId);
  }

  // ==================== Event Streams ====================

  @Post('streams')
  @ApiOperation({ summary: 'Create a new event stream' })
  @ApiResponse({ status: 201, description: 'Event stream created successfully' })
  async createStream(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: User,
    @Body() createStreamDto: CreateEventStreamDto,
  ) {
    return this.eventStreamService.createStream(organizationId, user.id, createStreamDto);
  }

  @Get('streams')
  @ApiOperation({ summary: 'List event streams with filters' })
  @ApiResponse({ status: 200, description: 'List of event streams' })
  async findStreams(
    @OrganizationContext() organizationId: string,
    @Query('status') status?: string,
    @Query('streamType') streamType?: string,
    @Query('search') search?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.eventStreamService.findStreams(organizationId, {
      status: status as any,
      streamType: streamType as any,
      search,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('streams/:streamId')
  @ApiOperation({ summary: 'Get event stream by ID' })
  @ApiResponse({ status: 200, description: 'Event stream details' })
  async findStreamById(
    @OrganizationContext() organizationId: string,
    @Param('streamId') streamId: string,
  ) {
    return this.eventStreamService.findStreamById(organizationId, streamId);
  }

  @Put('streams/:streamId')
  @ApiOperation({ summary: 'Update event stream' })
  @ApiResponse({ status: 200, description: 'Event stream updated successfully' })
  async updateStream(
    @OrganizationContext() organizationId: string,
    @Param('streamId') streamId: string,
    @Body() updateData: Partial<any>,
  ) {
    return this.eventStreamService.updateStream(organizationId, streamId, updateData);
  }

  @Delete('streams/:streamId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete event stream' })
  @ApiResponse({ status: 204, description: 'Event stream deleted successfully' })
  async deleteStream(
    @OrganizationContext() organizationId: string,
    @Param('streamId') streamId: string,
  ) {
    return this.eventStreamService.deleteStream(organizationId, streamId);
  }

  @Post('streams/:streamId/activate')
  @ApiOperation({ summary: 'Activate event stream' })
  @ApiResponse({ status: 200, description: 'Event stream activated successfully' })
  async activateStream(
    @OrganizationContext() organizationId: string,
    @Param('streamId') streamId: string,
  ) {
    return this.eventStreamService.activateStream(organizationId, streamId);
  }

  @Post('streams/:streamId/pause')
  @ApiOperation({ summary: 'Pause event stream' })
  @ApiResponse({ status: 200, description: 'Event stream paused successfully' })
  async pauseStream(
    @OrganizationContext() organizationId: string,
    @Param('streamId') streamId: string,
  ) {
    return this.eventStreamService.pauseStream(organizationId, streamId);
  }

  @Post('streams/:streamId/metrics')
  @ApiOperation({ summary: 'Update stream metrics' })
  @ApiResponse({ status: 200, description: 'Metrics updated successfully' })
  async updateStreamMetrics(
    @OrganizationContext() organizationId: string,
    @Param('streamId') streamId: string,
    @Body() metrics: any,
  ) {
    return this.eventStreamService.updateStreamMetrics(organizationId, streamId, metrics);
  }

  // ==================== Topics ====================

  @Post('streams/:streamId/topics')
  @ApiOperation({ summary: 'Create a new topic' })
  @ApiResponse({ status: 201, description: 'Topic created successfully' })
  async createTopic(
    @OrganizationContext() organizationId: string,
    @Param('streamId') streamId: string,
    @Body() createTopicDto: CreateEventStreamTopicDto,
  ) {
    return this.eventStreamService.createTopic(organizationId, streamId, createTopicDto);
  }

  @Get('streams/:streamId/topics')
  @ApiOperation({ summary: 'List topics for a stream' })
  @ApiResponse({ status: 200, description: 'List of topics' })
  async findTopics(
    @OrganizationContext() organizationId: string,
    @Param('streamId') streamId: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.eventStreamService.findTopics(organizationId, streamId, {
      status,
      search,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('topics/:topicId')
  @ApiOperation({ summary: 'Get topic by ID' })
  @ApiResponse({ status: 200, description: 'Topic details' })
  async findTopicById(
    @OrganizationContext() organizationId: string,
    @Param('topicId') topicId: string,
  ) {
    return this.eventStreamService.findTopicById(organizationId, topicId);
  }

  @Post('topics/:topicId/metrics')
  @ApiOperation({ summary: 'Update topic metrics' })
  @ApiResponse({ status: 200, description: 'Metrics updated successfully' })
  async updateTopicMetrics(
    @OrganizationContext() organizationId: string,
    @Param('topicId') topicId: string,
    @Body() metrics: any,
  ) {
    return this.eventStreamService.updateTopicMetrics(organizationId, topicId, metrics);
  }

  // ==================== Schemas ====================

  @Post('topics/:topicId/schemas')
  @ApiOperation({ summary: 'Register a new schema' })
  @ApiResponse({ status: 201, description: 'Schema registered successfully' })
  async registerSchema(
    @OrganizationContext() organizationId: string,
    @Param('topicId') topicId: string,
    @Body() createSchemaDto: CreateEventStreamSchemaDto,
  ) {
    return this.eventStreamService.registerSchema(organizationId, topicId, createSchemaDto);
  }

  @Get('topics/:topicId/schemas')
  @ApiOperation({ summary: 'List schemas for a topic' })
  @ApiResponse({ status: 200, description: 'List of schemas' })
  async findSchemas(
    @OrganizationContext() organizationId: string,
    @Param('topicId') topicId: string,
    @Query('isLatest') isLatest?: boolean,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.eventStreamService.findSchemas(organizationId, topicId, {
      isLatest,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('topics/:topicId/schemas/versions')
  @ApiOperation({ summary: 'List all schema versions for a topic' })
  async listSchemaVersions(
    @OrganizationContext() organizationId: string,
    @Param('topicId') topicId: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.eventStreamService.findSchemas(organizationId, topicId, {
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 100,
    });
  }

  @Get('topics/:topicId/schemas/version/:version')
  @ApiOperation({ summary: 'Get a specific schema version' })
  async getSchemaVersion(
    @OrganizationContext() organizationId: string,
    @Param('topicId') topicId: string,
    @Param('version') version: string,
  ) {
    return this.eventStreamService.getSchemaVersion(organizationId, topicId, Number(version));
  }

  @Get('topics/:topicId/schemas/latest')
  @ApiOperation({ summary: 'Get latest schema for a topic' })
  @ApiResponse({ status: 200, description: 'Latest schema' })
  async getLatestSchema(
    @OrganizationContext() organizationId: string,
    @Param('topicId') topicId: string,
  ) {
    return this.eventStreamService.getLatestSchema(organizationId, topicId);
  }

  @Post('topics/:topicId/schemas/compatibility')
  @ApiOperation({ summary: 'Check schema compatibility' })
  @ApiResponse({ status: 200, description: 'Compatibility check result' })
  async checkSchemaCompatibility(
    @OrganizationContext() organizationId: string,
    @Param('topicId') topicId: string,
    @Body() body: { schema: Record<string, any> },
  ) {
    return this.eventStreamService.checkSchemaCompatibility(organizationId, topicId, body.schema);
  }

  // ==================== Consumer Groups ====================

  @Post('streams/:streamId/consumer-groups')
  @ApiOperation({ summary: 'Create a new consumer group' })
  @ApiResponse({ status: 201, description: 'Consumer group created successfully' })
  async createConsumerGroup(
    @OrganizationContext() organizationId: string,
    @Param('streamId') streamId: string,
    @Body() createConsumerGroupDto: CreateEventStreamConsumerGroupDto,
  ) {
    return this.eventStreamService.createConsumerGroup(organizationId, streamId, createConsumerGroupDto);
  }

  @Get('streams/:streamId/consumer-groups')
  @ApiOperation({ summary: 'List consumer groups for a stream' })
  @ApiResponse({ status: 200, description: 'List of consumer groups' })
  async findConsumerGroups(
    @OrganizationContext() organizationId: string,
    @Param('streamId') streamId: string,
    @Query('status') status?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.eventStreamService.findConsumerGroups(organizationId, streamId, {
      status,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Post('consumer-groups/:consumerGroupId/metrics')
  @ApiOperation({ summary: 'Update consumer group metrics' })
  @ApiResponse({ status: 200, description: 'Metrics updated successfully' })
  async updateConsumerGroupMetrics(
    @OrganizationContext() organizationId: string,
    @Param('consumerGroupId') consumerGroupId: string,
    @Body() metrics: any,
  ) {
    return this.eventStreamService.updateConsumerGroupMetrics(organizationId, consumerGroupId, metrics);
  }

  @Get('consumer-groups/:consumerGroupId/lag')
  @ApiOperation({ summary: 'Get a consumer group lag' })
  async getConsumerLag(
    @OrganizationContext() organizationId: string,
    @Param('consumerGroupId') consumerGroupId: string,
  ) {
    return this.eventStreamService.getConsumerLag(organizationId, consumerGroupId);
  }

  @Post('consumer-groups/:consumerGroupId/reset-offset')
  async resetConsumerOffset(
    @OrganizationContext() organizationId: string,
    @Param('consumerGroupId') consumerGroupId: string,
    @Body() body: { topicId: string; partition: number },
  ) {
    if (!body?.topicId || !Number.isInteger(Number(body.partition))) {
      throw new BadRequestException('topicId and integer partition are required');
    }
    return this.eventStreamService.resetConsumerOffset(organizationId, consumerGroupId, body.topicId, Number(body.partition));
  }

  // ==================== Connectors ====================

  @Post('connectors')
  @ApiOperation({ summary: 'Create a new connector' })
  @ApiResponse({ status: 201, description: 'Connector created successfully' })
  async createConnector(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: User,
    @Body() createConnectorDto: CreateEventStreamConnectorDto,
  ) {
    return this.eventStreamService.createConnector(organizationId, user.id, createConnectorDto);
  }

  @Get('connectors')
  @ApiOperation({ summary: 'List connectors with filters' })
  @ApiResponse({ status: 200, description: 'List of connectors' })
  async findConnectors(
    @OrganizationContext() organizationId: string,
    @Query('status') status?: string,
    @Query('connectorType') connectorType?: string,
    @Query('streamId') streamId?: string,
    @Query('search') search?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.eventStreamService.findConnectors(organizationId, {
      status: status as any,
      connectorType: connectorType as any,
      streamId,
      search,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('connectors/:connectorId')
  @ApiOperation({ summary: 'Get connector details' })
  async getConnector(
    @OrganizationContext() organizationId: string,
    @Param('connectorId') connectorId: string,
  ) {
    return this.eventStreamService.findConnectorById(organizationId, connectorId);
  }

  @Post('connectors/:connectorId/test')
  async testConnector(
    @OrganizationContext() organizationId: string,
    @Param('connectorId') connectorId: string,
  ) {
    return this.eventStreamService.testConnector(organizationId, connectorId);
  }

  @Post('connectors/:connectorId/sync')
  async triggerConnectorSync(
    @OrganizationContext() organizationId: string,
    @Param('connectorId') connectorId: string,
  ) {
    return this.eventStreamService.triggerConnectorSync(organizationId, connectorId);
  }

  @Post('connectors/:connectorId/start')
  @ApiOperation({ summary: 'Start connector' })
  @ApiResponse({ status: 200, description: 'Connector started successfully' })
  async startConnector(
    @OrganizationContext() organizationId: string,
    @Param('connectorId') connectorId: string,
  ) {
    return this.eventStreamService.startConnector(organizationId, connectorId);
  }

  @Post('connectors/:connectorId/pause')
  @ApiOperation({ summary: 'Pause connector' })
  @ApiResponse({ status: 200, description: 'Connector paused successfully' })
  async pauseConnector(
    @OrganizationContext() organizationId: string,
    @Param('connectorId') connectorId: string,
  ) {
    return this.eventStreamService.pauseConnector(organizationId, connectorId);
  }

  @Post('connectors/:connectorId/metrics')
  @ApiOperation({ summary: 'Update connector metrics' })
  @ApiResponse({ status: 200, description: 'Metrics updated successfully' })
  async updateConnectorMetrics(
    @OrganizationContext() organizationId: string,
    @Param('connectorId') connectorId: string,
    @Body() metrics: any,
  ) {
    return this.eventStreamService.updateConnectorMetrics(organizationId, connectorId, metrics);
  }

  // ==================== Processing Jobs ====================

  @Post('processing-jobs')
  @ApiOperation({ summary: 'Create a new processing job' })
  @ApiResponse({ status: 201, description: 'Processing job created successfully' })
  async createProcessingJob(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: User,
    @Body() createProcessingJobDto: CreateEventStreamProcessingJobDto,
  ) {
    return this.eventStreamService.createProcessingJob(organizationId, user.id, createProcessingJobDto);
  }

  @Get('processing-jobs')
  @ApiOperation({ summary: 'List processing jobs' })
  @ApiResponse({ status: 200, description: 'List of processing jobs' })
  async findProcessingJobs(
    @OrganizationContext() organizationId: string,
    @Query('status') status?: string,
    @Query('streamId') streamId?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.eventStreamService.findProcessingJobs(organizationId, {
      status,
      streamId,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('processing-jobs/:jobId')
  @ApiOperation({ summary: 'Get processing job details' })
  async getProcessingJob(
    @OrganizationContext() organizationId: string,
    @Param('jobId') jobId: string,
  ) {
    return this.eventStreamService.findProcessingJobById(organizationId, jobId);
  }

  @Get('processing-jobs/:jobId/logs')
  async getProcessingJobLogs(
    @OrganizationContext() organizationId: string,
    @Param('jobId') jobId: string,
    @Query('lines') lines?: number,
  ) {
    return this.eventStreamService.getProcessingJobLogs(organizationId, jobId, lines ? Number(lines) : 100);
  }

  @Post('processing-jobs/:jobId/start')
  @ApiOperation({ summary: 'Start processing job' })
  @ApiResponse({ status: 200, description: 'Processing job started successfully' })
  async startProcessingJob(
    @OrganizationContext() organizationId: string,
    @Param('jobId') jobId: string,
  ) {
    return this.eventStreamService.startProcessingJob(organizationId, jobId);
  }

  @Post('processing-jobs/:jobId/stop')
  @ApiOperation({ summary: 'Stop processing job' })
  @ApiResponse({ status: 200, description: 'Processing job stopped successfully' })
  async stopProcessingJob(
    @OrganizationContext() organizationId: string,
    @Param('jobId') jobId: string,
  ) {
    return this.eventStreamService.stopProcessingJob(organizationId, jobId);
  }

  @Post('publish')
  async publishMessage(
    @OrganizationContext() organizationId: string,
    @Body() body: { streamId: string; topicId: string; key?: string; value: Record<string, any>; headers?: Record<string, string> },
  ) {
    if (!body?.streamId || !body?.topicId) throw new BadRequestException('streamId and topicId are required');
    return this.eventStreamService.publishMessage(organizationId, body);
  }
}
