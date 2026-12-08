import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';

import { EventSourcingService } from './event-sourcing.service';
import type {
  AppendEventDto,
  StreamEventsQuery,
  SnapshotDto,
  RebuildProjectionDto,
  ReplayEventsDto,
} from './event-sourcing.service';
import type { TemporalQuery } from './event-sourcing-enums';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../iam/entities/user.entity';

@ApiTags('Event Sourcing')
@Controller('api/v1/private/event-sourcing')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class EventSourcingController {
  constructor(private readonly service: EventSourcingService) {}

  @Post('events')
  @Roles('owner', 'admin', 'operations_manager')
  @ApiResponse({ status: 201 })
  async appendEvent(@CurrentUser() user: User, @Body() dto: AppendEventDto) {
    return this.service.appendEvent(user.organization_id, dto, user.id);
  }

  @Get('streams/:stream_id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiResponse({ status: 200 })
  @ApiQuery({ name: 'event_type', required: false })
  @ApiQuery({ name: 'from_version', required: false, type: Number })
  @ApiQuery({ name: 'to_version', required: false, type: Number })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getStream(
    @CurrentUser() user: User,
    @Param('stream_id') stream_id: string,
    @Query() query: StreamEventsQuery,
  ) {
    return this.service.getStream(user.organization_id, { ...query, stream_id });
  }

  @Get('streams/:stream_id/reconstruct')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiResponse({ status: 200 })
  @ApiQuery({ name: 'as_of', required: false, type: Date })
  async reconstructState(
    @CurrentUser() user: User,
    @Param('stream_id') stream_id: string,
    @Query('as_of') as_of?: string,
  ) {
    return this.service.reconstructState(user.organization_id, stream_id, as_of ? new Date(as_of) : undefined);
  }

  @Post('snapshots')
  @Roles('owner', 'admin')
  @ApiResponse({ status: 201 })
  async createSnapshot(@CurrentUser() user: User, @Body() dto: SnapshotDto) {
    return this.service.createSnapshot(user.organization_id, dto, user.id);
  }

  @Get('snapshots')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiResponse({ status: 200 })
  async listSnapshots(@CurrentUser() user: User, @Query('stream_id') stream_id?: string) {
    return this.service.listSnapshots(user.organization_id, stream_id);
  }

  @Post('projections')
  @Roles('owner', 'admin')
  @ApiResponse({ status: 201 })
  async registerProjection(@CurrentUser() user: User, @Body() body: any) {
    return this.service.registerProjection(user.organization_id, body);
  }

  @Get('projections')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiResponse({ status: 200 })
  async listProjections(@CurrentUser() user: User) {
    return this.service.listProjections(user.organization_id);
  }

  @Post('projections/:key/rebuild')
  @Roles('owner', 'admin')
  @ApiResponse({ status: 200 })
  async rebuildProjection(
    @CurrentUser() user: User,
    @Param('key') key: string,
    @Body() body: { from_version?: number },
  ) {
    return this.service.rebuildProjection(user.organization_id, { projection_key: key, ...body }, user.id);
  }

  @Post('replays')
  @Roles('owner', 'admin')
  @ApiResponse({ status: 201 })
  async createReplay(@CurrentUser() user: User, @Body() dto: ReplayEventsDto) {
    return this.service.createReplay(user.organization_id, dto, user.id);
  }

  @Get('replays')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiResponse({ status: 200 })
  async listReplays(@CurrentUser() user: User) {
    return this.service.listReplays(user.organization_id);
  }

  @Post('replays/:id/execute')
  @Roles('owner', 'admin')
  @ApiResponse({ status: 200 })
  async executeReplay(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.executeReplay(id, user.organization_id, user.id);
  }

  @Get('temporal')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiResponse({ status: 200 })
  @ApiQuery({ name: 'stream_id', required: false })
  @ApiQuery({ name: 'event_type', required: false })
  @ApiQuery({ name: 'as_of', required: false, type: Date })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async temporalQuery(@CurrentUser() user: User, @Query() query: TemporalQuery) {
    return this.service.temporalQuery(user.organization_id, query);
  }

  @Get('summary')
  @Roles('owner', 'admin', 'member', 'viewer', 'executive')
  @ApiResponse({ status: 200 })
  async summary(@CurrentUser() user: User) {
    return this.service.getSummary(user.organization_id);
  }
}
