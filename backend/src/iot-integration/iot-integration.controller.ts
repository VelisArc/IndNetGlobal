import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiQuery, ApiParam, ApiBody } from '@nestjs/swagger';
import { IotIntegrationService } from './iot-integration.service';
import {
  DeviceEntity,
  DeviceType,
  DeviceStatus,
  ConnectivityType,
  ProvisioningStatus,
} from './entities/device.entity';
import {
  DeviceTemplateEntity,
} from './entities/device-template.entity';
import {
  GatewayEntity,
  GatewayStatus,
  GatewayType,
} from './entities/gateway.entity';
import {
  DataStreamEntity,
  DataStreamType,
  DataStreamEncoding,
  DataStreamStatus,
} from './entities/data-stream.entity';
import {
  DeviceCommandEntity,
  CommandType,
  CommandStatus,
  CommandPriority,
} from './entities/device-command.entity';
import {
  DeviceGroupEntity,
  DeviceGroupType,
} from './entities/device-group.entity';
import {
  FirmwareEntity,
  FirmwareStatus,
  FirmwareUpdateStatus,
  UpdateStrategy,
} from './entities/firmware.entity';

@ApiTags('IoT Integration')
@Controller('api/v1/private/iot')
export class IotIntegrationController {
  constructor(private readonly service: IotIntegrationService) {}

  // ============================================================
  // Device Registry
  // ============================================================

  @Post('devices')
  @ApiOperation({ summary: 'Register a new IoT device' })
  @ApiResponse({ status: 201, description: 'Device registered' })
  async createDevice(
    @Body() body: {
      organization_id: string;
      external_id: string;
      serial_number?: string;
      name: string;
      description?: string;
      type: DeviceType;
      template_id?: string;
      gateway_id?: string;
      connectivity_type?: ConnectivityType;
      connectivity_config?: any;
      location?: any;
      configuration?: any;
      credentials?: any;
      tags?: string[];
      metadata?: any;
      digital_twin_id?: string;
      digital_twin_asset_id?: string;
      created_by: string;
      owned_by?: string;
    },
  ): Promise<DeviceEntity> {
    if (!body.organization_id) throw new BadRequestException('organization_id is required');
    if (!body.external_id) throw new BadRequestException('external_id is required');
    if (!body.name) throw new BadRequestException('name is required');
    if (!body.type) throw new BadRequestException('type is required');
    if (!body.created_by) throw new BadRequestException('created_by is required');
    return this.service.createDevice(body);
  }

  @Get('devices')
  @ApiOperation({ summary: 'List IoT devices' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'type', required: false, enum: DeviceType })
  @ApiQuery({ name: 'status', required: false, enum: DeviceStatus })
  @ApiQuery({ name: 'template_id', required: false })
  @ApiQuery({ name: 'gateway_id', required: false })
  @ApiQuery({ name: 'group_id', required: false })
  @ApiQuery({ name: 'tags', required: false, type: [String] })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listDevices(
    @Query('organization_id') organizationId: string,
    @Query('type') type?: DeviceType,
    @Query('status') status?: DeviceStatus,
    @Query('template_id') templateId?: string,
    @Query('gateway_id') gatewayId?: string,
    @Query('group_id') groupId?: string,
    @Query('tags') tags?: string[],
    @Query('search') search?: string,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 50,
  ): Promise<{ items: DeviceEntity[]; total: number }> {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.service.listDevices(organizationId, { type, status, templateId, gatewayId, groupId, tags, search, page, limit });
  }

