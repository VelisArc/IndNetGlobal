import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Param,
  Body,
  Query,
  HttpCode,
  HttpStatus,
  UseGuards,
  Req,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { IoTIntegrationService } from '../services/iot.service';
import {
  DeviceStatus,
  DeviceType,
  Protocol,
  AlertSeverity,
  FirmwareStatus,
  TelemetryAggregation,
} from '../entities/iot.entity';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../auth/guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../iam/entities/user.entity';

@ApiTags('IoT Integration')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/iot')
export class IoTController {
  constructor(private readonly iotService: IoTIntegrationService) {}

  // ============================================================
  // Device Management
  // ============================================================

  @Post('devices')
  @Roles('owner', 'admin', 'iot_admin')
  @ApiOperation({ summary: 'Register a new IoT device' })
  async registerDevice(
    @Body() dto: {
      name: string;
      serialNumber: string;
      macAddress?: string;
      deviceType: DeviceType;
      model?: string;
      manufacturer?: string;
      firmwareVersion?: string;
      hardwareVersion?: string;
      protocol: Protocol;
      connectionConfig?: any;
      deviceConfig?: any;
      gatewayId?: string;
      parentDeviceId?: string;
      siteId?: string;
      assetId?: string;
    },
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.iotService.registerDevice(dto, user.id, req.organizationId);
  }

  @Get('devices')
  @Roles('owner', 'admin', 'iot_admin', 'iot_viewer')
  @ApiOperation({ summary: 'List IoT devices' })
  @ApiQuery({ name: 'deviceType', required: false, enum: DeviceType })
  @ApiQuery({ name: 'status', required: false, enum: DeviceStatus })
  @ApiQuery({ name: 'gatewayId', required: false })
  @ApiQuery({ name: 'siteId', required: false })
  @ApiQuery({ name: 'assetId', required: false })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listDevices(
    @Query('deviceType') deviceType: DeviceType | undefined = undefined,
    @Query('status') status: DeviceStatus | undefined = undefined,
    @Query('gatewayId') gatewayId: string | undefined = undefined,
    @Query('siteId') siteId: string | undefined = undefined,
    @Query('assetId') assetId: string | undefined = undefined,
    @Query('search') search: string | undefined = undefined,
    @Query('page') page = 1,
    @Query('limit') limit = 50,
    @Req() req: any,
  ) {
    return this.iotService.listDevices(req.organizationId, { deviceType, status, gatewayId, siteId, assetId, search }, Number(page), Number(limit));
  }

  @Get('devices/:id')
  @Roles('owner', 'admin', 'iot_admin', 'iot_viewer')
  @ApiOperation({ summary: 'Get device details' })
  async getDevice(
    @Param('id') id: string,
    @Req() req: any,
  ) {
    return this.iotService.getDevice(req.organizationId, id);
  }

  @Put('devices/:id')
  @Roles('owner', 'admin', 'iot_admin')
  @ApiOperation({ summary: 'Update device' })
  async updateDevice(
    @Param('id') id: string,
    @Body() dto: {
      name?: string;
      model?: string;
      manufacturer?: string;
      firmwareVersion?: string;
      hardwareVersion?: string;
      connectionConfig?: any;
      deviceConfig?: any;
      gatewayId?: string;
      siteId?: string;
      assetId?: string;
      status?: DeviceStatus;
    },
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.iotService.updateDevice(req.organizationId, id, dto, user.id);
  }

  @Delete('devices/:id')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete device' })
  async deleteDevice(
    @Param('id') id: string,
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.iotService.deleteDevice(req.organizationId, id, user.id);
  }

  @Post('devices/bulk')
  @Roles('owner', 'admin', 'iot_admin')
  @ApiOperation({ summary: 'Bulk update devices' })
  async bulkUpdateDevices(
    @Body() dto: {
      deviceIds: string[];
      status?: DeviceStatus;
      siteId?: string;
      assetId?: string;
      deviceConfig?: any;
    },
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.iotService.bulkUpdateDevices(req.organizationId, dto.deviceIds, dto, user.id);
  }

