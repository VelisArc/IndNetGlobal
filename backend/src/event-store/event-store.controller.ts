import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { EventStoreService } from './event-store.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';

@Controller('api/v1/private/event-store')
@UseGuards(JwtAuthGuard, RolesGuard)
export class EventStoreController {
  constructor(private readonly service: EventStoreService) {}

  // ==================== EVENTS ====================

  @Roles(Role.ADMIN, Role.MANAGER, Role.USER)
  @Post('events')
  appendEvent(@Body() body: any, @Req() req: any) {
    return this.service.appendEvent(
      req.user.organization_id,
      req.user.id,
      body,
    );
  }

  @Roles(Role.ADMIN, Role.MANAGER, Role.USER)
  @Get('events')
  getEvents(@Query() query: any, @Req() req: any) {
    return this.service.getEvents(req.user.organization_id, query);
  }

  @Roles(Role.ADMIN, Role.MANAGER, Role.USER)
  @Get('events/:id')
  getEvent(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getEvent(req.user.organization_id, id);
  }

  @Roles(Role.ADMIN, Role.MANAGER, Role.USER)
  @Get('streams/:aggregateType/:aggregateId')
  getStream(
    @Req() req: any,
    @Param('aggregateType') aggregateType: string,
    @Param('aggregateId') aggregateId: string,
  ) {
    return this.service.getStream(
      req.user.organization_id,
      aggregateType,
      aggregateId,
    );
  }

  // ==================== SNAPSHOTS ====================

  @Roles(Role.ADMIN, Role.MANAGER, Role.USER)
  @Get('snapshots')
  listSnapshots(
    @Req() req: any,
    @Query('aggregate_type') aggregateType?: string,
    @Query('aggregate_id') aggregateId?: string,
    @Query('limit') limit?: string,
  ) {
    return this.service.listSnapshots(req.user.organization_id, {
      aggregate_type: aggregateType,
      aggregate_id: aggregateId,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Roles(Role.ADMIN, Role.MANAGER)
  @Post('snapshots')
  createSnapshot(@Body() body: any, @Req() req: any) {
    return this.service.createSnapshot(
      req.user.organization_id,
      req.user.id,
      body,
    );
  }

  @Roles(Role.ADMIN, Role.MANAGER, Role.USER)
  @Get('snapshots/:aggregateType/:aggregateId')
  getLatestSnapshot(
    @Req() req: any,
    @Param('aggregateType') aggregateType: string,
    @Param('aggregateId') aggregateId: string,
  ) {
    return this.service.getLatestSnapshot(
      req.user.organization_id,
      aggregateType,
      aggregateId,
    );
  }

  // ==================== PROJECTIONS ====================

  @Roles(Role.ADMIN, Role.MANAGER)
  @Post('projections')
  createProjection(@Body() body: any, @Req() req: any) {
    return this.service.createProjection(req.user.organization_id, body);
  }

  @Roles(Role.ADMIN, Role.MANAGER, Role.USER)
  @Get('projections')
  listProjections(@Req() req: any) {
    return this.service.listProjections(req.user.organization_id);
  }

  @Roles(Role.ADMIN, Role.MANAGER, Role.USER)
  @Get('projections/:id')
  getProjection(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getProjection(req.user.organization_id, id);
  }

  @Roles(Role.ADMIN, Role.MANAGER)
  @Post('projections/rebuild')
  rebuildProjection(@Body() body: any, @Req() req: any) {
    return this.service.rebuildProjection(
      req.user.organization_id,
      req.user.id,
      body,
    );
  }

  // ==================== SUBSCRIPTIONS ====================

  @Roles(Role.ADMIN, Role.MANAGER)
  @Post('subscriptions')
  createSubscription(@Body() body: any, @Req() req: any) {
    return this.service.createSubscription(
      req.user.organization_id,
      req.user.id,
      body,
    );
  }

  @Roles(Role.ADMIN, Role.MANAGER, Role.USER)
  @Get('subscriptions')
  listSubscriptions(@Req() req: any) {
    return this.service.listSubscriptions(req.user.organization_id);
  }

  @Roles(Role.ADMIN, Role.MANAGER)
  @Post('subscriptions/:id/status')
  updateSubscriptionStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status: string },
  ) {
    return this.service.updateSubscriptionStatus(
      req.user.organization_id,
      id,
      req.user.id,
      body.status,
    );
  }

  // ==================== ANALYTICS ====================

  @Roles(Role.ADMIN, Role.MANAGER, Role.USER)
  @Get('analytics')
  getAnalytics(@Req() req: any) {
    return this.service.getAnalytics(req.user.organization_id);
  }
}
