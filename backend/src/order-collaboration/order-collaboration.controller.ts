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
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { CollaborationActor, OrderCollaborationService } from './order-collaboration.service';
import type { AppointmentStatus } from './entities';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.VIEWER,
];
const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
];

@Controller('api/v1/private/order-collaboration')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class OrderCollaborationController {
  constructor(private readonly service: OrderCollaborationService) {}

  private actor(req: any): CollaborationActor {
    return {
      id: req.user.id || req.user.sub,
      organization_id: req.user.organization_id,
    };
  }

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.service.summary(req.user.organization_id);
  }

  @Get('acknowledgements')
  @Roles(...READ_ROLES)
  acknowledgements(@Req() req: any) {
    return this.service.listAcknowledgements(req.user.organization_id);
  }

  @Get('acknowledgements/:id')
  @Roles(...READ_ROLES)
  acknowledgement(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getAcknowledgement(req.user.organization_id, id);
  }

  @Post('acknowledgements')
  @Roles(...WRITE_ROLES)
  createAcknowledgement(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createAcknowledgement(this.actor(req), body || {});
  }

  @Post('acknowledgements/:id/confirm')
  @Roles(...WRITE_ROLES)
  confirmAcknowledgement(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.confirmAcknowledgement(this.actor(req), id, body || {});
  }

  @Post('acknowledgements/:id/reject')
  @Roles(...WRITE_ROLES)
  rejectAcknowledgement(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.rejectAcknowledgement(this.actor(req), id, body || {});
  }

  @Get('asns')
  @Roles(...READ_ROLES)
  asns(@Req() req: any) {
    return this.service.listAsns(req.user.organization_id);
  }

  @Get('asns/:id')
  @Roles(...READ_ROLES)
  asn(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getAsn(req.user.organization_id, id);
  }

  @Post('asns')
  @Roles(...WRITE_ROLES)
  createAsn(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createAsn(this.actor(req), body || {});
  }

  @Post('asns/:id/status')
  @Roles(...WRITE_ROLES)
  asnStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status?: 'sent' | 'received' | 'cancelled' },
  ) {
    return this.service.setAsnStatus(this.actor(req), id, body?.status as any);
  }

  @Get('appointments')
  @Roles(...READ_ROLES)
  appointments(@Req() req: any, @Query('asn_id') asnId?: string) {
    return this.service.listAppointments(req.user.organization_id, asnId);
  }

  @Post('appointments')
  @Roles(...WRITE_ROLES)
  scheduleDelivery(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.scheduleDelivery(this.actor(req), body?.asn_id as string, body || {});
  }

  @Post('appointments/:id/status')
  @Roles(...WRITE_ROLES)
  appointmentStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status?: AppointmentStatus; checked_in_at?: string },
  ) {
    return this.service.transitionAppointment(
      this.actor(req),
      id,
      body?.status as AppointmentStatus,
      body || {},
    );
  }

  @Get('events')
  @Roles(...READ_ROLES)
  events(
    @Req() req: any,
    @Query('entity_type') entityType?: string,
    @Query('entity_id') entityId?: string,
  ) {
    return this.service.listEvents(req.user.organization_id, entityType, entityId);
  }
}
