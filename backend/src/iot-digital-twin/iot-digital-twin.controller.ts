import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';

import { IoTDigitalTwinService } from './iot-digital-twin.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';

const viewers = [
  Role.SUPER_ADMIN,
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.VIEWER,
];

const operators = [
  Role.SUPER_ADMIN,
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
];

@Controller('api/v1/private/iot-digital-twin')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class IoTDigitalTwinController {
  constructor(private readonly iot: IoTDigitalTwinService) {}

  @Get('summary')
  @Roles(...viewers)
  summary(@Req() req: any) {
    return this.iot.summary(req.user.organization_id);
  }

  // ------------------------------------------------------------------- devices
  @Get('devices')
  @Roles(...viewers)
  listDevices(@Req() req: any, @Query() query: any) {
    return this.iot.listDevices(req.user.organization_id, query);
  }

  @Post('devices')
  @Roles(...operators)
  registerDevice(@Req() req: any, @Body() body: any) {
    return this.iot.registerDevice(req.user.organization_id, req.user.id, body);
  }

  @Get('devices/:id')
  @Roles(...viewers)
  getDevice(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.iot.getDevice(req.user.organization_id, id);
  }

  @Patch('devices/:id')
  @Roles(...operators)
  updateDevice(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.iot.updateDevice(req.user.organization_id, req.user.id, id, body);
  }

  // ----------------------------------------------------------------- telemetry
  @Post('telemetry')
  @Roles(...operators)
  ingestTelemetry(@Req() req: any, @Body() body: { readings: any[] }) {
    return this.iot.ingestTelemetry(
      req.user.organization_id,
      req.user.id,
      body?.readings || [],
    );
  }

  @Get('telemetry')
  @Roles(...viewers)
  listTelemetry(@Req() req: any, @Query() query: any) {
    return this.iot.listTelemetry(req.user.organization_id, query);
  }

  @Get('telemetry/stats')
  @Roles(...viewers)
  telemetryStats(@Req() req: any, @Query() query: any) {
    return this.iot.telemetryStats(req.user.organization_id, query.device_id, query.since);
  }

  // -------------------------------------------------------------------- alerts
  @Get('alerts')
  @Roles(...viewers)
  listAlerts(@Req() req: any, @Query() query: any) {
    return this.iot.listAlerts(req.user.organization_id, query);
  }

  @Post('alerts')
  @Roles(...operators)
  createAlert(@Req() req: any, @Body() body: any) {
    return this.iot.createAlert(req.user.organization_id, req.user.id, body);
  }

  @Put('alerts/:id/acknowledge')
  @Roles(...operators)
  acknowledgeAlert(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.iot.acknowledgeAlert(req.user.organization_id, req.user.id, id);
  }

  @Put('alerts/:id/resolve')
  @Roles(...operators)
  resolveAlert(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { resolution_notes?: string },
  ) {
    return this.iot.resolveAlert(
      req.user.organization_id,
      req.user.id,
      id,
      body?.resolution_notes,
    );
  }

  // ------------------------------------------------------------------ commands
  @Get('commands')
  @Roles(...viewers)
  listCommands(@Req() req: any, @Query() query: any) {
    return this.iot.listCommands(req.user.organization_id, query);
  }

  @Post('commands')
  @Roles(...operators)
  issueCommand(@Req() req: any, @Body() body: any) {
    return this.iot.issueCommand(req.user.organization_id, req.user.id, body);
  }

  @Put('commands/:id/status')
  @Roles(...operators)
  updateCommandStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status: 'sent' | 'executed' | 'failed' | 'cancelled' },
  ) {
    return this.iot.updateCommandStatus(req.user.organization_id, id, body.status);
  }

  // --------------------------------------------------------------------- twins
  @Get('twins')
  @Roles(...viewers)
  listTwins(@Req() req: any, @Query() query: any) {
    return this.iot.listTwins(req.user.organization_id, query);
  }

  @Post('twins')
  @Roles(...operators)
  createTwin(@Req() req: any, @Body() body: any) {
    return this.iot.createTwin(req.user.organization_id, req.user.id, body);
  }

  @Patch('twins/:id')
  @Roles(...operators)
  updateTwin(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.iot.updateTwin(req.user.organization_id, id, body);
  }

  @Post('twins/from-template/:templateId')
  @Roles(...operators)
  instantiateFromTemplate(
    @Req() req: any,
    @Param('templateId', ParseUUIDPipe) templateId: string,
    @Body() body: any,
  ) {
    return this.iot.instantiateTwinFromTemplate(
      req.user.organization_id,
      req.user.id,
      templateId,
      body || {},
    );
  }

  @Get('twin-templates')
  @Roles(...viewers)
  listTwinTemplates(@Req() req: any, @Query() query: any) {
    return this.iot.listTwinTemplates(req.user.organization_id, query);
  }

  @Post('twin-templates')
  @Roles(...operators)
  createTwinTemplate(@Req() req: any, @Body() body: any) {
    return this.iot.createTwinTemplate(req.user.organization_id, req.user.id, body);
  }

  // -------------------------------------------------------------- edge modules
  @Get('edge-modules')
  @Roles(...viewers)
  listEdgeModules(@Req() req: any, @Query() query: any) {
    return this.iot.listEdgeModules(req.user.organization_id, query);
  }

  @Post('edge-modules')
  @Roles(...operators)
  deployEdgeModule(@Req() req: any, @Body() body: any) {
    return this.iot.deployEdgeModule(req.user.organization_id, req.user.id, body);
  }

  @Put('edge-modules/:id/heartbeat')
  @Roles(...operators)
  heartbeat(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { reported: Record<string, any> },
  ) {
    return this.iot.reportEdgeModuleHeartbeat(
      req.user.organization_id,
      id,
      body?.reported || {},
    );
  }

  // ------------------------------------------------------------ analytics jobs
  @Get('analytics-jobs')
  @Roles(...viewers)
  listAnalyticsJobs(@Req() req: any, @Query() query: any) {
    return this.iot.listAnalyticsJobs(req.user.organization_id, query);
  }

  @Post('analytics-jobs')
  @Roles(...operators)
  createAnalyticsJob(@Req() req: any, @Body() body: any) {
    return this.iot.createAnalyticsJob(req.user.organization_id, req.user.id, body);
  }

  @Put('analytics-jobs/:id/run')
  @Roles(...operators)
  runAnalyticsJob(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.iot.runAnalyticsJob(req.user.organization_id, req.user.id, id);
  }

  // -------------------------------------------------------------------- fleets
  @Get('fleets')
  @Roles(...viewers)
  listFleets(@Req() req: any, @Query() query: any) {
    return this.iot.listFleets(req.user.organization_id, query);
  }

  @Post('fleets')
  @Roles(...operators)
  createFleet(@Req() req: any, @Body() body: any) {
    return this.iot.createFleet(req.user.organization_id, req.user.id, body);
  }
}