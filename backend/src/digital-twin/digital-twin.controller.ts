import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  Request,
  HttpCode,
  HttpStatus,
  BadRequestException,
  NotFoundException,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiQuery, ApiParam, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { DigitalTwinService } from './digital-twin.service';
import {
  DigitalTwinEntity,
  DigitalTwinType,
  DigitalTwinStatus,
  SyncFrequency,
} from './entities/digital-twin.entity';
import {
  DigitalTwinAssetEntity,
  AssetType,
  AssetStatus,
  AssetCriticality,
} from './entities/digital-twin-asset.entity';
import {
  DigitalTwinSimulationEntity,
  SimulationType,
  SimulationStatus,
  SimulationMode,
} from './entities/digital-twin-simulation.entity';
import {
  DigitalTwinTelemetryEntity,
  TelemetryDataType,
  TelemetryQuality,
} from './entities/digital-twin-telemetry.entity';

@ApiTags('Digital Twin')
@ApiBearerAuth()
@Controller('api/v1/private/digital-twin')
@UseGuards(JwtAuthGuard, RolesGuard)
export class DigitalTwinController {
  constructor(private readonly service: DigitalTwinService) {}

  // ============================================================
  // Digital Twin CRUD
  // ============================================================

  @Post('twins')
  @ApiOperation({ summary: 'Create a new digital twin' })
  @ApiResponse({ status: 201, description: 'Digital twin created' })
  async createTwin(
    @Body() body: {
      organization_id: string;
      name: string;
      type: DigitalTwinType;
      description?: string;
      configuration?: any;
      metadata?: any;
      sync_frequency?: SyncFrequency;
      created_by: string;
      is_template?: boolean;
      template_id?: string;
      parent_twin_id?: string;
    },
  ): Promise<DigitalTwinEntity> {
    if (!body.organization_id) throw new BadRequestException('organization_id is required');
    if (!body.name) throw new BadRequestException('name is required');
    if (!body.type) throw new BadRequestException('type is required');
    if (!body.created_by) throw new BadRequestException('created_by is required');
    return this.service.createDigitalTwin({
      organizationId: body.organization_id,
      name: body.name,
      type: body.type,
      description: body.description,
      configuration: body.configuration,
      metadata: body.metadata,
      syncFrequency: body.sync_frequency,
      createdBy: body.created_by,
      isTemplate: body.is_template,
      templateId: body.template_id,
      parentTwinId: body.parent_twin_id,
    });
  }

