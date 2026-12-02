import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
  HttpCode,
  HttpStatus,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';

import { RealtimeAnalyticsService } from '../services/realtime-analytics.service';
import {
  DataSourceEntity,
  MetricEntity,
  MetricValueEntity,
  AlertRuleEntity,
  AlertEntity,
  DashboardEntity,
  DashboardWidgetEntity,
  ReportEntity,
  ReportExecutionEntity,
  QueryEntity,
  DataLineageEntity,
  AnomalyEntity,
  MLModelEntity,
  ExportEntity,
  DataSourceType,
  DataSourceStatus,
  MetricType,
  AggregationType,
  TimeGranularity,
  AlertSeverity,
  AlertStatus,
  AlertConditionType,
  AlertRuleStatus,
  DashboardStatus,
  WidgetType,
  SharePermission,
  ReportStatus,
  ReportExecutionStatus,
  QueryStatus,
  LineageType,
  AnomalyType,
  MLModelType,
  MLModelStatus,
  ExportFormat,
  ExportStatus,
} from '../entities/analytics.entity';

@ApiTags('Real-time Analytics Engine')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/analytics-engine')
export class RealtimeAnalyticsController {
  constructor(private readonly service: RealtimeAnalyticsService) {}

  // ==================== DATA SOURCE MANAGEMENT ====================