  @Get('devices/:id/health')
  @Roles('owner', 'admin', 'iot_admin', 'iot_viewer')
  @ApiOperation({ summary: 'Get device health status' })
  async getDeviceHealth(
    @Param('id') id: string,
    @Req() req: any,
  ) {
    return this.iotService.getDeviceHealth(req.organizationId, id);
  }

  // ============================================================
  // Telemetry Ingestion
  // ============================================================

  @Post('devices/:id/telemetry')
  @Roles('owner', 'admin', 'iot_admin', 'iot_device')
  @ApiOperation({ summary: 'Ingest telemetry data' })
  async ingestTelemetry(
    @Param('id') id: string,
    @Body() dto: {
      metrics: Array<{
        metricName: string;
        value: number | string | boolean | Record<string, any>;
        unit?: string;
        timestamp?: string;
        tags?: Record<string, string>;
      }>;
    },
    @Req() req: any,
  ) {
    return this.iotService.ingestTelemetry(
      {
        deviceId: id,
        metrics: dto.metrics.map(m => ({
          ...m,
          timestamp: m.timestamp ? new Date(m.timestamp) : undefined,
        })),
      },
      req.organizationId,
    );
  }

  @Get('devices/:id/telemetry')
  @Roles('owner', 'admin', 'iot_admin', 'iot_viewer')
  @ApiOperation({ summary: 'Get device telemetry' })
  @ApiQuery({ name: 'metricName', required: false })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getTelemetry(
    @Param('id') id: string,
    @Query('metricName') metricName: string | undefined = undefined,
    @Query('startDate') startDate: string | undefined = undefined,
    @Query('endDate') endDate: string | undefined = undefined,
    @Query('limit') limit = 1000,
    @Req() req: any,
  ) {
    return this.iotService.getTelemetry(
      req.organizationId,
      id,
      metricName,
      startDate ? new Date(startDate) : undefined,
      endDate ? new Date(endDate) : undefined,
      Number(limit),
    );
  }

  @Get('devices/:id/telemetry/aggregates')
  @Roles('owner', 'admin', 'iot_admin', 'iot_viewer')
  @ApiOperation({ summary: 'Get telemetry aggregates' })
  @ApiQuery({ name: 'metricName', required: true })
  @ApiQuery({ name: 'aggregation', required: true, enum: TelemetryAggregation })
  @ApiQuery({ name: 'windowStart', required: true })
  @ApiQuery({ name: 'windowEnd', required: true })
  async getTelemetryAggregates(
    @Param('id') id: string,
    @Query('metricName') metricName: string,
    @Query('aggregation') aggregation: TelemetryAggregation,
    @Query('windowStart') windowStart: string,
    @Query('windowEnd') windowEnd: string,
    @Req() req: any,
  ) {
    return this.iotService.getTelemetryAggregates(
      req.organizationId,
      id,
      metricName,
      aggregation,
      new Date(windowStart),
      new Date(windowEnd),
    );
  }

  // ============================================================
  // Event Management
  // ============================================================

  @Post('devices/:id/events')
  @Roles('owner', 'admin', 'iot_admin', 'iot_device')
  @ApiOperation({ summary: 'Record device event' })
  async recordEvent(
    @Param('id') id: string,
    @Body() dto: {
      eventType: string;
      description?: string;
      payload?: Record<string, any>;
      severity?: 'info' | 'warning' | 'error' | 'critical';
      timestamp?: string;
    },
    @Req() req: any,
  ) {
    return this.iotService.recordEvent(
      {
        deviceId: id,
        eventType: dto.eventType,
        description: dto.description,
        payload: dto.payload,
        severity: dto.severity,
        timestamp: dto.timestamp ? new Date(dto.timestamp) : undefined,
      },
      req.organizationId,
    );
  }

