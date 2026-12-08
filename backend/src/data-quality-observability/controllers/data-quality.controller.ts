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
  ParseUUIDPipe,
  DefaultValuePipe,
  ParseIntPipe,
  Req,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiParam, ApiQuery } from '@nestjs/swagger';

import { DataQualityService } from '../services/data-quality.service';
import {
  CreateDataAssetDto,
  CreateQualityRuleDto,
  CreateLineageDto,
  CreateIncidentDto,
  CreateAnomalyModelDto,
  CreateDataContractDto,
  CreateDashboardDto,
  DataAssetQueryDto,
  QualityCheckQueryDto,
  LineageQueryDto,
} from '../dto/data-quality.dto';

@ApiTags('Data Quality Observability')
@ApiBearerAuth()
@Controller('data-quality')
export class DataQualityController {
  constructor(private readonly dqoService: DataQualityService) {}

  // ==================== DATA ASSET ENDPOINTS ====================

  @Post('assets')
  @ApiOperation({ summary: 'Create a new data asset' })
  @ApiResponse({ status: 201, description: 'Data asset created successfully' })
  async createDataAsset(@Body() dto: CreateDataAssetDto) {
    return this.dqoService.createDataAsset(dto);
  }

  @Get('assets')
  @ApiOperation({ summary: 'List data assets' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'type', required: false, enum: ['table', 'view', 'stream', 'file', 'api', 'model', 'feature_store', 'data_lake', 'data_warehouse'] })
  @ApiQuery({ name: 'connectionId', required: false })
  @ApiQuery({ name: 'domain', required: false })
  @ApiQuery({ name: 'team', required: false })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  @ApiResponse({ status: 200, description: 'List of data assets' })
  async listDataAssets(
    @Query('search') search?: string,
    @Query('type') type?: string,
    @Query('connectionId') connectionId?: string,
    @Query('domain') domain?: string,
    @Query('team') team?: string,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit?: number,
    @Query('offset', new DefaultValuePipe(0), ParseIntPipe) offset?: number,
  ) {
    return this.dqoService.listDataAssets({ search, type: type as any, connectionId, domain, team, limit, offset });
  }

  @Get('assets/:id')
  @ApiOperation({ summary: 'Get a data asset by ID' })
  @ApiParam({ name: 'id', description: 'Asset ID' })
  @ApiResponse({ status: 200, description: 'Asset details with rules, check results, lineage, incidents' })
  async getDataAsset(@Param('id', ParseUUIDPipe) id: string) {
    return this.dqoService.getDataAsset(id);
  }

  @Post('assets/:id/profile')
  @ApiOperation({ summary: 'Profile a data asset' })
  @ApiParam({ name: 'id', description: 'Asset ID' })
  @ApiResponse({ status: 200, description: 'Asset profiled with updated statistics' })
  async profileDataAsset(@Param('id', ParseUUIDPipe) id: string) {
    return this.dqoService.profileDataAsset(id);
  }

  // ==================== QUALITY RULE ENDPOINTS ====================

  @Post('assets/:assetId/rules')
  @ApiOperation({ summary: 'Create a quality rule for an asset' })
  @ApiParam({ name: 'assetId', description: 'Asset ID' })
  @ApiResponse({ status: 201, description: 'Rule created successfully' })
  async createQualityRule(
    @Param('assetId', ParseUUIDPipe) assetId: string,
    @Body() dto: CreateQualityRuleDto
  ) {
    return this.dqoService.createQualityRule({ ...dto, dataAssetId: assetId });
  }

  @Get('assets/:assetId/rules')
  @ApiOperation({ summary: 'List quality rules for an asset' })
  @ApiParam({ name: 'assetId', description: 'Asset ID' })
  @ApiQuery({ name: 'dimension', required: false, enum: ['completeness', 'uniqueness', 'validity', 'consistency', 'timeliness', 'accuracy', 'integrity'] })
  @ApiQuery({ name: 'status', required: false })
  @ApiResponse({ status: 200, description: 'List of rules' })
  async listQualityRules(
    @Param('assetId', ParseUUIDPipe) assetId: string,
    @Query('dimension') dimension?: string,
    @Query('status') status?: string,
  ) {
    return this.dqoService.listQualityRules(assetId, { dimension: dimension as any, status });
  }

  @Post('rules/:id/run')
  @ApiOperation({ summary: 'Run a quality check' })
  @ApiParam({ name: 'id', description: 'Rule ID' })
  @ApiResponse({ status: 200, description: 'Check result' })
  async runQualityCheck(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { triggeredBy?: string }
  ) {
    return this.dqoService.runQualityCheck(id, body.triggeredBy || 'manual');
  }

  @Get('rules/:id')
  @ApiOperation({ summary: 'Get a quality rule by ID' })
  @ApiParam({ name: 'id', description: 'Rule ID' })
  @ApiResponse({ status: 200, description: 'Rule details with check results' })
  async getQualityRule(@Param('id', ParseUUIDPipe) id: string) {
    return this.dqoService.getQualityRule(id);
  }

