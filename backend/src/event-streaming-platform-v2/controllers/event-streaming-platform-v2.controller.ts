import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../iam/entities/user.entity';

import { EventStreamingPlatformV2Service } from '../services/event-streaming-platform-v2.service';
import {
  EventStream,
  EventStreamStatus,
  EventSchema,
  StreamProcessor,
  ConsumerGroup,
  DeadLetterQueue,
  EventReplay,
} from '../entities';

@ApiTags('Event Streaming Platform V2')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('event-streaming-platform-v2')
export class EventStreamingPlatformV2Controller {
  constructor(private readonly service: EventStreamingPlatformV2Service) {}

  // ============================================================
  // Event Streams Endpoints
  // ============================================================

  @Post('streams')
  @ApiOperation({ summary: 'Create a new event stream' })
  @ApiResponse({ status: 201, description: 'Event stream created successfully' })
  async createEventStream(
    @CurrentUser() user: User,
    @Body() data: Partial<EventStream>,
  ) {
    return this.service.createEventStream(user.organizationId, user.id, data);
  }

  @Get('streams')
  @ApiOperation({ summary: 'List event streams' })
  @ApiResponse({ status: 200, description: 'List of event streams' })
  async listEventStreams(
    @CurrentUser() user: User,
    @Query('status') status?: EventStreamStatus,
    @Query('category') category?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.service.listEventStreams(user.organizationId, { status, category, page, limit });
  }

  @Get('streams/:id')
  @ApiOperation({ summary: 'Get event stream by ID' })
  @ApiResponse({ status: 200, description: 'Event stream details' })
  async getEventStream(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.findEventStream(id, user.organizationId);
  }

  @Put('streams/:id')
  @ApiOperation({ summary: 'Update event stream' })
  @ApiResponse({ status: 200, description: 'Event stream updated' })
  async updateEventStream(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: Partial<EventStream>,
  ) {
    return this.service.updateEventStream(id, user.organizationId, data);
  }

  @Delete('streams/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete (archive) event stream' })
  @ApiResponse({ status: 204, description: 'Event stream archived' })
  async deleteEventStream(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.deleteEventStream(id, user.organizationId);
  }

  // ============================================================
  // Event Schemas Endpoints
  // ============================================================

  @Post('schemas')
  @ApiOperation({ summary: 'Create a new event schema' })
  @ApiResponse({ status: 201, description: 'Event schema created' })
  async createEventSchema(
    @CurrentUser() user: User,
    @Body() data: Partial<EventSchema>,
  ) {
    return this.service.createEventSchema(user.organizationId, user.id, data);
  }

  @Get('schemas')
  @ApiOperation({ summary: 'List event schemas' })
  @ApiResponse({ status: 200, description: 'List of event schemas' })
  async listEventSchemas(
    @CurrentUser() user: User,
    @Query('streamId') streamId?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.service.listEventSchemas(user.organizationId, { streamId, page, limit });
  }

  @Get('schemas/:id')
  @ApiOperation({ summary: 'Get event schema by ID' })
  @ApiResponse({ status: 200, description: 'Event schema details' })
  async getEventSchema(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.findEventSchema(id, user.organizationId);
  }

  // ============================================================
  // Stream Processors Endpoints
  // ============================================================

  @Post('processors')
  @ApiOperation({ summary: 'Create a new stream processor' })
  @ApiResponse({ status: 201, description: 'Stream processor created' })
  async createStreamProcessor(
    @CurrentUser() user: User,
    @Body() data: Partial<StreamProcessor>,
  ) {
    return this.service.createStreamProcessor(user.organizationId, user.id, data);
  }

  @Get('processors')
  @ApiOperation({ summary: 'List stream processors' })
  @ApiResponse({ status: 200, description: 'List of stream processors' })
  async listStreamProcessors(
    @CurrentUser() user: User,
    @Query('streamId') streamId?: string,
    @Query('status') status?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.service.listStreamProcessors(user.organizationId, { streamId, status, page, limit });
  }

  @Get('processors/:id')
  @ApiOperation({ summary: 'Get stream processor by ID' })
  @ApiResponse({ status: 200, description: 'Stream processor details' })
  async getStreamProcessor(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.findStreamProcessor(id, user.organizationId);
  }

  // ============================================================
  // Consumer Groups Endpoints
  // ============================================================

  @Post('consumer-groups')
  @ApiOperation({ summary: 'Create a new consumer group' })
  @ApiResponse({ status: 201, description: 'Consumer group created' })
  async createConsumerGroup(
    @CurrentUser() user: User,
    @Body() data: Partial<ConsumerGroup>,
  ) {
    return this.service.createConsumerGroup(user.organizationId, user.id, data);
  }

  @Get('consumer-groups')
  @ApiOperation({ summary: 'List consumer groups' })
  @ApiResponse({ status: 200, description: 'List of consumer groups' })
  async listConsumerGroups(
    @CurrentUser() user: User,
    @Query('streamId') streamId?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.service.listConsumerGroups(user.organizationId, { streamId, page, limit });
  }

  @Get('consumer-groups/:id')
  @ApiOperation({ summary: 'Get consumer group by ID' })
  @ApiResponse({ status: 200, description: 'Consumer group details' })
  async getConsumerGroup(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.findConsumerGroup(id, user.organizationId);
  }

  // ============================================================
  // Dead Letter Queue Endpoints
  // ============================================================

  @Get('dead-letters')
  @ApiOperation({ summary: 'List dead letter queue entries' })
  @ApiResponse({ status: 200, description: 'List of dead letters' })
  async listDeadLetters(
    @CurrentUser() user: User,
    @Query('streamId') streamId?: string,
    @Query('processorId') processorId?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.service.listDeadLetterQueue(user.organizationId, { streamId, processorId, page, limit });
  }

  @Post('dead-letters/:id/retry')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Retry a dead letter entry' })
  @ApiResponse({ status: 200, description: 'Dead letter queued for retry' })
  async retryDeadLetter(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.retryDeadLetter(id, user.organizationId);
  }

  // ============================================================
  // Event Replay Endpoints
  // ============================================================

  @Post('replays')
  @ApiOperation({ summary: 'Create a new event replay' })
  @ApiResponse({ status: 201, description: 'Event replay created' })
  async createEventReplay(
    @CurrentUser() user: User,
    @Body() data: Partial<EventReplay>,
  ) {
    return this.service.createEventReplay(user.organizationId, user.id, data);
  }

  @Get('replays/:id')
  @ApiOperation({ summary: 'Get event replay by ID' })
  @ApiResponse({ status: 200, description: 'Event replay details' })
  async getEventReplay(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.findEventReplay(id, user.organizationId);
  }
}