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
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { OrganizationContext } from '../iam/decorators/organization-context.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { DataFabricService } from './services/data-fabric.service';
import {
  CreateDataSourceDto,
  UpdateDataSourceDto,
  DataSourceListQueryDto,
  CreateVirtualDatasetDto,
  UpdateVirtualDatasetDto,
  VirtualDatasetListQueryDto,
  CreateQualityRuleDto,
  QualityRuleListQueryDto,
  LineageQueryDto,
  CreatePolicyDto,
  PolicyListQueryDto,
} from './dto/data-fabric.dto';
import { DataSourceStatus, VirtualDatasetStatus, SyncMode } from './entities/data-fabric.entity';

@ApiTags('Universal Data Fabric')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('universal-data-fabric')
export class DataFabricController {
  constructor(private readonly dataFabricService: DataFabricService) {}

  @Post('sources')
  @ApiOperation({ summary: 'Create a new data source' })
  @ApiResponse({ status: 201, description: 'Data source created successfully' })
  async createDataSource(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Body() dto: CreateDataSourceDto,
  ) {
    return this.dataFabricService.createDataSource(organizationId, user.id, dto);
  }

  @Get('sources')
  @ApiOperation({ summary: 'List data sources with filters' })
  @ApiResponse({ status: 200, description: 'List of data sources' })
  async listDataSources(
    @OrganizationContext() organizationId: string,
    @Query() query: DataSourceListQueryDto,
  ) {
    return this.dataFabricService.listDataSources(organizationId, query);
  }

  @Get('sources/statistics')
  @ApiOperation({ summary: 'Get data fabric statistics' })
  @ApiResponse({ status: 200, description: 'Statistics overview' })
  async getStatistics(@OrganizationContext() organizationId: string) {
    return this.dataFabricService.getStatistics(organizationId);
  }

  @Get('sources/:id')
  @ApiOperation({ summary: 'Get data source by ID' })
  @ApiResponse({ status: 200, description: 'Data source details' })
  async getDataSource(
    @OrganizationContext() organizationId: string,
    @Param('id') sourceId: string,
  ) {
    return this.dataFabricService.getDataSource(organizationId, sourceId);
  }

  @Put('sources/:id')
  @ApiOperation({ summary: 'Update data source' })
  @ApiResponse({ status: 200, description: 'Data source updated successfully' })
  async updateDataSource(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Param('id') sourceId: string,
    @Body() dto: UpdateDataSourceDto,
  ) {
    return this.dataFabricService.updateDataSource(organizationId, sourceId, user.id, dto);
  }

