import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Patch,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  UseGuards,
  Req,
  ParseUUIDPipe,
  DefaultValuePipe,
  ParseIntPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { BiService } from './bi.service';
import { BiDashboard } from './entities/bi-dashboard.entity';
import { BiReport } from './entities/bi-report.entity';
import { BiDataset } from './entities/bi-dataset.entity';
import {
  DashboardLayoutType,
  WidgetType,
  DataSourceType,
  BiWidget,
  BiGlobalFilter,
} from './entities/bi-dashboard.entity';
import {
  ReportFormat,
  ReportScheduleFrequency,
  ReportStatus,
  DeliveryMethod,
  BiReportLayout,
  BiReportSection,
  BiReportParameter,
  BiReportDataSource,
  BiReportSchedule,
  BiReportDelivery,
  BiRunResult,
} from './entities/bi-report.entity';
import {
  DatasetType,
  DatasetStatus,
  DataSourceConnectorType,
  BiDataConnector,
  BiDatasetSchema,
  BiDatasetTransformation,
} from './entities/bi-dataset.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { User } from '../iam/entities/user.entity';

@ApiTags('Business Intelligence')
@ApiBearerAuth()
@Controller('api/v1/private/bi')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class BiController {
  constructor(private readonly biService: BiService) {}

  // ==================== DASHBOARD ENDPOINTS ====================

  @Post('dashboards')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Create a new BI dashboard' })
  @ApiResponse({ status: 201, type: BiDashboard })
  async createDashboard(
    @Req() req: any,
    @CurrentUser() user: User,
    @Body() body: {
      name: string;
      description?: string;
      layout?: { type?: DashboardLayoutType; columns?: number; rowHeight?: number; gap?: number; breakpoints?: Record<string, number> };
      widgets?: BiWidget[];
      globalFilters?: BiGlobalFilter[];
      theme?: { mode?: 'light' | 'dark' | 'auto'; primaryColor?: string; backgroundColor?: string; fontFamily?: string; borderRadius?: number };
      isPublic?: boolean;
      settings?: { autoRefresh?: number; timezone?: string; dateFormat?: string; numberFormat?: string; cacheTTL?: number };
      permissions?: { view?: string[]; edit?: string[]; admin?: string[] };
    },
  ): Promise<BiDashboard> {
    return this.biService.createDashboard(req.orgId, user.id, body);
  }

  @Get('dashboards')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List BI dashboards' })
  @ApiQuery({ name: 'includePublic', required: false, type: Boolean })
  @ApiQuery({ name: 'includeSystem', required: false, type: Boolean })
  @ApiQuery({ name: 'status', required: false, enum: ['active', 'inactive', 'all'] })
  @ApiQuery({ name: 'createdByMe', required: false, type: Boolean })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'sortBy', required: false, enum: ['name', 'created_at', 'updated_at', 'view_count'] })
  @ApiQuery({ name: 'sortOrder', required: false, enum: ['ASC', 'DESC'] })
  async getDashboards(
    @Req() req: any,
    @CurrentUser() user: User,
    @Query('includePublic') includePublic?: boolean,
    @Query('includeSystem') includeSystem?: boolean,
    @Query('status') status?: 'active' | 'inactive' | 'all',
    @Query('createdByMe') createdByMe?: boolean,
    @Query('search') search?: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page?: number,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit?: number,
    @Query('sortBy') sortBy?: 'name' | 'created_at' | 'updated_at' | 'view_count',
    @Query('sortOrder') sortOrder?: 'ASC' | 'DESC',
  ) {
    return this.biService.getDashboards(req.orgId, user.id, {
      includePublic,
      includeSystem,
      status,
      createdByMe,
      search,
      page,
      limit,
      sortBy,
      sortOrder,
    });
  }

  @Get('dashboards/:id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a BI dashboard by ID' })
  @ApiResponse({ status: 200, type: BiDashboard })
  async getDashboard(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<BiDashboard> {
    return this.biService.getDashboardById(req.orgId, id, user.id);
  }

  @Put('dashboards/:id')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Update a BI dashboard' })
  @ApiResponse({ status: 200, type: BiDashboard })
  async updateDashboard(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Partial<BiDashboard>,
  ): Promise<BiDashboard> {
    return this.biService.updateDashboard(req.orgId, id, user.id, body);
  }

  @Delete('dashboards/:id')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a BI dashboard' })
  async deleteDashboard(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.biService.deleteDashboard(req.orgId, id, user.id);
  }

  @Post('dashboards/:id/clone')
  @Roles('owner', 'admin', 'member')
  @ApiOperation({ summary: 'Clone a BI dashboard' })
  @ApiResponse({ status: 201, type: BiDashboard })
  async cloneDashboard(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body('name') name?: string,
  ): Promise<BiDashboard> {
    return this.biService.cloneDashboard(req.orgId, id, user.id, name);
  }

  // ==================== WIDGET ENDPOINTS ====================

  @Post('dashboards/:id/widgets')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Add a widget to a dashboard' })
  @ApiResponse({ status: 200, type: BiDashboard })
  async addWidget(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) dashboardId: string,
    @Body() widget: Omit<BiWidget, 'id'>,
  ): Promise<BiDashboard> {
    return this.biService.addWidget(req.orgId, dashboardId, user.id, widget);
  }

  @Put('dashboards/:id/widgets/:widgetId')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Update a widget' })
  @ApiResponse({ status: 200, type: BiDashboard })
  async updateWidget(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) dashboardId: string,
    @Param('widgetId') widgetId: string,
    @Body() widgetData: Partial<BiWidget>,
  ): Promise<BiDashboard> {
    return this.biService.updateWidget(req.orgId, dashboardId, widgetId, user.id, widgetData);
  }

  @Delete('dashboards/:id/widgets/:widgetId')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove a widget from a dashboard' })
  async removeWidget(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) dashboardId: string,
    @Param('widgetId') widgetId: string,
  ): Promise<BiDashboard> {
    return this.biService.removeWidget(req.orgId, dashboardId, widgetId, user.id);
  }

  @Put('dashboards/:id/widgets/reorder')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Reorder widgets on a dashboard' })
  @ApiResponse({ status: 200, type: BiDashboard })
  async reorderWidgets(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) dashboardId: string,
    @Body('widgetOrder') widgetOrder: string[],
  ): Promise<BiDashboard> {
    return this.biService.reorderWidgets(req.orgId, dashboardId, user.id, widgetOrder);
  }

  // ==================== DATA SOURCE EXECUTION ====================

  @Post('dashboards/:id/widgets/:widgetId/execute')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Execute a widget data source' })
  async executeWidgetDataSource(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) dashboardId: string,
    @Param('widgetId') widgetId: string,
    @Body() body: { parameters?: Record<string, any> },
  ) {
    const dashboard = await this.biService.getDashboardById(req.orgId, dashboardId, user.id);
    const widget = dashboard.widgets.find(w => w.id === widgetId);
    if (!widget) {
      throw new Error('Widget not found');
    }
    return this.biService.executeDataSource(req.orgId, widget.dataSource, body.parameters || {}, user.id);
  }

  @Post('data-sources/execute')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Execute an ad-hoc data source' })
  async executeDataSource(
    @Req() req: any,
    @CurrentUser() user: User,
    @Body() body: {
      dataSource: {
        id: string;
        type: DataSourceType;
        name: string;
        config: any;
        transformations?: any[];
        schema?: any[];
      };
      parameters?: Record<string, any>;
    },
  ) {
    return this.biService.executeDataSource(req.orgId, body.dataSource, body.parameters || {}, user.id);
  }

  // ==================== REPORT ENDPOINTS ====================

  @Post('reports')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Create a new BI report' })
  @ApiResponse({ status: 201, type: BiReport })
  async createReport(
    @Req() req: any,
    @CurrentUser() user: User,
    @Body() body: {
      name: string;
      description?: string;
      layout: BiReportLayout;
      sections: BiReportSection[];
      parameters?: BiReportParameter[];
      dataSources?: BiReportDataSource[];
      schedule?: Partial<BiReportSchedule>;
      deliveries?: BiReportDelivery[];
      branding?: { primaryColor?: string; secondaryColor?: string; fontFamily?: string; fontSize?: number; logoUrl?: string };
      settings?: { pageSize?: 'A4' | 'Letter' | 'Legal'; orientation?: 'portrait' | 'landscape'; margins?: { top: number; right: number; bottom: number; left: number } };
      permissions?: { view?: string[]; edit?: string[]; run?: string[]; schedule?: string[]; admin?: string[] };
    },
  ): Promise<BiReport> {
    return this.biService.createReport(req.orgId, user.id, body);
  }

  @Get('reports')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List BI reports' })
  @ApiQuery({ name: 'status', required: false, enum: ['draft', 'active', 'archived', 'scheduled', 'running', 'completed', 'failed', 'all'] })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'sortBy', required: false, enum: ['name', 'created_at', 'updated_at', 'last_run_at'] })
  @ApiQuery({ name: 'sortOrder', required: false, enum: ['ASC', 'DESC'] })
  async getReports(
    @Req() req: any,
    @CurrentUser() user: User,
    @Query('status') status?: ReportStatus | 'all',
    @Query('search') search?: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page?: number,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit?: number,
    @Query('sortBy') sortBy?: 'name' | 'created_at' | 'updated_at' | 'last_run_at',
    @Query('sortOrder') sortOrder?: 'ASC' | 'DESC',
  ) {
    return this.biService.getReports(req.orgId, user.id, { status, search, page, limit, sortBy, sortOrder });
  }

  @Get('reports/:id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a BI report by ID' })
  @ApiResponse({ status: 200, type: BiReport })
  async getReport(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<BiReport> {
    return this.biService.getReportById(req.orgId, id, user.id);
  }

  @Post('reports/:id/run')
  @Roles('owner', 'admin', 'member')
  @ApiOperation({ summary: 'Run a BI report' })
  @ApiResponse({ status: 200, description: 'Report execution result' })
  async runReport(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { parameters?: Record<string, any>; format?: ReportFormat },
  ): Promise<BiRunResult> {
    return this.biService.runReport(req.orgId, id, user.id, body.parameters || {}, body.format || ReportFormat.PDF);
  }

  @Get('reports/:id/runs')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get report run history' })
  async getReportRuns(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page?: number,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit?: number,
  ) {
    const report = await this.biService.getReportById(req.orgId, id, user.id);
    // Return run history from report.last_run_result and potentially a separate runs table
    return { data: report.last_run_result ? [report.last_run_result] : [], total: report.last_run_result ? 1 : 0, page, limit };
  }

  // ==================== DATASET ENDPOINTS ====================

  @Post('datasets')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Create a new BI dataset' })
  @ApiResponse({ status: 201, type: BiDataset })
  async createDataset(
    @Req() req: any,
    @CurrentUser() user: User,
    @Body() body: {
      name: string;
      description?: string;
      connector: BiDataConnector;
      schema?: Partial<BiDatasetSchema>;
      transformations?: BiDatasetTransformation[];
      partitioning?: { enabled?: boolean; strategy?: 'time' | 'hash' | 'range' | 'list' | 'none'; field?: string };
      caching?: { enabled?: boolean; strategy?: 'full' | 'partial' | 'lru' | 'lfu' | 'ttl' | 'adaptive'; ttl?: number; maxSize?: number };
      incremental?: { enabled?: boolean; strategy?: 'append' | 'merge' | 'upsert' | 'scd1' | 'scd2' | 'scd3' | 'custom'; keyFields?: string[]; batchSize?: number };
      quality?: { enabled?: boolean; rules?: any[]; threshold?: any };
      documentation?: { markdown?: string; businessGlossary?: any[]; dataDictionary?: any[]; examples?: any[] };
      type?: DatasetType;
      tags?: string[];
      permissions?: { view?: string[]; edit?: string[]; execute?: string[]; admin?: string[] };
    },
  ): Promise<BiDataset> {
    return this.biService.createDataset(req.orgId, user.id, body);
  }

  @Get('datasets')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List BI datasets' })
  @ApiQuery({ name: 'status', required: false, enum: ['draft', 'active', 'deprecated', 'archived', 'error', 'all'] })
  @ApiQuery({ name: 'connectorType', required: false, enum: Object.values(DataSourceConnectorType) })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'sortBy', required: false, enum: ['name', 'created_at', 'updated_at', 'last_refreshed_at'] })
  @ApiQuery({ name: 'sortOrder', required: false, enum: ['ASC', 'DESC'] })
  async getDatasets(
    @Req() req: any,
    @CurrentUser() user: User,
    @Query('status') status?: DatasetStatus | 'all',
    @Query('connectorType') connectorType?: DataSourceConnectorType,
    @Query('search') search?: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page?: number,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit?: number,
    @Query('sortBy') sortBy?: 'name' | 'created_at' | 'updated_at' | 'last_refreshed_at',
    @Query('sortOrder') sortOrder?: 'ASC' | 'DESC',
  ) {
    return this.biService.getDatasets(req.orgId, user.id, { status, connectorType, search, page, limit, sortBy, sortOrder });
  }

  @Get('datasets/:id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a BI dataset by ID' })
  @ApiResponse({ status: 200, type: BiDataset })
  async getDataset(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<BiDataset> {
    const dataset = await this.biService['datasetRepo'].findOne({
      where: { id, organization_id: req.orgId },
    });
    if (!dataset) throw new Error('Dataset not found');
    return dataset;
  }

  @Post('datasets/:id/refresh')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Refresh a BI dataset' })
  async refreshDataset(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { full?: boolean; partition?: string },
  ) {
    return this.biService.refreshDataset(req.orgId, id, user.id, body);
  }

  // ==================== UTILITY ENDPOINTS ====================

  @Get('widget-types')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get available widget types' })
  getWidgetTypes(): { value: WidgetType; label: string; category: string; icon: string }[] {
    return [
      { value: WidgetType.KPI_CARD, label: 'KPI Card', category: 'KPI', icon: 'DashboardOutlined' },
      { value: WidgetType.LINE_CHART, label: 'Line Chart', category: 'Charts', icon: 'LineChartOutlined' },
      { value: WidgetType.BAR_CHART, label: 'Bar Chart', category: 'Charts', icon: 'BarChartOutlined' },
      { value: WidgetType.PIE_CHART, label: 'Pie Chart', category: 'Charts', icon: 'PieChartOutlined' },
      { value: WidgetType.AREA_CHART, label: 'Area Chart', category: 'Charts', icon: 'AreaChartOutlined' },
      { value: WidgetType.SCATTER_PLOT, label: 'Scatter Plot', category: 'Charts', icon: 'DotChartOutlined' },
      { value: WidgetType.HEATMAP, label: 'Heatmap', category: 'Charts', icon: 'HeatMapOutlined' },
      { value: WidgetType.TABLE, label: 'Table', category: 'Data', icon: 'TableOutlined' },
      { value: WidgetType.PIVOT_TABLE, label: 'Pivot Table', category: 'Data', icon: 'TableOutlined' },
      { value: WidgetType.GAUGE, label: 'Gauge', category: 'KPI', icon: 'DashboardOutlined' },
      { value: WidgetType.FUNNEL, label: 'Funnel', category: 'Charts', icon: 'FunnelPlotOutlined' },
      { value: WidgetType.TREEMAP, label: 'Treemap', category: 'Charts', icon: 'BlockOutlined' },
      { value: WidgetType.SANKEY, label: 'Sankey', category: 'Charts', icon: 'BranchOutlined' },
      { value: WidgetType.GEO_MAP, label: 'Geo Map', category: 'Maps', icon: 'GlobalOutlined' },
      { value: WidgetType.TEXT, label: 'Text', category: 'Content', icon: 'FileTextOutlined' },
      { value: WidgetType.IMAGE, label: 'Image', category: 'Content', icon: 'PictureOutlined' },
      { value: WidgetType.IFRAME, label: 'Iframe', category: 'Content', icon: 'WindowOutlined' },
      { value: WidgetType.CUSTOM, label: 'Custom', category: 'Advanced', icon: 'CodeOutlined' },
    ];
  }

  @Get('data-source-types')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get available data source types' })
  getDataSourceTypes(): { value: DataSourceType; label: string; description: string }[] {
    return [
      { value: DataSourceType.SQL_QUERY, label: 'SQL Query', description: 'Execute SQL queries against the database' },
      { value: DataSourceType.REST_API, label: 'REST API', description: 'Fetch data from REST endpoints' },
      { value: DataSourceType.GRAPHQL, label: 'GraphQL', description: 'Query GraphQL APIs' },
      { value: DataSourceType.CUSTOM_FUNCTION, label: 'Custom Function', description: 'Execute serverless functions' },
    ];
  }

  @Get('report-formats')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get available report export formats' })
  getReportFormats(): { value: ReportFormat; label: string; description: string }[] {
    return [
      { value: ReportFormat.PDF, label: 'PDF', description: 'Portable Document Format' },
      { value: ReportFormat.EXCEL, label: 'Excel', description: 'Microsoft Excel Spreadsheet' },
      { value: ReportFormat.CSV, label: 'CSV', description: 'Comma-Separated Values' },
      { value: ReportFormat.JSON, label: 'JSON', description: 'JavaScript Object Notation' },
      { value: ReportFormat.HTML, label: 'HTML', description: 'HyperText Markup Language' },
      { value: ReportFormat.POWERPOINT, label: 'PowerPoint', description: 'Microsoft PowerPoint Presentation' },
    ];
  }

  @Get('connector-types')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get available data connector types' })
  getConnectorTypes(): { value: DataSourceConnectorType; label: string; category: string }[] {
    return [
      { value: DataSourceConnectorType.POSTGRESQL, label: 'PostgreSQL', category: 'Databases' },
      { value: DataSourceConnectorType.MYSQL, label: 'MySQL', category: 'Databases' },
      { value: DataSourceConnectorType.SQLSERVER, label: 'SQL Server', category: 'Databases' },
      { value: DataSourceConnectorType.ORACLE, label: 'Oracle', category: 'Databases' },
      { value: DataSourceConnectorType.REDSHIFT, label: 'Amazon Redshift', category: 'Data Warehouses' },
      { value: DataSourceConnectorType.SNOWFLAKE, label: 'Snowflake', category: 'Data Warehouses' },
      { value: DataSourceConnectorType.BIGQUERY, label: 'Google BigQuery', category: 'Data Warehouses' },
      { value: DataSourceConnectorType.DATABRICKS, label: 'Databricks', category: 'Data Warehouses' },
      { value: DataSourceConnectorType.ELASTICSEARCH, label: 'Elasticsearch', category: 'Search' },
      { value: DataSourceConnectorType.MONGODB, label: 'MongoDB', category: 'Databases' },
      { value: DataSourceConnectorType.REDIS, label: 'Redis', category: 'Cache' },
      { value: DataSourceConnectorType.REST_API, label: 'REST API', category: 'APIs' },
      { value: DataSourceConnectorType.GRAPHQL, label: 'GraphQL', category: 'APIs' },
      { value: DataSourceConnectorType.KAFKA, label: 'Apache Kafka', category: 'Streaming' },
      { value: DataSourceConnectorType.S3, label: 'Amazon S3', category: 'Object Storage' },
      { value: DataSourceConnectorType.CUSTOM, label: 'Custom', category: 'Other' },
    ];
  }
}