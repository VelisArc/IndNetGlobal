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
import { IotMonitoringService } from './iot-monitoring.service';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.FINANCE_VIEWER,
  Role.PRODUCT_DESIGNER,
  Role.VIEWER,
];

const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
];

@Controller('api/v1/private/iot-monitoring')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class IotMonitoringController {
  constructor(private readonly iotService: IotMonitoringService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.iotService.getSummary(req.user.organization_id);
  }

  @Get('devices')
  @Roles(...READ_ROLES)
  listDevices(@Req() req: any) {
    return this.iotService.listDevices(req.user.organization_id);
  }

  @Post('devices')
  @Roles(...WRITE_ROLES)
  registerDevice(@Req() req: any, @Body() body: any) {
    return this.iotService.registerDevice(req.user, body);
  }

  @Get('devices/:id')
  @Roles(...READ_ROLES)
  deviceDetail(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.iotService.getDeviceDetail(req.user.organization_id, id);
  }

  @Post('devices/:id/status')
  @Roles(...WRITE_ROLES)
  updateDeviceStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status: any },
  ) {
    return this.iotService.updateDeviceStatus(req.user, id, body);
  }

  @Post('devices/:id/decommission')
  @Roles(...WRITE_ROLES)
  decommissionDevice(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.iotService.decommissionDevice(req.user, id);
  }

  @Post('readings')
  @Roles(...WRITE_ROLES)
  ingestReading(@Req() req: any, @Body() body: any) {
    return this.iotService.ingestReading(req.user, body);
  }

  @Post('readings/batch')
  @Roles(...WRITE_ROLES)
  ingestBatchReadings(@Req() req: any, @Body() body: any) {
    return this.iotService.ingestBatchReadings(req.user, body);
  }

  @Get('readings')
  @Roles(...READ_ROLES)
  listReadings(
    @Req() req: any,
    @Query('device_id') deviceId?: string,
    @Query('type') type?: string,
  ) {
    return this.iotService.listReadings(req.user.organization_id, deviceId, type);
  }

  @Get('alert-rules')
  @Roles(...READ_ROLES)
  listAlertRules(@Req() req: any) {
    return this.iotService.listAlertRules(req.user.organization_id);
  }

  @Post('alert-rules')
  @Roles(...WRITE_ROLES)
  createAlertRule(@Req() req: any, @Body() body: any) {
    return this.iotService.createAlertRule(req.user, body);
  }

  @Post('alert-rules/:id/toggle')
  @Roles(...WRITE_ROLES)
  toggleAlertRule(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { is_enabled: boolean },
  ) {
    return this.iotService.toggleAlertRule(req.user, id, body);
  }

  @Get('alerts')
  @Roles(...READ_ROLES)
  listAlerts(@Req() req: any, @Query('status') status?: string) {
    return this.iotService.listAlerts(req.user.organization_id, status);
  }

  @Post('alerts/:id/acknowledge')
  @Roles(...WRITE_ROLES)
  acknowledgeAlert(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.iotService.acknowledgeAlert(req.user, id);
  }

  @Post('alerts/:id/resolve')
  @Roles(...WRITE_ROLES)
  resolveAlert(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { resolution_note?: string },
  ) {
    return this.iotService.resolveAlert(req.user, id, body);
  }

  @Post('alerts/:id/suppress')
  @Roles(...WRITE_ROLES)
  suppressAlert(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.iotService.suppressAlert(req.user, id);
  }
}