  @Get('devices/:id/events')
  @Roles('owner', 'admin', 'iot_admin', 'iot_viewer')
  @ApiOperation({ summary: 'Get device events' })
  @ApiQuery({ name: 'eventType', required: false })
  @ApiQuery({ name: 'severity', required: false })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getEvents(
    @Param('id') id: string,
    @Query('eventType') eventType: string | undefined = undefined,
    @Query('severity') severity: string | undefined = undefined,
    @Query('startDate') startDate: string | undefined = undefined,
    @Query('endDate') endDate: string | undefined = undefined,
    @Query('limit') limit = 100,
    @Req() req: any,
  ) {
    return this.iotService.getEvents(
      req.organizationId,
      id,
      eventType,
      severity,
      startDate ? new Date(startDate) : undefined,
      endDate ? new Date(endDate) : undefined,
      Number(limit),
    );
  }

  @Post('events/:eventId/acknowledge')
  @Roles('owner', 'admin', 'iot_admin', 'iot_viewer')
  @ApiOperation({ summary: 'Acknowledge event' })
  async acknowledgeEvent(
    @Param('eventId') eventId: string,
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.iotService.acknowledgeEvent(req.organizationId, eventId, user.id);
  }

  // ============================================================
  // Alert Management
  // ============================================================

  @Post('alerts')
  @Roles('owner', 'admin', 'iot_admin')
  @ApiOperation({ summary: 'Create alert rule' })
  async createAlertRule(
    @Body() dto: {
      deviceId: string;
      alertType: string;
      title: string;
      message: string;
      severity: AlertSeverity;
      triggerCondition: {
        metric: string;
        operator: 'gt' | 'gte' | 'lt' | 'lte' | 'eq' | 'neq' | 'change';
        threshold: number;
        durationSeconds?: number;
        aggregation?: TelemetryAggregation;
      };
    },
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.iotService.createAlertRule(dto, user.id, req.organizationId);
  }

  @Get('alerts')
  @Roles('owner', 'admin', 'iot_admin', 'iot_viewer')
  @ApiOperation({ summary: 'List alerts' })
  @ApiQuery({ name: 'deviceId', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'severity', required: false, enum: AlertSeverity })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getAlerts(
    @Query('deviceId') deviceId: string | undefined = undefined,
    @Query('status') status: string | undefined = undefined,
    @Query('severity') severity: AlertSeverity | undefined = undefined,
    @Query('page') page = 1,
    @Query('limit') limit = 50,
    @Req() req: any,
  ) {
    return this.iotService.getAlerts(req.organizationId, deviceId, status, severity, Number(page), Number(limit));
  }

  @Post('alerts/:id/acknowledge')
  @Roles('owner', 'admin', 'iot_admin', 'iot_viewer')
  @ApiOperation({ summary: 'Acknowledge alert' })
  async acknowledgeAlert(
    @Param('id') id: string,
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.iotService.acknowledgeAlert(req.organizationId, id, user.id);
  }

  @Post('alerts/:id/resolve')
  @Roles('owner', 'admin', 'iot_admin')
  @ApiOperation({ summary: 'Resolve alert' })
  async resolveAlert(
    @Param('id') id: string,
    @Body() dto: { notes?: string },
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.iotService.resolveAlert(req.organizationId, id, user.id, dto.notes);
  }

  // ============================================================
  // Command & Control
  // ============================================================

  @Post('devices/:id/commands')
  @Roles('owner', 'admin', 'iot_admin', 'iot_operator')
  @ApiOperation({ summary: 'Send command to device' })
  async sendCommand(
    @Param('id') id: string,
    @Body() dto: {
      command: string;
      parameters?: Record<string, any>;
      correlationId?: string;
    },
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.iotService.sendCommand(
      { deviceId: id, ...dto, issuedById: user.id },
      user.id,
      req.organizationId,
    );
  }

