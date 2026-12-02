import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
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
import { LotActor, LotTraceabilityService } from './lot-traceability.service';
import type {
  LotAlertStatus,
  LotMovementType,
  LotStatus,
  SerialStatus,
} from './entities';

const READ_ROLES = [
  Role.OWNER, Role.WORKSPACE_OWNER, Role.SUPER_ADMIN, Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER, Role.APPROVER, Role.VIEWER,
];
const WRITE_ROLES = [
  Role.OWNER, Role.WORKSPACE_OWNER, Role.SUPER_ADMIN, Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER, Role.APPROVER,
];

@Controller('api/v1/private/lots')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class LotTraceabilityController {
  constructor(private readonly service: LotTraceabilityService) {}

  private actor(req: any): LotActor {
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

  @Get('lots')
  @Roles(...READ_ROLES)
  lots(
    @Req() req: any,
    @Query('status') status?: LotStatus,
    @Query('sku') sku?: string,
    @Query('expiring_within') expiringWithin?: string,
  ) {
    return this.service.listLots(req.user.organization_id, {
      status,
      sku,
      expiringWithin: expiringWithin ? Number(expiringWithin) : undefined,
    });
  }

  @Get('lots/:id')
  @Roles(...READ_ROLES)
  lot(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getLot(req.user.organization_id, id);
  }

  @Post('lots')
  @Roles(...WRITE_ROLES)
  createLot(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createLot(this.actor(req), body || {});
  }

  @Patch('lots/:id')
  @Roles(...WRITE_ROLES)
  updateLot(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.updateLot(this.actor(req), id, body || {});
  }

  @Post('lots/:id/transition')
  @Roles(...WRITE_ROLES)
  transition(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status: LotStatus; note?: string },
  ) {
    return this.service.transitionLot(this.actor(req), id, body?.status, body || {});
  }

  @Post('lots/:id/quality')
  @Roles(...WRITE_ROLES)
  quality(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.setQuality(this.actor(req), id, body || {});
  }

  @Post('lots/:id/move')
  @Roles(...WRITE_ROLES)
  move(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.move(this.actor(req), id, body || {});
  }

  @Post('fefo/proposal')
  @Roles(...READ_ROLES)
  fefo(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.fefoProposal(req.user.organization_id, body || {});
  }

  @Get('movements')
  @Roles(...READ_ROLES)
  movements(
    @Req() req: any,
    @Query('lot_id') lotId?: string,
    @Query('movement_type') type?: LotMovementType,
  ) {
    return this.service.listMovements(req.user.organization_id, lotId, type);
  }

  @Get('lots/:id/movements')
  @Roles(...READ_ROLES)
  lotMovements(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.listMovements(req.user.organization_id, id);
  }

  @Get('links')
  @Roles(...READ_ROLES)
  links(@Req() req: any) {
    return this.service.listLinks(req.user.organization_id);
  }

  @Post('links')
  @Roles(...WRITE_ROLES)
  createLink(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createLink(this.actor(req), body || {});
  }

  @Get('lots/:id/trace/:direction')
  @Roles(...READ_ROLES)
  trace(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('direction') direction: 'forward' | 'backward',
  ) {
    return this.service.traceLot(
      req.user.organization_id,
      id,
      direction === 'backward' ? 'backward' : 'forward',
    );
  }

  @Get('lots/:id/recall-preview')
  @Roles(...READ_ROLES)
  recallPreview(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.recallPreview(req.user.organization_id, id);
  }

  @Get('serials')
  @Roles(...READ_ROLES)
  serials(
    @Req() req: any,
    @Query('lot_id') lotId?: string,
    @Query('status') status?: SerialStatus,
  ) {
    return this.service.listSerials(req.user.organization_id, lotId, status);
  }

  @Post('serials')
  @Roles(...WRITE_ROLES)
  registerSerial(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.registerSerial(this.actor(req), body || {});
  }

  @Patch('serials/:id/status')
  @Roles(...WRITE_ROLES)
  serialStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.updateSerialStatus(this.actor(req), id, body || {});
  }

  @Get('alerts')
  @Roles(...READ_ROLES)
  alerts(
    @Req() req: any,
    @Query('lot_id') lotId?: string,
    @Query('status') status?: LotAlertStatus,
  ) {
    return this.service.listAlerts(req.user.organization_id, { lotId, status });
  }

  @Post('alerts/generate')
  @Roles(...WRITE_ROLES)
  generateAlerts(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.generateAlerts(this.actor(req), body || {});
  }

  @Post('alerts/:id/status')
  @Roles(...WRITE_ROLES)
  alertStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.transitionAlert(this.actor(req), id, body || {});
  }
}
