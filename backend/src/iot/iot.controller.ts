import {
  BadRequestException,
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

import { Role } from '../auth/dto/login.dto';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';

import { IotService } from './iot.service';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.PRODUCT_DESIGNER,
  Role.VIEWER,
];

const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
];

/** Tenant-scoped IoT device, telemetry, rule, alert and command APIs. */
@Controller('api/v1/private/iot')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class IotController {
  constructor(private readonly iot: IotService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.iot.summary(req.user.organization_id);
  }

  @Get('devices')
  @Roles(...READ_ROLES)
  listDevices(@Req() req: any, @Query() query: any) {
    return this.iot.listDevices(req.user.organization_id, query);
  }

  @Post('devices')
  @Roles(...WRITE_ROLES)
  registerDevice(@Req() req: any, @Body() body: any) {
    return this.iot.registerDevice(req.user, body);
  }

  @Get('devices/:id')
  @Roles(...READ_ROLES)
  getDevice(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.iot.getDevice(req.user.organization_id, id);
  }

  @Patch('devices/:id')
  @Roles(...WRITE_ROLES)
  updateDevice(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.iot.updateDevice(req.user, id, body);
  }

  @Get('devices/:id/health')
  @Roles(...READ_ROLES)
  deviceHealth(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.iot.deviceHealth(req.user.organization_id, id);
  }

  @Post('devices/:id/telemetry')
  @Roles(...WRITE_ROLES)
  ingest(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.iot.ingestTelemetry(req.user, { ...body, device_id: id });
  }

  @Get('devices/:id/telemetry')
  @Roles(...READ_ROLES)
  listTelemetry(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: any,
  ) {
    return this.iot.listTelemetry(req.user.organization_id, id, query);
  }

  @Get('devices/:id/analytics')
  @Roles(...READ_ROLES)
  analytics(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('limit') limit?: string,
  ) {
    return this.iot.telemetryAnalytics(req.user.organization_id, id, Number(limit) || 500);
  }

  @Post('devices/:id/commands')
  @Roles(...WRITE_ROLES)
  sendCommand(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.iot.sendCommand(req.user, id, body);
  }

  @Get('commands')
  @Roles(...READ_ROLES)
  listCommands(@Req() req: any, @Query() query: any) {
    return this.iot.listCommands(req.user.organization_id, query);
  }

  @Patch('commands/:id')
  @Roles(...WRITE_ROLES)
  updateCommand(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.iot.updateCommand(req.user, id, body);
  }

  @Get('rules')
  @Roles(...READ_ROLES)
  listRules(@Req() req: any, @Query() query: any) {
    return this.iot.listRules(req.user.organization_id, query);
  }

  @Post('rules')
  @Roles(...WRITE_ROLES)
  createRule(@Req() req: any, @Body() body: any) {
    return this.iot.createRule(req.user, body);
  }

  @Patch('rules/:id/toggle')
  @Roles(...WRITE_ROLES)
  toggleRule(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.iot.toggleRule(req.user, id, Boolean(body?.is_active));
  }

  @Get('alerts')
  @Roles(...READ_ROLES)
  listAlerts(@Req() req: any, @Query() query: any) {
    return this.iot.listAlerts(req.user.organization_id, query);
  }

  @Patch('alerts/:id/:action')
  @Roles(...WRITE_ROLES)
  updateAlert(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('action') action: 'acknowledge' | 'resolve' | 'suppress',
  ) {
    if (!['acknowledge', 'resolve', 'suppress'].includes(action)) {
      throw new BadRequestException('Unsupported alert action');
    }
    return this.iot.updateAlert(req.user, id, action);
  }
}