  @Get('commands/:commandId')
  @Roles('owner', 'admin', 'iot_admin', 'iot_viewer')
  @ApiOperation({ summary: 'Get command status' })
  async getCommandStatus(
    @Param('commandId') commandId: string,
    @Req() req: any,
  ) {
    return this.iotService.getCommandStatus(req.organizationId, commandId);
  }

  // ============================================================
  // Firmware Management
  // ============================================================

  @Post('firmware')
  @Roles('owner', 'admin', 'iot_admin')
  @ApiOperation({ summary: 'Create firmware' })
  async createFirmware(
    @Body() dto: {
      name: string;
      version: string;
      deviceType: DeviceType;
      manufacturer?: string;
      model?: string;
      description?: string;
      releaseNotes?: string;
      fileUrl: string;
      fileHash: string;
      fileSizeBytes: number;
      compatibility?: {
        minHardwareVersion?: string;
        maxHardwareVersion?: string;
        supportedModels?: string[];
        requiredFirmwareVersion?: string;
      };
    },
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.iotService.createFirmware(dto, user.id, req.organizationId);
  }

  @Post('firmware/updates')
  @Roles('owner', 'admin', 'iot_admin')
  @ApiOperation({ summary: 'Initiate firmware update' })
  async initiateFirmwareUpdate(
    @Body() dto: {
      deviceIds: string[];
      firmwareId: string;
    },
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.iotService.initiateFirmwareUpdate(dto, user.id, req.organizationId);
  }

  @Get('firmware/updates')
  @Roles('owner', 'admin', 'iot_admin', 'iot_viewer')
  @ApiOperation({ summary: 'List firmware updates' })
  @ApiQuery({ name: 'deviceId', required: false })
  @ApiQuery({ name: 'firmwareId', required: false })
  @ApiQuery({ name: 'status', required: false, enum: FirmwareStatus })
  async getFirmwareUpdates(
    @Query('deviceId') deviceId: string | undefined = undefined,
    @Query('firmwareId') firmwareId: string | undefined = undefined,
    @Query('status') status: FirmwareStatus | undefined = undefined,
    @Req() req: any,
  ) {
    return this.iotService.getFirmwareUpdates(req.organizationId, deviceId, firmwareId, status);
  }

  // ============================================================
  // Gateway Management
  // ============================================================

  @Post('gateways')
  @Roles('owner', 'admin', 'iot_admin')
  @ApiOperation({ summary: 'Register gateway' })
  async registerGateway(
    @Body() dto: {
      name: string;
      serialNumber: string;
      macAddress?: string;
      model?: string;
      manufacturer?: string;
      firmwareVersion?: string;
      networkConfig?: any;
      protocols?: any;
      edgeComputing?: any;
      siteId?: string;
    },
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.iotService.registerGateway(dto, user.id, req.organizationId);
  }

  @Get('gateways')
  @Roles('owner', 'admin', 'iot_admin', 'iot_viewer')
  @ApiOperation({ summary: 'List gateways' })
  @ApiQuery({ name: 'siteId', required: false })
  async listGateways(
    @Query('siteId') siteId: string | undefined = undefined,
    @Req() req: any,
  ) {
    return this.iotService.listGateways(req.organizationId, siteId);
  }

  @Get('gateways/:id')
  @Roles('owner', 'admin', 'iot_admin', 'iot_viewer')
  @ApiOperation({ summary: 'Get gateway details' })
  async getGateway(
    @Param('id') id: string,
    @Req() req: any,
  ) {
    return this.iotService.getGateway(req.organizationId, id);
  }

  @Post('gateways/:id/heartbeat')
  @Roles('owner', 'admin', 'iot_admin', 'iot_gateway')
  @ApiOperation({ summary: 'Update gateway heartbeat' })
  async updateGatewayHeartbeat(
    @Param('id') id: string,
    @Body() dto: { cpu?: number; memory?: number; disk?: number; connectedDevices?: number },
    @Req() req: any,
  ) {
    return this.iotService.updateGatewayHeartbeat(req.organizationId, id, dto);
  }