  @Get('twins')
  @ApiOperation({ summary: 'List digital twins' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'type', required: false, enum: DigitalTwinType })
  @ApiQuery({ name: 'status', required: false, enum: DigitalTwinStatus })
  @ApiQuery({ name: 'is_template', required: false, type: Boolean })
  @ApiQuery({ name: 'parent_twin_id', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listTwins(
    @Query('organization_id') organizationId: string,
    @Query('type') type?: DigitalTwinType,
    @Query('status') status?: DigitalTwinStatus,
    @Query('is_template') isTemplate?: string,
    @Query('parent_twin_id') parentTwinId?: string,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 20,
  ): Promise<{ items: DigitalTwinEntity[]; total: number }> {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.service.listDigitalTwins(organizationId, {
      type,
      status,
      isTemplate: this.parseOptionalBoolean(isTemplate),
      parentTwinId,
      page,
      limit,
    });
  }

  @Get('twins/templates')
  @ApiOperation({ summary: 'Get digital twin templates' })
  @ApiQuery({ name: 'type', required: false, enum: DigitalTwinType })
  async getTemplates(@Query('type') type?: DigitalTwinType): Promise<DigitalTwinEntity[]> {
    return this.service.getTemplates(type);
  }

  @Post('twins/from-template/:templateId')
  @ApiOperation({ summary: 'Create digital twin from template' })
  @ApiParam({ name: 'templateId', description: 'Template ID' })
  async createFromTemplate(
    @Param('templateId') templateId: string,
    @Body() body: {
      organization_id: string;
      name: string;
      created_by: string;
      overrides?: any;
    },
  ): Promise<DigitalTwinEntity> {
    if (!body.organization_id) throw new BadRequestException('organization_id is required');
    if (!body.name) throw new BadRequestException('name is required');
    if (!body.created_by) throw new BadRequestException('created_by is required');
    return this.service.createFromTemplate(templateId, body.organization_id, body.name, body.created_by, body.overrides);
  }

  @Get('twins/:id')
  @ApiOperation({ summary: 'Get digital twin' })
  @ApiParam({ name: 'id', description: 'Twin ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async getTwin(
    @Param('id') twinId: string,
    @Query('organization_id') organizationId: string,
  ): Promise<DigitalTwinEntity> {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.service.getDigitalTwin(organizationId, twinId);
  }

  @Get('twins/:id/hierarchy')
  @ApiOperation({ summary: 'Get digital twin hierarchy' })
  @ApiParam({ name: 'id', description: 'Twin ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async getTwinHierarchy(
    @Param('id') twinId: string,
    @Query('organization_id') organizationId: string,
  ): Promise<DigitalTwinEntity> {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.service.getTwinHierarchy(twinId, organizationId);
  }

  @Get('twins/:id/overview')
  @ApiOperation({ summary: 'Get digital twin overview with KPIs' })
  @ApiParam({ name: 'id', description: 'Twin ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async getTwinOverview(
    @Param('id') twinId: string,
    @Query('organization_id') organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.service.getTwinOverview(twinId, organizationId);
  }

  @Put('twins/:id')
  @ApiOperation({ summary: 'Update digital twin' })
  @ApiParam({ name: 'id', description: 'Twin ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async updateTwin(
    @Param('id') twinId: string,
    @Query('organization_id') organizationId: string,
    @Body() body: {
      name?: string;
      status?: DigitalTwinStatus;
      configuration?: any;
      metadata?: any;
      sync_frequency?: SyncFrequency;
      updated_by: string;
      kpi_definitions?: any[];
      alert_rules?: any[];
    },
  ): Promise<DigitalTwinEntity> {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    if (!body.updated_by) throw new BadRequestException('updated_by is required');
    return this.service.updateDigitalTwin(organizationId, twinId, {
      name: body.name,
      status: body.status,
      configuration: body.configuration,
      metadata: body.metadata,
      syncFrequency: body.sync_frequency,
      updatedBy: body.updated_by,
      kpiDefinitions: body.kpi_definitions,
      alertRules: body.alert_rules,
    });
  }

  @Post('twins/:id/activate')
  @ApiOperation({ summary: 'Activate digital twin' })
  @ApiParam({ name: 'id', description: 'Twin ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async activateTwin(
    @Param('id') twinId: string,
    @Query('organization_id') organizationId: string,
    @Request() req: any,
  ): Promise<DigitalTwinEntity> {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.service.activateDigitalTwin(organizationId, twinId, req.user.id);
  }

  @Post('twins/:id/pause')
  @ApiOperation({ summary: 'Pause digital twin' })
  @ApiParam({ name: 'id', description: 'Twin ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async pauseTwin(
    @Param('id') twinId: string,
    @Query('organization_id') organizationId: string,
    @Request() req: any,
  ): Promise<DigitalTwinEntity> {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.service.pauseDigitalTwin(organizationId, twinId, req.user.id);
  }

  @Post('twins/:id/sync')
  @ApiOperation({ summary: 'Trigger sync for digital twin' })
  @ApiParam({ name: 'id', description: 'Twin ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async syncTwin(
    @Param('id') twinId: string,
    @Query('organization_id') organizationId: string,
  ): Promise<{ synced: number; errors: string[] }> {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.service.syncTwin(twinId, organizationId);
  }

  @Delete('twins/:id')
  @ApiOperation({ summary: 'Delete digital twin' })
  @ApiParam({ name: 'id', description: 'Twin ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteTwin(
    @Param('id') twinId: string,
    @Query('organization_id') organizationId: string,
  ): Promise<void> {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.service.deleteDigitalTwin(organizationId, twinId);
  }

  // ============================================================
  // Asset Management
  // ============================================================

  @Post('twins/:twinId/assets')
  @ApiOperation({ summary: 'Create asset in digital twin' })
  @ApiParam({ name: 'twinId', description: 'Twin ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiResponse({ status: 201, description: 'Asset created' })
  async createAsset(
    @Param('twinId') twinId: string,
    @Query('organization_id') organizationId: string,
    @Body() body: {
      external_id?: string;
      name: string;
      type: AssetType;
      criticality?: AssetCriticality;
      geometry?: any;
      properties?: any;
      connectivity?: any;
      parent_asset_id?: string;
      location_x?: number;
      location_y?: number;
      location_z?: number;
      zone_id?: string;
      created_by: string;
    },
  ): Promise<DigitalTwinAssetEntity> {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    if (!body.name) throw new BadRequestException('name is required');
    if (!body.type) throw new BadRequestException('type is required');
    if (!body.created_by) throw new BadRequestException('created_by is required');
    return this.service.createAsset({
      organizationId,
      digitalTwinId: twinId,
      externalId: body.external_id,
      name: body.name,
      type: body.type,
      criticality: body.criticality,
      geometry: body.geometry,
      properties: body.properties,
      connectivity: body.connectivity,
      parentAssetId: body.parent_asset_id,
      locationX: body.location_x,
      locationY: body.location_y,
      locationZ: body.location_z,
      zoneId: body.zone_id,
      createdBy: body.created_by,
    });
  }

  @Get('twins/:twinId/assets')
  @ApiOperation({ summary: 'List assets in digital twin' })
  @ApiParam({ name: 'twinId', description: 'Twin ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'type', required: false, enum: AssetType })
  @ApiQuery({ name: 'status', required: false, enum: AssetStatus })
  @ApiQuery({ name: 'zone_id', required: false })
  @ApiQuery({ name: 'parent_asset_id', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listAssets(
    @Param('twinId') twinId: string,
    @Query('organization_id') organizationId: string,
    @Query('type') type?: AssetType,
    @Query('status') status?: AssetStatus,
    @Query('zone_id') zoneId?: string,
    @Query('parent_asset_id') parentAssetId?: string,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 50,
  ): Promise<{ items: DigitalTwinAssetEntity[]; total: number }> {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.service.listAssets(twinId, { type, status, zoneId, parentAssetId, page, limit }, organizationId);
  }

  @Get('twins/:twinId/assets/hierarchy')
  @ApiOperation({ summary: 'Get asset hierarchy' })
  @ApiParam({ name: 'twinId', description: 'Twin ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'root_asset_id', required: false })
  async getAssetHierarchy(
    @Param('twinId') twinId: string,
    @Query('organization_id') organizationId: string,
    @Query('root_asset_id') rootAssetId?: string,
  ): Promise<DigitalTwinAssetEntity[]> {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.service.getAssetHierarchy(twinId, rootAssetId, organizationId);
  }

  @Get('twins/:twinId/assets/:assetId')
  @ApiOperation({ summary: 'Get asset' })
  @ApiParam({ name: 'twinId', description: 'Twin ID' })
  @ApiParam({ name: 'assetId', description: 'Asset ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async getAsset(
    @Param('twinId') twinId: string,
    @Param('assetId') assetId: string,
    @Query('organization_id') organizationId: string,
  ): Promise<DigitalTwinAssetEntity> {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.service.getAsset(organizationId, twinId, assetId);
  }

  @Put('twins/:twinId/assets/:assetId')
  @ApiOperation({ summary: 'Update asset' })
  @ApiParam({ name: 'twinId', description: 'Twin ID' })
  @ApiParam({ name: 'assetId', description: 'Asset ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'updated_by', required: true })
  async updateAsset(
    @Param('twinId') twinId: string,
    @Param('assetId') assetId: string,
    @Query('organization_id') organizationId: string,
    @Query('updated_by') updatedBy: string,
    @Body() data: any,
  ): Promise<DigitalTwinAssetEntity> {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    if (!updatedBy) throw new BadRequestException('updated_by is required');
    return this.service.updateAsset(twinId, assetId, data, updatedBy, organizationId);
  }

  @Delete('twins/:twinId/assets/:assetId')
  @ApiOperation({ summary: 'Delete asset' })
  @ApiParam({ name: 'twinId', description: 'Twin ID' })
  @ApiParam({ name: 'assetId', description: 'Asset ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteAsset(
    @Param('twinId') twinId: string,
    @Param('assetId') assetId: string,
    @Query('organization_id') organizationId: string,
  ): Promise<void> {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.service.deleteAsset(twinId, assetId, organizationId);
  }

  // ============================================================
  // Simulation Management
  // ============================================================

  @Post('twins/:twinId/simulations')
  @ApiOperation({ summary: 'Create simulation' })
  @ApiParam({ name: 'twinId', description: 'Twin ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiResponse({ status: 201, description: 'Simulation created' })
  async createSimulation(
    @Param('twinId') twinId: string,
    @Query('organization_id') organizationId: string,
    @Body() body: {
      name: string;
      description?: string;
      type: SimulationType;
      mode?: SimulationMode;
      parameters: any;
      configuration?: any;
      created_by: string;
      is_template?: boolean;
      template_id?: string;
      parent_simulation_id?: string;
      tags?: string[];
    },
  ): Promise<DigitalTwinSimulationEntity> {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    if (!body.name) throw new BadRequestException('name is required');
    if (!body.type) throw new BadRequestException('type is required');
    if (!body.parameters) throw new BadRequestException('parameters is required');
    if (!body.created_by) throw new BadRequestException('created_by is required');
    return this.service.createSimulation({
      organizationId,
      digitalTwinId: twinId,
      name: body.name,
      description: body.description,
      type: body.type,
      mode: body.mode,
      parameters: body.parameters,
      configuration: body.configuration,
      createdBy: body.created_by,
      isTemplate: body.is_template,
      templateId: body.template_id,
      parentSimulationId: body.parent_simulation_id,
      tags: body.tags,
    });
  }

  @Get('twins/:twinId/simulations')
  @ApiOperation({ summary: 'List simulations' })
  @ApiParam({ name: 'twinId', description: 'Twin ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'type', required: false, enum: SimulationType })
  @ApiQuery({ name: 'status', required: false, enum: SimulationStatus })
  @ApiQuery({ name: 'is_template', required: false, type: Boolean })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listSimulations(
    @Param('twinId') twinId: string,
    @Query('organization_id') organizationId: string,
    @Query('type') type?: SimulationType,
    @Query('status') status?: SimulationStatus,
    @Query('is_template') isTemplate?: string,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 20,
  ): Promise<{ items: DigitalTwinSimulationEntity[]; total: number }> {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.service.listSimulations(
      twinId,
      { type, status, isTemplate: this.parseOptionalBoolean(isTemplate), page, limit },
      organizationId,
    );
  }

  @Get('twins/:twinId/simulations/:simulationId')
  @ApiOperation({ summary: 'Get simulation' })
  @ApiParam({ name: 'twinId', description: 'Twin ID' })
  @ApiParam({ name: 'simulationId', description: 'Simulation ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async getSimulation(
    @Param('twinId') twinId: string,
    @Param('simulationId') simulationId: string,
    @Query('organization_id') organizationId: string,
  ): Promise<DigitalTwinSimulationEntity> {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.service.getSimulation(organizationId, twinId, simulationId);
  }

  @Post('twins/:twinId/simulations/:simulationId/run')
  @ApiOperation({ summary: 'Run simulation' })
  @ApiParam({ name: 'twinId', description: 'Twin ID' })
  @ApiParam({ name: 'simulationId', description: 'Simulation ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async runSimulation(
    @Param('twinId') twinId: string,
    @Param('simulationId') simulationId: string,
    @Query('organization_id') organizationId: string,
    @Request() req: any,
  ): Promise<DigitalTwinSimulationEntity> {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.service.runSimulation(organizationId, twinId, simulationId, req.user.id);
  }

  @Post('twins/:twinId/simulations/:simulationId/cancel')
  @ApiOperation({ summary: 'Cancel simulation' })
  @ApiParam({ name: 'twinId', description: 'Twin ID' })
  @ApiParam({ name: 'simulationId', description: 'Simulation ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async cancelSimulation(
    @Param('twinId') twinId: string,
    @Param('simulationId') simulationId: string,
    @Query('organization_id') organizationId: string,
  ): Promise<DigitalTwinSimulationEntity> {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.service.cancelSimulation(organizationId, twinId, simulationId);
  }

  // ============================================================
  // Telemetry
  // ============================================================

  @Post('twins/:twinId/telemetry')
  @ApiOperation({ summary: 'Ingest telemetry data' })
  @ApiParam({ name: 'twinId', description: 'Twin ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiResponse({ status: 201, description: 'Telemetry ingested' })
  async ingestTelemetry(
    @Param('twinId') twinId: string,
    @Query('organization_id') organizationId: string,
    @Body() body: {
      asset_id: string;
      metric_name: string;
      metric_value?: number;
      metric_value_text?: string;
      metric_value_json?: any;
      data_type?: TelemetryDataType;
      unit_of_measure?: string;
      quality?: TelemetryQuality;
      metadata?: any;
      timestamp: string;
    },
  ): Promise<DigitalTwinTelemetryEntity> {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    if (!body.asset_id) throw new BadRequestException('asset_id is required');
    if (!body.metric_name) throw new BadRequestException('metric_name is required');
    if (!body.timestamp) throw new BadRequestException('timestamp is required');
    return this.service.ingestTelemetry({
      organizationId,
      digitalTwinId: twinId,
      assetId: body.asset_id,
      metricName: body.metric_name,
      metricValue: body.metric_value,
      metricValueText: body.metric_value_text,
      metricValueJson: body.metric_value_json,
      dataType: body.data_type,
      unitOfMeasure: body.unit_of_measure,
      quality: body.quality,
      metadata: body.metadata,
      timestamp: new Date(body.timestamp),
    });
  }

  @Post('twins/:twinId/telemetry/batch')
  @ApiOperation({ summary: 'Ingest telemetry batch' })
  @ApiParam({ name: 'twinId', description: 'Twin ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiResponse({ status: 201, description: 'Telemetry batch ingested' })
  async ingestTelemetryBatch(
    @Param('twinId') twinId: string,
    @Query('organization_id') organizationId: string,
    @Body() body: Array<{
      asset_id: string;
      metric_name: string;
      metric_value?: number;
      metric_value_text?: string;
      metric_value_json?: any;
      data_type?: TelemetryDataType;
      unit_of_measure?: string;
      quality?: TelemetryQuality;
      metadata?: any;
      timestamp: string;
    }>,
  ): Promise<DigitalTwinTelemetryEntity[]> {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    if (!Array.isArray(body)) throw new BadRequestException('Telemetry batch must be an array');
    if (body.length > 5000) throw new BadRequestException('Telemetry batch cannot exceed 5000 items');
    if (body.some((item) => !item || typeof item !== 'object' || Array.isArray(item))) {
      throw new BadRequestException('Every telemetry batch item must be an object');
    }
    const dtOS = body.map(item => ({
      organizationId,
      digitalTwinId: twinId,
      assetId: item.asset_id,
      metricName: item.metric_name,
      metricValue: item.metric_value,
      metricValueText: item.metric_value_text,
      metricValueJson: item.metric_value_json,
      dataType: item.data_type,
      unitOfMeasure: item.unit_of_measure,
      quality: item.quality,
      metadata: item.metadata,
      timestamp: new Date(item.timestamp),
    }));
    return this.service.ingestTelemetryBatch(dtOS);
  }

  @Get('twins/:twinId/telemetry')
  @ApiOperation({ summary: 'Query telemetry data' })
  @ApiParam({ name: 'twinId', description: 'Twin ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'asset_ids', required: false, type: [String] })
  @ApiQuery({ name: 'metric_names', required: false, type: [String] })
  @ApiQuery({ name: 'from', required: true })
  @ApiQuery({ name: 'to', required: true })
  @ApiQuery({ name: 'quality', required: false, enum: TelemetryQuality })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  @ApiQuery({ name: 'order', required: false, enum: ['ASC', 'DESC'] })
  async queryTelemetry(
    @Param('twinId') twinId: string,
    @Query('organization_id') organizationId: string,
    @Query('asset_ids') assetIds?: string[],
    @Query('metric_names') metricNames?: string[],
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('quality') quality?: TelemetryQuality,
    @Query('limit') limit: number = 1000,
    @Query('offset') offset: number = 0,
    @Query('order') order: 'ASC' | 'DESC' = 'DESC',
  ): Promise<DigitalTwinTelemetryEntity[]> {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    if (!from || !to) throw new BadRequestException('from and to are required');
    return this.service.queryTelemetry(twinId, {
      assetIds,
      metricNames,
      from: new Date(from),
      to: new Date(to),
      quality,
      limit,
      offset,
      order,
    }, organizationId);
  }

  @Get('twins/:twinId/telemetry/latest')
  @ApiOperation({ summary: 'Get latest telemetry per asset/metric' })
  @ApiParam({ name: 'twinId', description: 'Twin ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'asset_ids', required: false, type: [String] })
  @ApiQuery({ name: 'metric_names', required: false, type: [String] })
  async getLatestTelemetry(
    @Param('twinId') twinId: string,
    @Query('organization_id') organizationId: string,
    @Query('asset_ids') assetIds?: string[],
    @Query('metric_names') metricNames?: string[],
  ): Promise<DigitalTwinTelemetryEntity[]> {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.service.getLatestTelemetry(twinId, assetIds, metricNames, organizationId);
  }

  @Get('twins/:twinId/telemetry/aggregates')
  @ApiOperation({ summary: 'Get telemetry aggregates' })
  @ApiParam({ name: 'twinId', description: 'Twin ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'asset_id', required: true })
  @ApiQuery({ name: 'metric_name', required: true })
  @ApiQuery({ name: 'window_type', required: true, enum: ['1m', '5m', '15m', '1h', '1d'] })
  @ApiQuery({ name: 'from', required: true })
  @ApiQuery({ name: 'to', required: true })
  async getTelemetryAggregates(
    @Param('twinId') twinId: string,
    @Query('organization_id') organizationId: string,
    @Query('asset_id') assetId: string,
    @Query('metric_name') metricName: string,
    @Query('window_type') windowType: '1m' | '5m' | '15m' | '1h' | '1d',
    @Query('from') from: string,
    @Query('to') to: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    if (!assetId) throw new BadRequestException('asset_id is required');
    if (!metricName) throw new BadRequestException('metric_name is required');
    if (!from || !to) throw new BadRequestException('from and to are required');
    return this.service.getTelemetryAggregates(twinId, assetId, metricName, windowType, new Date(from), new Date(to), organizationId);
  }

  // ============================================================
  // KPIs
  // ============================================================

  @Get('twins/:twinId/kpis')
  @ApiOperation({ summary: 'Calculate KPIs for digital twin' })
  @ApiParam({ name: 'twinId', description: 'Twin ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'from', required: false })
  @ApiQuery({ name: 'to', required: false })
  async calculateKPIs(
    @Param('twinId') twinId: string,
    @Query('organization_id') organizationId: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ): Promise<Record<string, any>> {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.service.calculateKPIs(twinId, {
      from: from ? new Date(from) : undefined,
      to: to ? new Date(to) : undefined,
    }, organizationId);
  }

  // ============================================================
  // Health Check
  // ============================================================

  @Get('health')
  @ApiOperation({ summary: 'Health check' })
  async healthCheck() {
    return {
      status: 'ok',
      module: 'digital-twin',
      timestamp: new Date().toISOString(),
      services: {
        twins: 'available',
        assets: 'available',
        simulations: 'available',
        telemetry: 'available',
        anomalies: 'available',
        kpis: 'available',
      },
    };
  }

  private parseOptionalBoolean(value?: string): boolean | undefined {
    if (value === undefined) return undefined;
    if (value.toLowerCase() === 'true') return true;
    if (value.toLowerCase() === 'false') return false;
    throw new BadRequestException('Boolean query values must be true or false');
  }
}