  @Get('devices/:id')
  @ApiOperation({ summary: 'Get IoT device' })
  @ApiParam({ name: 'id', description: 'Device ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async getDevice(
    @Param('id') deviceId: string,
    @Query('organization_id') organizationId: string,
  ): Promise<DeviceEntity> {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.service.getDevice(organizationId, deviceId);
  }

  @Get('devices/:id/health')
  @ApiOperation({ summary: 'Get device health status' })
  @ApiParam({ name: 'id', description: 'Device ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async getDeviceHealth(
    @Param('id') deviceId: string,
    @Query('organization_id') organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.service.getDeviceHealth(organizationId, deviceId);
  }

  @Put('devices/:id')
  @ApiOperation({ summary: 'Update IoT device' })
  @ApiParam({ name: 'id', description: 'Device ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async updateDevice(
    @Param('id') deviceId: string,
    @Query('organization_id') organizationId: string,
    @Body() body: {
      name?: string;
      description?: string;
      status?: DeviceStatus;
      gateway_id?: string;
      connectivity_config?: any;
      location?: any;
      configuration?: any;
      credentials?: any;
      tags?: string[];
      metadata?: any;
      digital_twin_id?: string;
      digital_twin_asset_id?: string;
      updated_by: string;
    },
  ): Promise<DeviceEntity> {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    if (!body.updated_by) throw new BadRequestException('updated_by is required');
    return this.service.updateDevice(organizationId, deviceId, body);
  }

  @Post('devices/:id/provision')
  @ApiOperation({ summary: 'Provision device (generate credentials, apply config)' })
  @ApiParam({ name: 'id', description: 'Device ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'user_id', required: true })
  async provisionDevice(
    @Param('id') deviceId: string,
    @Query('organization_id') organizationId: string,
    @Query('user_id') userId: string,
  ): Promise<DeviceEntity> {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    if (!userId) throw new BadRequestException('user_id is required');
    return this.service.provisionDevice(organizationId, deviceId, userId);
  }

  @Post('devices/:id/activate')
  @ApiOperation({ summary: 'Activate device (mark online)' })
  @ApiParam({ name: 'id', description: 'Device ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async activateDevice(
    @Param('id') deviceId: string,
    @Query('organization_id') organizationId: string,
  ): Promise<DeviceEntity> {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.service.activateDevice(organizationId, deviceId);
  }

  @Post('devices/:id/deactivate')
  @ApiOperation({ summary: 'Deactivate device (mark offline)' })
  @ApiParam({ name: 'id', description: 'Device ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async deactivateDevice(
    @Param('id') deviceId: string,
    @Query('organization_id') organizationId: string,
  ): Promise<DeviceEntity> {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.service.deactivateDevice(organizationId, deviceId);
  }

  @Post('devices/bulk-provision')
  @ApiOperation({ summary: 'Bulk provision devices from template' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        organization_id: { type: 'string' },
        template_id: { type: 'string' },
        gateway_id: { type: 'string' },
        devices: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              external_id: { type: 'string' },
              serial_number: { type: 'string' },
              name: { type: 'string' },
              location: { type: 'object' },
              tags: { type: 'array', items: { type: 'string' } },
              metadata: { type: 'object' },
            },
            required: ['external_id', 'name'],
          },
        },
        created_by: { type: 'string' },
      },
      required: ['organization_id', 'template_id', 'devices', 'created_by'],
    },
  })
  async bulkProvision(@Body() body: any) {
    if (!body.organization_id) throw new BadRequestException('organization_id is required');
    if (!body.template_id) throw new BadRequestException('template_id is required');
    if (!body.devices || !body.devices.length) throw new BadRequestException('devices is required');
    if (!body.created_by) throw new BadRequestException('created_by is required');
    return this.service.bulkProvision(body);
  }

  @Delete('devices/:id')
  @ApiOperation({ summary: 'Delete IoT device' })
  @ApiParam({ name: 'id', description: 'Device ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteDevice(
    @Param('id') deviceId: string,
    @Query('organization_id') organizationId: string,
  ): Promise<void> {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.service.deleteDevice(organizationId, deviceId);
  }

  // ============================================================
  // Device Templates
  // ============================================================

  @Post('templates')
  @ApiOperation({ summary: 'Create device template' })
  @ApiResponse({ status: 201, description: 'Template created' })
  async createTemplate(
    @Body() body: {
      organization_id?: string;
      name: string;
      description?: string;
      manufacturer: string;
      model: string;
      version?: string;
      type: string;
      capabilities?: any;
      configuration?: any;
      firmware_versions?: any[];
      documentation_url?: string;
      support_url?: string;
      is_public?: boolean;
      created_by: string;
    },
  ): Promise<DeviceTemplateEntity> {
    if (!body.name) throw new BadRequestException('name is required');
    if (!body.manufacturer) throw new BadRequestException('manufacturer is required');
    if (!body.model) throw new BadRequestException('model is required');
    if (!body.type) throw new BadRequestException('type is required');
    if (!body.created_by) throw new BadRequestException('created_by is required');

    // This would be implemented in DeviceRegistryService
    throw new NotFoundException('Template creation not yet implemented in controller');
  }

  @Get('templates')
  @ApiOperation({ summary: 'List device templates' })
  @ApiQuery({ name: 'organization_id', required: false })
  @ApiQuery({ name: 'type', required: false })
  @ApiQuery({ name: 'manufacturer', required: false })
  @ApiQuery({ name: 'is_public', required: false, type: Boolean })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listTemplates(
    @Query('organization_id') organizationId?: string,
    @Query('type') type?: string,
    @Query('manufacturer') manufacturer?: string,
    @Query('is_public') isPublic?: boolean,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 20,
  ): Promise<{ items: DeviceTemplateEntity[]; total: number }> {
    // Implementation needed
    return { items: [], total: 0 };
  }

  // ============================================================
  // Gateways
  // ============================================================

  @Post('gateways')
  @ApiOperation({ summary: 'Register a gateway' })
  @ApiResponse({ status: 201, description: 'Gateway registered' })
  async createGateway(
    @Body() body: {
      organization_id: string;
      external_id: string;
      serial_number: string;
      name: string;
      description?: string;
      type: GatewayType;
      hardware: any;
      software?: any;
      connectivity: any;
      location?: any;
      configuration?: any;
      tags?: string[];
      metadata?: any;
      created_by: string;
    },
  ): Promise<GatewayEntity> {
    // Implementation needed
    throw new NotFoundException('Gateway creation not yet implemented');
  }

  @Get('gateways')
  @ApiOperation({ summary: 'List gateways' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'status', required: false, enum: GatewayStatus })
  @ApiQuery({ name: 'type', required: false, enum: GatewayType })
  async listGateways(
    @Query('organization_id') organizationId: string,
    @Query('status') status?: GatewayStatus,
    @Query('type') type?: GatewayType,
  ): Promise<GatewayEntity[]> {
    // Implementation needed
    return [];
  }

  // ============================================================
  // Data Streams
  // ============================================================

  @Post('devices/:deviceId/streams')
  @ApiOperation({ summary: 'Create data stream for device' })
  @ApiParam({ name: 'deviceId', description: 'Device ID' })
  async createStream(
    @Param('deviceId') deviceId: string,
    @Body() body: {
      name: string;
      type: DataStreamType;
      encoding?: DataStreamEncoding;
      schema?: any;
      sample_rate?: number;
      reporting_interval?: number;
      routing?: any;
      retention_days?: number;
      compression_enabled?: boolean;
      encryption_enabled?: boolean;
      metadata?: any;
      created_by: string;
    },
  ): Promise<DataStreamEntity> {
    // Implementation needed
    throw new NotFoundException('Stream creation not yet implemented');
  }

  @Get('devices/:deviceId/streams')
  @ApiOperation({ summary: 'List data streams for device' })
  @ApiParam({ name: 'deviceId', description: 'Device ID' })
  async listStreams(@Param('deviceId') deviceId: string): Promise<DataStreamEntity[]> {
    // Implementation needed
    return [];
  }

  // ============================================================
  // Data Ingestion
  // ============================================================

  @Post('ingest')
  @ApiOperation({ summary: 'Ingest single data point' })
  @ApiResponse({ status: 201, description: 'Data point ingested' })
  async ingestDataPoint(
    @Body() body: {
      device_id: string;
      stream_name: string;
      timestamp: string;
      payload: any;
      encoding: DataStreamEncoding;
      metadata?: any;
      quality?: 'good' | 'uncertain' | 'bad';
    },
  ) {
    if (!body.device_id) throw new BadRequestException('device_id is required');
    if (!body.stream_name) throw new BadRequestException('stream_name is required');
    if (!body.timestamp) throw new BadRequestException('timestamp is required');
    if (!body.encoding) throw new BadRequestException('encoding is required');

    return this.service.ingestDataPoint({
      ...body,
      timestamp: new Date(body.timestamp),
    });
  }

  @Post('ingest/batch')
  @ApiOperation({ summary: 'Ingest batch of data points' })
  @ApiResponse({ status: 201, description: 'Batch ingested' })
  async ingestBatch(
    @Body() body: Array<{
      device_id: string;
      stream_name: string;
      timestamp: string;
      payload: any;
      encoding: DataStreamEncoding;
      metadata?: any;
      quality?: 'good' | 'uncertain' | 'bad';
    }>,
  ) {
    const dataPoints = body.map(point => ({
      ...point,
      timestamp: new Date(point.timestamp),
    }));
    return this.service.ingestBatch(dataPoints);
  }

  @Get('devices/:deviceId/streams/:streamName/data')
  @ApiOperation({ summary: 'Query historical data' })
  @ApiParam({ name: 'deviceId', description: 'Device ID' })
  @ApiParam({ name: 'streamName', description: 'Stream name' })
  @ApiQuery({ name: 'from', required: true })
  @ApiQuery({ name: 'to', required: true })
  @ApiQuery({ name: 'aggregation', required: false, enum: ['raw', 'mean', 'sum', 'min', 'max', 'count', 'first', 'last'] })
  @ApiQuery({ name: 'interval', required: false })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async queryData(
    @Param('deviceId') deviceId: string,
    @Param('streamName') streamName: string,
    @Query('from') from: string,
    @Query('to') to: string,
    @Query('aggregation') aggregation?: string,
    @Query('interval') interval?: string,
    @Query('limit') limit?: number,
  ) {
    if (!from || !to) throw new BadRequestException('from and to are required');
    return this.service.queryData(deviceId, streamName, new Date(from), new Date(to), {
      aggregation: aggregation as any,
      interval,
      limit,
    });
  }

  @Get('devices/:deviceId/streams/:streamName/latest')
  @ApiOperation({ summary: 'Get latest value' })
  @ApiParam({ name: 'deviceId', description: 'Device ID' })
  @ApiParam({ name: 'streamName', description: 'Stream name' })
  async getLatestValue(
    @Param('deviceId') deviceId: string,
    @Param('streamName') streamName: string,
  ) {
    return this.service.getLatestValue(deviceId, streamName);
  }

  @Get('devices/:deviceId/streams/:streamName/stats')
  @ApiOperation({ summary: 'Get statistics' })
  @ApiParam({ name: 'deviceId', description: 'Device ID' })
  @ApiParam({ name: 'streamName', description: 'Stream name' })
  @ApiQuery({ name: 'from', required: true })
  @ApiQuery({ name: 'to', required: true })
  async getStatistics(
    @Param('deviceId') deviceId: string,
    @Param('streamName') streamName: string,
    @Query('from') from: string,
    @Query('to') to: string,
  ) {
    if (!from || !to) throw new BadRequestException('from and to are required');
    return this.service.getStatistics(deviceId, streamName, new Date(from), new Date(to));
  }

  // ============================================================
  // Protocol Adapters
  // ============================================================

  @Get('protocols')
  @ApiOperation({ summary: 'Get supported protocols' })
  async getProtocols() {
    return this.service.getSupportedProtocols();
  }

  @Post('devices/:deviceId/connect')
  @ApiOperation({ summary: 'Connect device via protocol adapter' })
  @ApiParam({ name: 'deviceId', description: 'Device ID' })
  async connectDevice(@Param('deviceId') deviceId: string) {
    return this.service.connectDevice(deviceId);
  }

  @Post('devices/:deviceId/disconnect')
  @ApiOperation({ summary: 'Disconnect device' })
  @ApiParam({ name: 'deviceId', description: 'Device ID' })
  async disconnectDevice(@Param('deviceId') deviceId: string) {
    return this.service.disconnectDevice(deviceId);
  }

  @Post('devices/:deviceId/streams/:streamName/subscribe')
  @ApiOperation({ summary: 'Subscribe to device stream' })
  @ApiParam({ name: 'deviceId', description: 'Device ID' })
  @ApiParam({ name: 'streamName', description: 'Stream name' })
  async subscribeToStream(
    @Param('deviceId') deviceId: string,
    @Param('streamName') streamName: string,
  ) {
    return this.service.subscribeToStream(deviceId, streamName);
  }

  @Post('devices/:deviceId/streams/:streamName/unsubscribe')
  @ApiOperation({ summary: 'Unsubscribe from device stream' })
  @ApiParam({ name: 'deviceId', description: 'Device ID' })
  @ApiParam({ name: 'streamName', description: 'Stream name' })
  async unsubscribeFromStream(
    @Param('deviceId') deviceId: string,
    @Param('streamName') streamName: string,
  ) {
    return this.service.unsubscribeFromStream(deviceId, streamName);
  }

  @Post('devices/:deviceId/streams/:streamName/publish')
  @ApiOperation({ summary: 'Publish to device stream' })
  @ApiParam({ name: 'deviceId', description: 'Device ID' })
  @ApiParam({ name: 'streamName', description: 'Stream name' })
  async publishToStream(
    @Param('deviceId') deviceId: string,
    @Param('streamName') streamName: string,
    @Body() body: { payload: any },
  ) {
    if (!body.payload) throw new BadRequestException('payload is required');
    return this.service.publishToStream(deviceId, streamName, body.payload);
  }

  // ============================================================
  // Commands
  // ============================================================

  @Post('devices/:deviceId/commands')
  @ApiOperation({ summary: 'Send command to device' })
  @ApiParam({ name: 'deviceId', description: 'Device ID' })
  async sendCommand(
    @Param('deviceId') deviceId: string,
    @Body() body: {
      correlation_id?: string;
      idempotency_key?: string;
      type?: CommandType;
      priority?: CommandPriority;
      payload: {
        method: string;
        params: any;
        schema?: any;
      };
      options?: {
        timeout_seconds?: number;
        retry_policy?: any;
        requires_ack?: boolean;
        scheduled_at?: string;
        expires_at?: string;
      };
      created_by: string;
    },
  ): Promise<DeviceCommandEntity> {
    if (!body.payload) throw new BadRequestException('payload is required');
    if (!body.created_by) throw new BadRequestException('created_by is required');

    return this.service.sendCommand({
      deviceId,
      correlationId: body.correlation_id,
      idempotencyKey: body.idempotency_key,
      type: body.type,
      priority: body.priority,
      payload: body.payload,
      options: body.options,
      createdBy: body.created_by,
    });
  }

  @Post('commands/bulk')
  @ApiOperation({ summary: 'Send command to multiple devices' })
  async sendBulkCommand(
    @Body() body: {
      device_ids: string[];
      correlation_id?: string;
      type?: CommandType;
      priority?: CommandPriority;
      payload: {
        method: string;
        params: any;
        schema?: any;
      };
      options?: any;
      created_by: string;
    },
  ) {
    if (!body.device_ids || !body.device_ids.length) throw new BadRequestException('device_ids is required');
    if (!body.payload) throw new BadRequestException('payload is required');
    if (!body.created_by) throw new BadRequestException('created_by is required');

    return this.service.sendBulkCommand({
      deviceIds: body.device_ids,
      correlationId: body.correlation_id,
      type: body.type,
      priority: body.priority,
      payload: body.payload,
      options: body.options,
      createdBy: body.created_by,
    });
  }

  @Get('devices/:deviceId/commands')
  @ApiOperation({ summary: 'List commands for device' })
  @ApiParam({ name: 'deviceId', description: 'Device ID' })
  @ApiQuery({ name: 'status', required: false, enum: CommandStatus })
  @ApiQuery({ name: 'type', required: false, enum: CommandType })
  @ApiQuery({ name: 'from', required: false })
  @ApiQuery({ name: 'to', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listCommands(
    @Param('deviceId') deviceId: string,
    @Query('status') status?: CommandStatus,
    @Query('type') type?: CommandType,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 50,
  ): Promise<{ items: DeviceCommandEntity[]; total: number }> {
    return this.service.listCommands(deviceId, {
      status,
      type,
      from: from ? new Date(from) : undefined,
      to: to ? new Date(to) : undefined,
      page,
      limit,
    });
  }

  @Get('devices/:deviceId/commands/:commandId')
  @ApiOperation({ summary: 'Get command details' })
  @ApiParam({ name: 'deviceId', description: 'Device ID' })
  @ApiParam({ name: 'commandId', description: 'Command ID' })
  async getCommand(
    @Param('deviceId') deviceId: string,
    @Param('commandId') commandId: string,
  ): Promise<DeviceCommandEntity> {
    return this.service.getCommand(deviceId, commandId);
  }

  @Post('devices/:deviceId/commands/:commandId/cancel')
  @ApiOperation({ summary: 'Cancel command' })
  @ApiParam({ name: 'deviceId', description: 'Device ID' })
  @ApiParam({ name: 'commandId', description: 'Command ID' })
  async cancelCommand(
    @Param('deviceId') deviceId: string,
    @Param('commandId') commandId: string,
  ): Promise<DeviceCommandEntity> {
    return this.service.cancelCommand(deviceId, commandId);
  }

  @Post('devices/:deviceId/commands/:commandId/retry')
  @ApiOperation({ summary: 'Retry failed command' })
  @ApiParam({ name: 'deviceId', description: 'Device ID' })
  @ApiParam({ name: 'commandId', description: 'Command ID' })
  async retryCommand(
    @Param('deviceId') deviceId: string,
    @Param('commandId') commandId: string,
  ): Promise<DeviceCommandEntity> {
    return this.service.retryCommand(deviceId, commandId);
  }

  @Get('devices/:deviceId/commands/stats')
  @ApiOperation({ summary: 'Get command statistics' })
  @ApiParam({ name: 'deviceId', description: 'Device ID' })
  @ApiQuery({ name: 'from', required: false })
  @ApiQuery({ name: 'to', required: false })
  async getCommandStats(
    @Param('deviceId') deviceId: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.service.getCommandStats(deviceId, from ? new Date(from) : undefined, to ? new Date(to) : undefined);
  }

  // ============================================================
  // Firmware Management
  // ============================================================

  @Post('firmware')
  @ApiOperation({ summary: 'Create firmware version' })
  @ApiResponse({ status: 201, description: 'Firmware created' })
  async createFirmware(
    @Body() body: {
      organization_id: string;
      template_id: string;
      metadata: {
        version: string;
        previous_version?: string;
        release_date: string;
        changelog: string;
        description?: string;
        download_url: string;
        checksum: string;
        checksum_algorithm: 'md5' | 'sha1' | 'sha256' | 'sha512';
        size_bytes: number;
        supported_hardware?: string[];
        required_version?: string;
        breaking_changes?: boolean;
        security_update?: boolean;
        release_notes_url?: string;
      };
      created_by: string;
    },
  ): Promise<FirmwareEntity> {
    if (!body.organization_id) throw new BadRequestException('organization_id is required');
    if (!body.template_id) throw new BadRequestException('template_id is required');
    if (!body.metadata) throw new BadRequestException('metadata is required');
    if (!body.created_by) throw new BadRequestException('created_by is required');

    return this.service.createFirmware(body);
  }

  @Get('firmware')
  @ApiOperation({ summary: 'List firmware versions' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'template_id', required: false })
  @ApiQuery({ name: 'status', required: false, enum: FirmwareStatus })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listFirmware(
    @Query('organization_id') organizationId: string,
    @Query('template_id') templateId?: string,
    @Query('status') status?: FirmwareStatus,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 20,
  ): Promise<{ items: FirmwareEntity[]; total: number }> {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.service.listFirmware(organizationId, { templateId, status, page, limit });
  }

  @Get('firmware/:id')
  @ApiOperation({ summary: 'Get firmware version' })
  @ApiParam({ name: 'id', description: 'Firmware ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async getFirmware(
    @Param('id') firmwareId: string,
    @Query('organization_id') organizationId: string,
  ): Promise<FirmwareEntity> {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.service.getFirmware(organizationId, firmwareId);
  }

  @Put('firmware/:id')
  @ApiOperation({ summary: 'Update firmware (draft only)' })
  @ApiParam({ name: 'id', description: 'Firmware ID' })
  async updateFirmware(
    @Param('id') firmwareId: string,
    @Body() body: {
      metadata?: any;
      campaign?: any;
      updated_by: string;
    },
  ): Promise<FirmwareEntity> {
    if (!body.updated_by) throw new BadRequestException('updated_by is required');
    return this.service.updateFirmware({ firmwareId, ...body });
  }

  @Post('firmware/:id/publish')
  @ApiOperation({ summary: 'Publish firmware with optional campaign' })
  @ApiParam({ name: 'id', description: 'Firmware ID' })
  async publishFirmware(
    @Param('id') firmwareId: string,
    @Body() body: {
      campaign?: {
        name: string;
        description?: string;
        strategy: UpdateStrategy;
        target_groups?: string[];
        target_devices?: string[];
        exclusion_devices?: string[];
        schedule?: any;
        staged_rollout?: any;
        canary_config?: any;
        notifications?: any;
      };
      published_by: string;
    },
  ): Promise<FirmwareEntity> {
    if (!body.published_by) throw new BadRequestException('published_by is required');
    return this.service.publishFirmware({ firmwareId, ...body });
  }

  @Post('firmware/:id/deprecate')
  @ApiOperation({ summary: 'Deprecate firmware' })
  @ApiParam({ name: 'id', description: 'Firmware ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'replacement_id', required: false })
  async deprecateFirmware(
    @Param('id') firmwareId: string,
    @Query('organization_id') organizationId: string,
    @Query('replacement_id') replacementId?: string,
  ): Promise<FirmwareEntity> {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.service.deprecateFirmware(organizationId, firmwareId, replacementId);
  }

  @Get('firmware/:id/progress')
  @ApiOperation({ summary: 'Get campaign progress' })
  @ApiParam({ name: 'id', description: 'Firmware ID' })
  async getCampaignProgress(@Param('id') firmwareId: string) {
    return this.service.getCampaignProgress(firmwareId);
  }

  @Post('devices/:deviceId/firmware/progress')
  @ApiOperation({ summary: 'Report firmware update progress (device callback)' })
  @ApiParam({ name: 'deviceId', description: 'Device ID' })
  async reportProgress(
    @Param('deviceId') deviceId: string,
    @Body() body: {
      status: FirmwareUpdateStatus;
      progress?: number;
      error?: string;
    },
  ) {
    if (!body.status) throw new BadRequestException('status is required');
    return this.service.reportUpdateProgress(deviceId, body);
  }

  @Get('templates/:templateId/firmware')
  @ApiOperation({ summary: 'Get firmware versions for template' })
  @ApiParam({ name: 'templateId', description: 'Template ID' })
  async getTemplateFirmware(@Param('templateId') templateId: string) {
    return this.service.getTemplateFirmwareVersions(templateId);
  }

  @Get('devices/:deviceId/firmware/check-update')
  @ApiOperation({ summary: 'Check if device needs firmware update' })
  @ApiParam({ name: 'deviceId', description: 'Device ID' })
  async checkDeviceUpdate(@Param('deviceId') deviceId: string) {
    return this.service.checkDeviceNeedsUpdate(deviceId);
  }

  // ============================================================
  // Device Groups
  // ============================================================

  @Post('groups')
  @ApiOperation({ summary: 'Create device group' })
  async createGroup(
    @Body() body: {
      organization_id: string;
      parent_group_id?: string;
      name: string;
      description?: string;
      type: DeviceGroupType;
      criteria?: any;
      tags?: string[];
      metadata?: any;
      created_by: string;
    },
  ): Promise<DeviceGroupEntity> {
    // Implementation needed
    throw new NotFoundException('Group creation not yet implemented');
  }

  @Get('groups')
  @ApiOperation({ summary: 'List device groups' })
  @ApiQuery({ name: 'organization_id', required: true })
  async listGroups(@Query('organization_id') organizationId: string): Promise<DeviceGroupEntity[]> {
    // Implementation needed
    return [];
  }

  // ============================================================
  // Health Check
  // ============================================================

  @Get('health')
  @ApiOperation({ summary: 'Health check' })
  async healthCheck() {
    return this.service.healthCheck();
  }
}