  // ============================================================
  // Device Groups
  // ============================================================

  @Post('device-groups')
  @Roles('owner', 'admin', 'iot_admin')
  @ApiOperation({ summary: 'Create device group' })
  async createDeviceGroup(
    @Body() dto: {
      name: string;
      description?: string;
      filters?: {
        deviceTypes?: DeviceType[];
        statuses?: DeviceStatus[];
        siteIds?: string[];
        assetIds?: string[];
        tags?: Record<string, string>;
        customQuery?: string;
      };
      isDynamic?: boolean;
    },
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.iotService.createDeviceGroup(dto, user.id, req.organizationId);
  }

  @Get('device-groups')
  @Roles('owner', 'admin', 'iot_admin', 'iot_viewer')
  @ApiOperation({ summary: 'List device groups' })
  async listDeviceGroups(
    @Req() req: any,
  ) {
    return this.iotService.listDeviceGroups(req.organizationId);
  }

  @Get('device-groups/:id')
  @Roles('owner', 'admin', 'iot_admin', 'iot_viewer')
  @ApiOperation({ summary: 'Get device group details' })
  async getDeviceGroup(
    @Param('id') id: string,
    @Req() req: any,
  ) {
    return this.iotService.getDeviceGroup(req.organizationId, id);
  }

  @Post('device-groups/:id/devices')
  @Roles('owner', 'admin', 'iot_admin')
  @ApiOperation({ summary: 'Add device to group' })
  async addDeviceToGroup(
    @Param('id') id: string,
    @Body() dto: { deviceId: string },
    @Req() req: any,
  ) {
    return this.iotService.addDeviceToGroup(req.organizationId, id, dto.deviceId);
  }

  @Delete('device-groups/:id/devices/:deviceId')
  @Roles('owner', 'admin', 'iot_admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove device from group' })
  async removeDeviceFromGroup(
    @Param('id') id: string,
    @Param('deviceId') deviceId: string,
    @Req() req: any,
  ) {
    return this.iotService.removeDeviceFromGroup(req.organizationId, id, deviceId);
  }

  // ============================================================
  // Digital Twins
  // ============================================================

  @Get('devices/:id/digital-twin')
  @Roles('owner', 'admin', 'iot_admin', 'iot_viewer')
  @ApiOperation({ summary: 'Get digital twin' })
  async getDigitalTwin(
    @Param('id') id: string,
    @Req() req: any,
  ) {
    return this.iotService.getDigitalTwin(req.organizationId, id);
  }

  @Put('devices/:id/digital-twin/state')
  @Roles('owner', 'admin', 'iot_admin', 'iot_device')
  @ApiOperation({ summary: 'Update digital twin state' })
  async updateDigitalTwinState(
    @Param('id') id: string,
    @Body() dto: { state: Record<string, any> },
    @Req() req: any,
  ) {
    return this.iotService.updateDigitalTwinState(req.organizationId, id, dto.state);
  }

  // ============================================================
  // Analytics
  // ============================================================

  @Post('analytics/aggregates')
  @Roles('owner', 'admin', 'iot_admin', 'iot_analyst')
  @ApiOperation({ summary: 'Compute telemetry aggregates' })
  async computeAggregates(
    @Body() dto: {
      deviceId: string;
      metricName: string;
      aggregation: TelemetryAggregation;
      windowStart: string;
      windowEnd: string;
    },
    @Req() req: any,
  ) {
    return this.iotService.computeAggregates(
      req.organizationId,
      dto.deviceId,
      dto.metricName,
      dto.aggregation,
      new Date(dto.windowStart),
      new Date(dto.windowEnd),
    );
  }
}