  @Post('data-sources')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Create a new data source' })
  @ApiResponse({ status: 201, type: DataSourceEntity })
  async createDataSource(
    @Body() data: {
      name: string;
      description?: string;
      type: DataSourceType;
      configuration: Record<string, any>;
      credentials?: Record<string, any>;
      syncIntervalMinutes?: number;
    },
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<DataSourceEntity> {
    return this.service.createDataSource(req.user.organizationId, data, user.id);
  }

  @Get('data-sources')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'List data sources' })
  @ApiResponse({ status: 200, type: [DataSourceEntity] })
  @ApiQuery({ name: 'type', required: false, enum: DataSourceType })
  @ApiQuery({ name: 'status', required: false, enum: DataSourceStatus })
  async getDataSources(
    @Query('type') type?: DataSourceType,
    @Query('status') status?: DataSourceStatus,
    @Request() req?: any,
  ): Promise<DataSourceEntity[]> {
    return this.service.getDataSources(req.user.organizationId, type, status);
  }

  @Get('data-sources/:id')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a data source by ID' })
  @ApiResponse({ status: 200, type: DataSourceEntity })
  async getDataSource(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req?: any,
  ): Promise<DataSourceEntity> {
    return this.service.getDataSource(id, req.user.organizationId);
  }

  @Put('data-sources/:id')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Update a data source' })
  @ApiResponse({ status: 200, type: DataSourceEntity })
  async updateDataSource(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: Partial<DataSourceEntity>,
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<DataSourceEntity> {
    return this.service.updateDataSource(id, req.user.organizationId, data, user.id);
  }

  @Delete('data-sources/:id')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Delete a data source' })
  @ApiResponse({ status: 204 })
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteDataSource(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<void> {
    return this.service.deleteDataSource(req.user.organizationId, id, user.id);
  }

  @Post('data-sources/:id/test')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Test a data source connection' })
  @ApiResponse({ status: 200 })
  async testDataSource(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req?: any,
  ) {
    return this.service.testDataSource(id, req.user.organizationId);
  }

  @Post('data-sources/:id/sync')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Manually sync a data source' })
  @ApiResponse({ status: 200 })
  async syncDataSource(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req?: any,
  ) {
    return this.service.syncDataSource(id, req.user.organizationId);
  }

  // ==================== METRIC MANAGEMENT ====================

  @Post('metrics')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Create a new metric' })
  @ApiResponse({ status: 201, type: MetricEntity })
  async createMetric(
    @Body() data: {
      name: string;
      description?: string;
      type: MetricType;
      unit: string;
      dataSourceId?: string;
      definition?: Record<string, any>;
      query?: Record<string, any>;
      dimensions?: Record<string, any>;
    },
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<MetricEntity> {
    return this.service.createMetric(req.user.organizationId, data, user.id);
  }

  @Get('metrics')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'List metrics' })
  @ApiResponse({ status: 200, type: [MetricEntity] })
  @ApiQuery({ name: 'dataSourceId', required: false })
  @ApiQuery({ name: 'isActive', required: false, type: Boolean })
  async getMetrics(
    @Query('dataSourceId') dataSourceId?: string,
    @Query('isActive') isActive?: boolean,
    @Request() req?: any,
  ): Promise<MetricEntity[]> {
    return this.service.getMetrics(req.user.organizationId, dataSourceId, isActive);
  }

  @Get('metrics/:id')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a metric by ID' })
  @ApiResponse({ status: 200, type: MetricEntity })
  async getMetric(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req?: any,
  ): Promise<MetricEntity> {
    return this.service.getMetric(id, req.user.organizationId);
  }

  @Put('metrics/:id')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Update a metric' })
  @ApiResponse({ status: 200, type: MetricEntity })
  async updateMetric(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: Partial<MetricEntity>,
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<MetricEntity> {
    return this.service.updateMetric(id, req.user.organizationId, data, user.id);
  }

  @Delete('metrics/:id')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Delete a metric' })
  @ApiResponse({ status: 204 })
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteMetric(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<void> {
    return this.service.deleteMetric(req.user.organizationId, id, user.id);
  }

  // ==================== METRIC VALUES ====================

  @Post('metrics/ingest')
  @Roles('admin', 'owner', 'manager', 'member')
  @ApiOperation({ summary: 'Ingest metric values (batch)' })
  @ApiResponse({ status: 200 })
  async ingestMetricValues(
    @Body() data: {
      values: Array<{
        metricId: string;
        value: number;
        timestamp: Date;
        dimensions?: Record<string, any>;
        granularity?: TimeGranularity;
      }>;
    },
    @Request() req?: any,
  ) {
    return this.service.ingestMetricValues(req.user.organizationId, data.values);
  }

  @Get('metrics/:id/values')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'Get metric values' })
  @ApiResponse({ status: 200, type: [MetricValueEntity] })
  @ApiQuery({ name: 'startDate', required: true })
  @ApiQuery({ name: 'endDate', required: true })
  @ApiQuery({ name: 'granularity', required: false, enum: TimeGranularity })
  @ApiQuery({ name: 'dimensions', required: false })
  @ApiQuery({ name: 'aggregation', required: false, enum: AggregationType })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getMetricValues(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
    @Query('granularity') granularity?: TimeGranularity,
    @Query('dimensions') dimensions?: string,
    @Query('aggregation') aggregation?: AggregationType,
    @Query('limit') limit?: number,
    @Request() req?: any,
  ): Promise<MetricValueEntity[] | Array<{ timestamp: Date; value: number }>> {
    const options = {
      startDate: new Date(startDate),
      endDate: new Date(endDate),
      granularity,
      dimensions: dimensions ? JSON.parse(dimensions) : undefined,
      aggregation,
      limit,
    };

    if (aggregation && granularity) {
      return this.service.getAggregatedMetricValues(id, req.user.organizationId, options as any);
    }

    return this.service.getMetricValues(id, req.user.organizationId, options);
  }

  // ==================== ALERT MANAGEMENT ====================

  @Post('alert-rules')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Create an alert rule' })
  @ApiResponse({ status: 201, type: AlertRuleEntity })
  async createAlertRule(
    @Body() data: {
      name: string;
      description?: string;
      metricId: string;
      severity: AlertSeverity;
      conditionType: AlertConditionType;
      condition: Record<string, any>;
      evaluationWindowMinutes?: number;
      triggerThreshold?: number;
      notificationChannels?: Record<string, any>;
    },
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<AlertRuleEntity> {
    return this.service.createAlertRule(req.user.organizationId, data, user.id);
  }

  @Get('alert-rules')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'List alert rules' })
  @ApiResponse({ status: 200, type: [AlertRuleEntity] })
  @ApiQuery({ name: 'metricId', required: false })
  @ApiQuery({ name: 'status', required: false, enum: AlertRuleStatus })
  async getAlertRules(
    @Query('metricId') metricId?: string,
    @Query('status') status?: AlertRuleStatus,
    @Request() req?: any,
  ): Promise<AlertRuleEntity[]> {
    return this.service.getAlertRules(req.user.organizationId, metricId, status);
  }

  @Get('alert-rules/:id')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'Get an alert rule by ID' })
  @ApiResponse({ status: 200, type: AlertRuleEntity })
  async getAlertRule(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req?: any,
  ): Promise<AlertRuleEntity> {
    return this.service.getAlertRule(id, req.user.organizationId);
  }

  @Post('alert-rules/:id/evaluate')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Manually evaluate an alert rule' })
  @ApiResponse({ status: 200 })
  async evaluateAlertRule(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req?: any,
  ) {
    return this.service.evaluateAlertRule(id, req.user.organizationId);
  }

  @Get('alerts')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'List alerts' })
  @ApiResponse({ status: 200 })
  @ApiQuery({ name: 'status', required: false, enum: AlertStatus })
  @ApiQuery({ name: 'severity', required: false, enum: AlertSeverity })
  @ApiQuery({ name: 'ruleId', required: false })
  @ApiQuery({ name: 'metricId', required: false })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getAlerts(
    @Query('status') status?: AlertStatus,
    @Query('severity') severity?: AlertSeverity,
    @Query('ruleId') ruleId?: string,
    @Query('metricId') metricId?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 50,
    @Request() req?: any,
  ) {
    return this.service.getAlerts(req.user.organizationId, {
      status,
      severity,
      ruleId,
      metricId,
      startDate: startDate ? new Date(startDate) : undefined,
      endDate: endDate ? new Date(endDate) : undefined,
      page,
      limit,
    });
  }

  @Post('alerts/:id/acknowledge')
  @Roles('admin', 'owner', 'manager', 'member')
  @ApiOperation({ summary: 'Acknowledge an alert' })
  @ApiResponse({ status: 200, type: AlertEntity })
  async acknowledgeAlert(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<AlertEntity> {
    return this.service.acknowledgeAlert(req.user.organizationId, id, user.id);
  }

  @Post('alerts/:id/resolve')
  @Roles('admin', 'owner', 'manager', 'member')
  @ApiOperation({ summary: 'Resolve an alert' })
  @ApiResponse({ status: 200, type: AlertEntity })
  async resolveAlert(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: { notes?: Record<string, any> },
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<AlertEntity> {
    return this.service.resolveAlert(id, req.user.organizationId, user.id, data.notes);
  }

  // ==================== DASHBOARD MANAGEMENT ====================

  @Post('dashboards')
  @Roles('admin', 'owner', 'manager', 'member')
  @ApiOperation({ summary: 'Create a dashboard' })
  @ApiResponse({ status: 201, type: DashboardEntity })
  async createDashboard(
    @Body() data: {
      name: string;
      description?: string;
      layout: Record<string, any>;
      variables?: Record<string, any>;
      filters?: Record<string, any>;
    },
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<DashboardEntity> {
    return this.service.createDashboard(req.user.organizationId, data, user.id);
  }

  @Get('dashboards')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'List dashboards' })
  @ApiResponse({ status: 200, type: [DashboardEntity] })
  @ApiQuery({ name: 'status', required: false, enum: DashboardStatus })
  async getDashboards(
    @Query('status') status?: DashboardStatus,
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<DashboardEntity[]> {
    return this.service.getDashboards(req.user.organizationId, status, user.id);
  }

  @Get('dashboards/:id')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a dashboard by ID' })
  @ApiResponse({ status: 200, type: DashboardEntity })
  async getDashboard(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req?: any,
  ): Promise<DashboardEntity> {
    return this.service.getDashboard(id, req.user.organizationId);
  }

  @Put('dashboards/:id')
  @Roles('admin', 'owner', 'manager', 'member')
  @ApiOperation({ summary: 'Update a dashboard' })
  @ApiResponse({ status: 200, type: DashboardEntity })
  async updateDashboard(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: Partial<DashboardEntity>,
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<DashboardEntity> {
    return this.service.updateDashboard(id, req.user.organizationId, data, user.id);
  }

  @Delete('dashboards/:id')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Delete a dashboard' })
  @ApiResponse({ status: 204 })
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteDashboard(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<void> {
    return this.service.deleteDashboard(req.user.organizationId, id, user.id);
  }

  @Post('dashboards/:id/publish')
  @Roles('admin', 'owner', 'manager', 'member')
  @ApiOperation({ summary: 'Publish a dashboard' })
  @ApiResponse({ status: 200, type: DashboardEntity })
  async publishDashboard(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<DashboardEntity> {
    return this.service.publishDashboard(req.user.organizationId, id, user.id);
  }

  // ==================== WIDGET MANAGEMENT ====================

  @Post('dashboards/:dashboardId/widgets')
  @Roles('admin', 'owner', 'manager', 'member')
  @ApiOperation({ summary: 'Create a widget on a dashboard' })
  @ApiResponse({ status: 201, type: DashboardWidgetEntity })
  async createWidget(
    @Param('dashboardId', ParseUUIDPipe) dashboardId: string,
    @Body() data: {
      title: string;
      type: WidgetType;
      configuration: Record<string, any>;
      query?: Record<string, any>;
      visualization?: Record<string, any>;
      order?: number;
      size?: Record<string, any>;
      position?: Record<string, any>;
    },
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<DashboardWidgetEntity> {
    return this.service.createWidget(dashboardId, req.user.organizationId, data, user.id);
  }

  @Get('dashboards/:dashboardId/widgets')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'Get widgets for a dashboard' })
  @ApiResponse({ status: 200, type: [DashboardWidgetEntity] })
  async getWidgets(
    @Param('dashboardId', ParseUUIDPipe) dashboardId: string,
    @Request() req?: any,
  ): Promise<DashboardWidgetEntity[]> {
    return this.service.getWidgets(dashboardId, req.user.organizationId);
  }

  @Put('dashboards/:dashboardId/widgets/:id')
  @Roles('admin', 'owner', 'manager', 'member')
  @ApiOperation({ summary: 'Update a widget' })
  @ApiResponse({ status: 200, type: DashboardWidgetEntity })
  async updateWidget(
    @Param('dashboardId', ParseUUIDPipe) dashboardId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: Partial<DashboardWidgetEntity>,
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<DashboardWidgetEntity> {
    return this.service.updateWidget(id, dashboardId, req.user.organizationId, data, user.id);
  }

  @Delete('dashboards/:dashboardId/widgets/:id')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Delete a widget' })
  @ApiResponse({ status: 204 })
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteWidget(
    @Param('dashboardId', ParseUUIDPipe) dashboardId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req?: any,
  ): Promise<void> {
    return this.service.deleteWidget(id, dashboardId, req.user.organizationId);
  }

  // ==================== REPORT MANAGEMENT ====================

  @Post('reports')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Create a report' })
  @ApiResponse({ status: 201, type: ReportEntity })
  async createReport(
    @Body() data: {
      name: string;
      description?: string;
      definition: Record<string, any>;
      schedule?: string;
      scheduleConfig?: Record<string, any>;
    },
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<ReportEntity> {
    return this.service.createReport(req.user.organizationId, data, user.id);
  }

  @Get('reports')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'List reports' })
  @ApiResponse({ status: 200, type: [ReportEntity] })
  @ApiQuery({ name: 'status', required: false, enum: ReportStatus })
  async getReports(
    @Query('status') status?: ReportStatus,
    @Request() req?: any,
  ): Promise<ReportEntity[]> {
    return this.service.getReports(req.user.organizationId, status);
  }

  @Get('reports/:id')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a report by ID' })
  @ApiResponse({ status: 200, type: ReportEntity })
  async getReport(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req?: any,
  ): Promise<ReportEntity> {
    return this.service.getReport(id, req.user.organizationId);
  }

  @Post('reports/:id/generate')
  @Roles('admin', 'owner', 'manager', 'member')
  @ApiOperation({ summary: 'Generate a report' })
  @ApiResponse({ status: 200, type: ReportExecutionEntity })
  async generateReport(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: { parameters?: Record<string, any> },
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<ReportExecutionEntity> {
    return this.service.generateReport(id, req.user.organizationId, data.parameters, user.id);
  }

  // ==================== QUERY EXECUTION ====================

  @Post('queries')
  @Roles('admin', 'owner', 'manager', 'member')
  @ApiOperation({ summary: 'Execute a query' })
  @ApiResponse({ status: 201, type: QueryEntity })
  async executeQuery(
    @Body() data: {
      name: string;
      query: string;
      parameters?: Record<string, any>;
    },
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<QueryEntity> {
    return this.service.executeQuery(req.user.organizationId, data, user.id);
  }

  @Get('queries')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'List queries' })
  @ApiResponse({ status: 200, type: [QueryEntity] })
  @ApiQuery({ name: 'status', required: false, enum: QueryStatus })
  async getQueries(
    @Query('status') status?: QueryStatus,
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<QueryEntity[]> {
    return this.service.getQueries(req.user.organizationId, status, user.id);
  }

  @Get('queries/:id')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a query by ID' })
  @ApiResponse({ status: 200, type: QueryEntity })
  async getQuery(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req?: any,
  ): Promise<QueryEntity> {
    return this.service.getQuery(id, req.user.organizationId);
  }

  // ==================== DATA LINEAGE ====================

  @Post('lineage')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Create data lineage' })
  @ApiResponse({ status: 201, type: DataLineageEntity })
  async createLineage(
    @Body() data: {
      sourceEntityId: string;
      sourceEntityType: string;
      targetEntityId: string;
      targetEntityType: string;
      type: LineageType;
      transformation?: Record<string, any>;
    },
    @Request() req?: any,
  ): Promise<DataLineageEntity> {
    return this.service.createLineage(req.user.organizationId, data);
  }

  @Get('lineage')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'Get data lineage' })
  @ApiResponse({ status: 200, type: [DataLineageEntity] })
  @ApiQuery({ name: 'entityId', required: true })
  @ApiQuery({ name: 'entityType', required: true })
  @ApiQuery({ name: 'direction', required: false, enum: ['upstream', 'downstream'] })
  async getLineage(
    @Query('entityId') entityId: string,
    @Query('entityType') entityType: string,
    @Query('direction') direction: 'upstream' | 'downstream' = 'upstream',
    @Request() req?: any,
  ): Promise<DataLineageEntity[]> {
    return this.service.getLineage(req.user.organizationId, entityId, entityType, direction);
  }

  // ==================== ANOMALY DETECTION ====================

  @Post('anomalies/detect')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Detect anomalies for a metric' })
  @ApiResponse({ status: 200, type: [AnomalyEntity] })
  async detectAnomalies(
    @Body() data: {
      metricId: string;
      startDate: Date;
      endDate: Date;
      sensitivity?: number;
    },
    @Request() req?: any,
  ): Promise<AnomalyEntity[]> {
    return this.service.detectAnomalies(req.user.organizationId, data.metricId, {
      startDate: data.startDate,
      endDate: data.endDate,
      sensitivity: data.sensitivity,
    });
  }

  @Get('anomalies')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'Get anomalies' })
  @ApiResponse({ status: 200, type: [AnomalyEntity] })
  @ApiQuery({ name: 'metricId', required: true })
  @ApiQuery({ name: 'startDate', required: true })
  @ApiQuery({ name: 'endDate', required: true })
  async getAnomalies(
    @Query('metricId') metricId: string,
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
    @Request() req?: any,
  ): Promise<AnomalyEntity[]> {
    return this.service.getAnomalies(req.user.organizationId, metricId, new Date(startDate), new Date(endDate));
  }

  // ==================== ML MODELS ====================

  @Post('ml-models')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Create an ML model' })
  @ApiResponse({ status: 201, type: MLModelEntity })
  async createMLModel(
    @Body() data: {
      name: string;
      description?: string;
      type: MLModelType;
      configuration?: Record<string, any>;
      trainingConfig?: Record<string, any>;
    },
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<MLModelEntity> {
    return this.service.createMLModel(req.user.organizationId, data, user.id);
  }

  @Post('ml-models/:id/train')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Train an ML model' })
  @ApiResponse({ status: 200, type: MLModelEntity })
  async trainMLModel(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req?: any,
  ): Promise<MLModelEntity> {
    return this.service.trainMLModel(id, req.user.organizationId);
  }

  // ==================== EXPORTS ====================

  @Post('exports')
  @Roles('admin', 'owner', 'manager', 'member')
  @ApiOperation({ summary: 'Create an export job' })
  @ApiResponse({ status: 201, type: ExportEntity })
  async createExport(
    @Body() data: {
      name: string;
      format: ExportFormat;
      query: Record<string, any>;
    },
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<ExportEntity> {
    return this.service.createExport(req.user.organizationId, data, user.id);
  }
}