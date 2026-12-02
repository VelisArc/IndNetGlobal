import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Query,
  Param,
  UseGuards,
  ParseUUIDPipe,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { IotEdgeComputingService } from './iot-edge-computing.service';

@ApiTags('iot-edge-computing')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/private/iot-edge-computing')
export class IotEdgeComputingController {
  constructor(private readonly iot: IotEdgeComputingService) {}

  // ------------------------------------------------------------ Edge Devices

  @Post('devices')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Create an edge device' })
  createDevice(@Req() req: any, @Body() dto: any) {
    return this.iot.createDevice(req.user.organization_id, dto, req.user.id);
  }

  @Get('devices')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.PROCUREMENT_MANAGER, Role.VIEWER)
  @ApiOperation({ summary: 'List edge devices' })
  listDevices(@Req() req: any, @Query() query: any) {
    return this.iot.listDevices(req.user.organization_id, query);
  }

  @Get('devices/:id')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.PROCUREMENT_MANAGER, Role.VIEWER)
  @ApiOperation({ summary: 'Get an edge device' })
  getDevice(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.iot.getDevice(req.user.organization_id, id);
  }

  @Patch('devices/:id')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Update an edge device' })
  updateDevice(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: any,
  ) {
    return this.iot.updateDevice(req.user.organization_id, id, dto, req.user.id);
  }

  @Delete('devices/:id')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER)
  @ApiOperation({ summary: 'Delete an edge device' })
  deleteDevice(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.iot.deleteDevice(req.user.organization_id, id, req.user.id);
  }

  @Post('devices/heartbeat')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.PROCUREMENT_MANAGER, Role.VIEWER)
  @ApiOperation({ summary: 'Record device heartbeat' })
  heartbeat(@Req() req: any, @Body() dto: { device_id: string; metadata?: Record<string, unknown> }) {
    return this.iot.heartbeat(req.user.organization_id, dto.device_id, dto.metadata);
  }

  @Get('devices/summary')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.PROCUREMENT_MANAGER, Role.VIEWER)
  @ApiOperation({ summary: 'Get device summary' })
  getDeviceSummary(@Req() req: any) {
    return this.iot.getDeviceSummary(req.user.organization_id);
  }

  // ------------------------------------------------------------ Edge Deployments

  @Post('deployments')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Create an edge deployment' })
  createDeployment(@Req() req: any, @Body() dto: any) {
    return this.iot.createDeployment(req.user.organization_id, dto, req.user.id);
  }

  @Get('deployments')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.PROCUREMENT_MANAGER, Role.VIEWER)
  @ApiOperation({ summary: 'List edge deployments' })
  listDeployments(@Req() req: any, @Query() query: any) {
    return this.iot.listDeployments(req.user.organization_id, query);
  }

  @Get('deployments/summary')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.PROCUREMENT_MANAGER, Role.VIEWER)
  @ApiOperation({ summary: 'Get deployment summary' })
  getDeploymentSummary(@Req() req: any) {
    return this.iot.getDeploymentSummary(req.user.organization_id);
  }

  @Patch('deployments/:id/cancel')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Cancel an edge deployment' })
  cancelDeployment(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.iot.cancelDeployment(req.user.organization_id, id, req.user.id);
  }

  // ------------------------------------------------------------ Edge Telemetry

  @Post('telemetry')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.PROCUREMENT_MANAGER, Role.VIEWER)
  @ApiOperation({ summary: 'Record edge telemetry' })
  recordTelemetry(@Req() req: any, @Body() dto: any) {
    return this.iot.recordTelemetry(req.user.organization_id, dto, req.user.id);
  }

  @Get('telemetry')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.PROCUREMENT_MANAGER, Role.VIEWER)
  @ApiOperation({ summary: 'List edge telemetry' })
  listTelemetry(@Req() req: any, @Query() query: any) {
    return this.iot.listTelemetry(req.user.organization_id, query);
  }

  // ------------------------------------------------------------ Edge Commands

  @Post('commands')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Create an edge command' })
  createCommand(@Req() req: any, @Body() dto: any) {
    return this.iot.createCommand(req.user.organization_id, dto, req.user.id);
  }

  @Get('commands')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.PROCUREMENT_MANAGER, Role.VIEWER)
  @ApiOperation({ summary: 'List edge commands' })
  listCommands(@Req() req: any, @Query() query: any) {
    return this.iot.listCommands(req.user.organization_id, query);
  }

  @Get('commands/summary')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.PROCUREMENT_MANAGER, Role.VIEWER)
  @ApiOperation({ summary: 'Get command summary' })
  getCommandSummary(@Req() req: any) {
    return this.iot.getCommandSummary(req.user.organization_id);
  }

  @Patch('commands/:id/cancel')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Cancel an edge command' })
  cancelCommand(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.iot.cancelCommand(req.user.organization_id, id, req.user.id);
  }

  // ------------------------------------------------------------ Edge Alerts

  @Post('alerts')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.PROCUREMENT_MANAGER, Role.VIEWER)
  @ApiOperation({ summary: 'Create an edge alert' })
  createAlert(@Req() req: any, @Body() dto: any) {
    return this.iot.createAlert(req.user.organization_id, dto, req.user.id);
  }

  @Get('alerts')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.PROCUREMENT_MANAGER, Role.VIEWER)
  @ApiOperation({ summary: 'List edge alerts' })
  listAlerts(@Req() req: any, @Query() query: any) {
    return this.iot.listAlerts(req.user.organization_id, query);
  }

  @Get('alerts/summary')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.PROCUREMENT_MANAGER, Role.VIEWER)
  @ApiOperation({ summary: 'Get alert summary' })
  getAlertSummary(@Req() req: any) {
    return this.iot.getAlertSummary(req.user.organization_id);
  }

  @Patch('alerts/:id/acknowledge')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Acknowledge an edge alert' })
  acknowledgeAlert(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.iot.acknowledgeAlert(req.user.organization_id, id, req.user.id);
  }

  @Patch('alerts/:id/resolve')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Resolve an edge alert' })
  resolveAlert(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { notes?: string },
  ) {
    return this.iot.resolveAlert(req.user.organization_id, id, body.notes, req.user.id);
  }
}