  @Delete('sources/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete data source' })
  @ApiResponse({ status: 204, description: 'Data source deleted successfully' })
  async deleteDataSource(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Param('id') sourceId: string,
  ) {
    return this.dataFabricService.deleteDataSource(organizationId, sourceId, user.id);
  }

  @Post('sources/:id/test-connection')
  @ApiOperation({ summary: 'Test data source connection' })
  @ApiResponse({ status: 200, description: 'Connection test result' })
  async testConnection(@Param('id') sourceId: string) {
    return this.dataFabricService.testConnection(sourceId);
  }

  @Post('sources/:id/sync')
  @ApiOperation({ summary: 'Sync data source' })
  @ApiResponse({ status: 200, description: 'Sync result' })
  async syncDataSource(@Param('id') sourceId: string) {
    return this.dataFabricService.syncDataSource(sourceId);
  }

  @Post('sources/:id/discover-schema')
  @ApiOperation({ summary: 'Discover schema from data source' })
  @ApiResponse({ status: 200, description: 'Schema discovered' })
  async discoverSchema(@Param('id') sourceId: string) {
    return this.dataFabricService.discoverSchema(sourceId);
  }

  @Get('sources/:id/sample-data')
  @ApiOperation({ summary: 'Get sample data from table' })
  @ApiResponse({ status: 200, description: 'Sample data' })
  async getSampleData(
    @Param('id') sourceId: string,
    @Query('tableName') tableName: string,
    @Query('limit') limit: number = 100,
  ) {
    return this.dataFabricService.getSampleData(sourceId, tableName, limit);
  }

  @Post('datasets')
  @ApiOperation({ summary: 'Create a new virtual dataset' })
  @ApiResponse({ status: 201, description: 'Virtual dataset created successfully' })
  async createVirtualDataset(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Body() dto: CreateVirtualDatasetDto,
  ) {
    return this.dataFabricService.createVirtualDataset(organizationId, user.id, dto);
  }

  @Get('datasets')
  @ApiOperation({ summary: 'List virtual datasets with filters' })
  @ApiResponse({ status: 200, description: 'List of virtual datasets' })
  async listVirtualDatasets(
    @OrganizationContext() organizationId: string,
    @Query() query: VirtualDatasetListQueryDto,
  ) {
    return this.dataFabricService.listVirtualDatasets(organizationId, query);
  }

  @Get('datasets/:id')
  @ApiOperation({ summary: 'Get virtual dataset by ID' })
  @ApiResponse({ status: 200, description: 'Virtual dataset details' })
  async getVirtualDataset(
    @OrganizationContext() organizationId: string,
    @Param('id') datasetId: string,
  ) {
    return this.dataFabricService.getVirtualDataset(organizationId, datasetId);
  }

  @Put('datasets/:id')
  @ApiOperation({ summary: 'Update virtual dataset' })
  @ApiResponse({ status: 200, description: 'Virtual dataset updated successfully' })
  async updateVirtualDataset(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Param('id') datasetId: string,
    @Body() dto: UpdateVirtualDatasetDto,
  ) {
    return this.dataFabricService.updateVirtualDataset(organizationId, datasetId, user.id, dto);
  }

  @Post('datasets/:id/publish')
  @ApiOperation({ summary: 'Publish virtual dataset (activate)' })
  @ApiResponse({ status: 200, description: 'Dataset published' })
  async publishVirtualDataset(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Param('id') datasetId: string,
  ) {
    return this.dataFabricService.publishVirtualDataset(organizationId, datasetId, user.id);
  }

  @Post('datasets/:id/query')
  @ApiOperation({ summary: 'Execute query on virtual dataset' })
  @ApiResponse({ status: 200, description: 'Query results' })
  async executeQuery(
    @OrganizationContext() organizationId: string,
    @Param('id') datasetId: string,
    @Body() body: { query: string; params?: any[] },
  ) {
    return this.dataFabricService.executeQuery(organizationId, datasetId, body.query, body.params);
  }

  @Post('datasets/:id/materialize')
  @ApiOperation({ summary: 'Materialize virtual dataset' })
  @ApiResponse({ status: 200, description: 'Materialization result' })
  async materializeDataset(@Param('id') datasetId: string) {
    return this.dataFabricService.materializeDataset(datasetId);
  }

  @Post('quality-rules')
  @ApiOperation({ summary: 'Create a data quality rule' })
  @ApiResponse({ status: 201, description: 'Quality rule created successfully' })
  async createQualityRule(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Body() dto: CreateQualityRuleDto,
  ) {
    return this.dataFabricService.createQualityRule(organizationId, user.id, dto);
  }

  @Get('quality-rules')
  @ApiOperation({ summary: 'List quality rules with filters' })
  @ApiResponse({ status: 200, description: 'List of quality rules' })
  async listQualityRules(
    @OrganizationContext() organizationId: string,
    @Query() query: QualityRuleListQueryDto,
  ) {
    return this.dataFabricService.listQualityRules(organizationId, query);
  }

  @Get('quality-rules/:id')
  @ApiOperation({ summary: 'Get quality rule by ID' })
  @ApiResponse({ status: 200, description: 'Quality rule details' })
  async getQualityRule(
    @OrganizationContext() organizationId: string,
    @Param('id') ruleId: string,
  ) {
    return this.dataFabricService.getQualityRule(organizationId, ruleId);
  }

  @Post('quality-rules/:id/run')
  @ApiOperation({ summary: 'Run quality check manually' })
  @ApiResponse({ status: 200, description: 'Quality check result' })
  async runQualityCheck(@Param('id') ruleId: string) {
    return this.dataFabricService.runQualityCheck(ruleId);
  }

  @Get('quality-rules/:id/results')
  @ApiOperation({ summary: 'Get quality check results' })
  @ApiResponse({ status: 200, description: 'List of quality results' })
  async getQualityResults(
    @OrganizationContext() organizationId: string,
    @Param('id') ruleId: string,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 20,
  ) {
    return this.dataFabricService.getQualityResults(organizationId, ruleId, page, limit);
  }

  @Post('lineage')
  @ApiOperation({ summary: 'Get data lineage graph' })
  @ApiResponse({ status: 200, description: 'Lineage graph' })
  async getLineage(
    @OrganizationContext() organizationId: string,
    @Body() dto: LineageQueryDto,
  ) {
    return this.dataFabricService.getLineage(organizationId, dto);
  }

  @Post('lineage/discover')
  @ApiOperation({ summary: 'Discover lineage automatically' })
  @ApiResponse({ status: 200, description: 'Number of lineage links discovered' })
  async discoverLineage(
    @OrganizationContext() organizationId: string,
    @Body() body: { sourceId?: string; datasetId?: string },
  ) {
    const count = await this.dataFabricService.discoverLineage(organizationId, body.sourceId, body.datasetId);
    return { discovered: count };
  }

  @Post('policies')
  @ApiOperation({ summary: 'Create a data policy' })
  @ApiResponse({ status: 201, description: 'Policy created successfully' })
  async createPolicy(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Body() dto: CreatePolicyDto,
  ) {
    return this.dataFabricService.createPolicy(organizationId, user.id, dto);
  }

  @Get('policies')
  @ApiOperation({ summary: 'List data policies with filters' })
  @ApiResponse({ status: 200, description: 'List of policies' })
  async listPolicies(
    @OrganizationContext() organizationId: string,
    @Query() query: PolicyListQueryDto,
  ) {
    return this.dataFabricService.listPolicies(organizationId, query);
  }

  @Get('policies/:id')
  @ApiOperation({ summary: 'Get policy by ID' })
  @ApiResponse({ status: 200, description: 'Policy details' })
  async getPolicy(
    @OrganizationContext() organizationId: string,
    @Param('id') policyId: string,
  ) {
    return this.dataFabricService.getPolicy(organizationId, policyId);
  }

  @Post('policies/evaluate')
  @ApiOperation({ summary: 'Evaluate policies for an action' })
  @ApiResponse({ status: 200, description: 'Policy evaluation results' })
  async evaluatePolicies(
    @OrganizationContext() organizationId: string,
    @Body() body: { entityId: string; entityType: string; action: string; context: any },
  ) {
    return this.dataFabricService.evaluatePolicies(organizationId, body.entityId, body.entityType, body.action, body.context);
  }

  @Post('catalog/sync')
  @ApiOperation({ summary: 'Sync data catalog from sources' })
  @ApiResponse({ status: 200, description: 'Number of new catalog entries' })
  async syncCatalog(@OrganizationContext() organizationId: string) {
    const count = await this.dataFabricService.syncCatalog(organizationId);
    return { newEntries: count };
  }

  @Get('catalog/search')
  @ApiOperation({ summary: 'Search data catalog' })
  @ApiResponse({ status: 200, description: 'Search results' })
  async searchCatalog(
    @OrganizationContext() organizationId: string,
    @Query('q') query: string,
    @Query() filters: any,
  ) {
    return this.dataFabricService.searchCatalog(organizationId, query, filters);
  }
}