  @Get('assets/:assetId/check-results')
  @ApiOperation({ summary: 'Get quality check results for an asset' })
  @ApiParam({ name: 'assetId', description: 'Asset ID' })
  @ApiQuery({ name: 'ruleId', required: false })
  @ApiQuery({ name: 'status', required: false, enum: ['passed', 'failed', 'warning', 'skipped', 'error'] })
  @ApiQuery({ name: 'from', required: false, type: String })
  @ApiQuery({ name: 'to', required: false, type: String })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  @ApiResponse({ status: 200, description: 'List of check results' })
  async getCheckResults(
    @Param('assetId', ParseUUIDPipe) assetId: string,
    @Query('ruleId') ruleId?: string,
    @Query('status') status?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('limit', new DefaultValuePipe(100), ParseIntPipe) limit?: number,
    @Query('offset', new DefaultValuePipe(0), ParseIntPipe) offset?: number,
  ) {
    // Would need repository method
    return [];
  }

  // ==================== LINEAGE ENDPOINTS ====================

  @Post('lineage')
  @ApiOperation({ summary: 'Create a lineage relationship' })
  @ApiResponse({ status: 201, description: 'Lineage created successfully' })
  async createLineage(@Body() dto: CreateLineageDto) {
    return this.dqoService.createLineage(dto);
  }

  @Post('lineage/query')
  @ApiOperation({ summary: 'Query data lineage' })
  @ApiResponse({ status: 200, description: 'Lineage graph with nodes and edges' })
  async queryLineage(@Body() dto: LineageQueryDto) {
    return this.dqoService.getLineage(dto);
  }

  // ==================== INCIDENT ENDPOINTS ====================

  @Post('incidents')
  @ApiOperation({ summary: 'Create a data quality incident' })
  @ApiResponse({ status: 201, description: 'Incident created successfully' })
  async createIncident(@Body() dto: CreateIncidentDto) {
    return this.dqoService.createIncident(dto);
  }

  @Post('incidents/:id/resolve')
  @ApiOperation({ summary: 'Resolve an incident' })
  @ApiParam({ name: 'id', description: 'Incident ID' })
  @ApiResponse({ status: 200, description: 'Incident resolved' })
  async resolveIncident(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { resolution: any }
  ) {
    return this.dqoService.resolveIncident(id, body.resolution);
  }

  @Get('assets/:assetId/incidents')
  @ApiOperation({ summary: 'List incidents for an asset' })
  @ApiParam({ name: 'assetId', description: 'Asset ID' })
  @ApiQuery({ name: 'status', required: false, enum: ['open', 'investigating', 'resolved', 'closed', 'false_positive'] })
  @ApiQuery({ name: 'severity', required: false, enum: ['info', 'warning', 'critical'] })
  @ApiResponse({ status: 200, description: 'List of incidents' })
  async listIncidents(
    @Param('assetId', ParseUUIDPipe) assetId: string,
    @Query('status') status?: string,
    @Query('severity') severity?: string,
  ) {
    // Would need repository method
    return [];
  }

  // ==================== ANOMALY DETECTION ENDPOINTS ====================

  @Post('anomaly-models')
  @ApiOperation({ summary: 'Create an anomaly detection model' })
  @ApiResponse({ status: 201, description: 'Model created and training started' })
  async createAnomalyModel(@Body() dto: CreateAnomalyModelDto) {
    return this.dqoService.createAnomalyModel(dto);
  }

  @Post('anomaly-models/:id/detect')
  @ApiOperation({ summary: 'Run anomaly detection' })
  @ApiParam({ name: 'id', description: 'Model ID' })
  @ApiResponse({ status: 200, description: 'Anomaly detection results' })
  async detectAnomalies(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { data: any[] }
  ) {
    return this.dqoService.detectAnomalies(id, body.data);
  }

  @Get('assets/:assetId/anomaly-models')
  @ApiOperation({ summary: 'List anomaly models for an asset' })
  @ApiParam({ name: 'assetId', description: 'Asset ID' })
  @ApiResponse({ status: 200, description: 'List of models' })
  async listAnomalyModels(@Param('assetId', ParseUUIDPipe) assetId: string) {
    // Would need repository method
    return [];
  }

  // ==================== DATA CONTRACT ENDPOINTS ====================

  @Post('data-contracts')
  @ApiOperation({ summary: 'Create a data contract' })
  @ApiResponse({ status: 201, description: 'Contract created successfully' })
  async createDataContract(@Body() dto: CreateDataContractDto) {
    return this.dqoService.createDataContract(dto);
  }

  @Post('data-contracts/:id/validate')
  @ApiOperation({ summary: 'Validate a data contract' })
  @ApiParam({ name: 'id', description: 'Contract ID' })
  @ApiResponse({ status: 200, description: 'Validation result' })
  async validateDataContract(@Param('id', ParseUUIDPipe) id: string) {
    return this.dqoService.validateDataContract(id);
  }

  // ==================== DASHBOARD ENDPOINTS ====================

  @Post('dashboards')
  @ApiOperation({ summary: 'Create a quality dashboard' })
  @ApiResponse({ status: 201, description: 'Dashboard created successfully' })
  async createDashboard(@Body() dto: CreateDashboardDto) {
    return this.dqoService.createDashboard(dto);
  }

  @Get('dashboards')
  @ApiOperation({ summary: 'List quality dashboards' })
  @ApiQuery({ name: 'owner', required: false })
  @ApiQuery({ name: 'team', required: false })
  @ApiResponse({ status: 200, description: 'List of dashboards' })
  async listDashboards(
    @Query('owner') owner?: string,
    @Query('team') team?: string,
  ) {
    // Would need repository method
    return [];
  }
}