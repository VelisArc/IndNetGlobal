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
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { OrganizationContext } from '../../iam/decorators/organization-context.decorator';

import { AdvancedAnalyticsDashboardService } from '../services/advanced-analytics-dashboard.service';
import {
  CreateDashboardDto,
  UpdateDashboardDto,
  DashboardQueryDto,
  CreateWidgetDto,
  UpdateWidgetDto,
  CreateDataSourceDto,
  UpdateDataSourceDto,
  TestDataSourceDto,
  ExecuteQueryDto,
  ShareDashboardDto,
  CreateSnapshotDto,
  CreateAlertDto,
  UpdateAlertDto,
  CreateReportScheduleDto,
  UpdateReportScheduleDto,
  CreateExportDto,
  CreateAnnotationDto,
} from '../dto/advanced-analytics-dashboard.dto';

@ApiTags('Advanced Analytics Dashboard')
@Controller('advanced-analytics-dashboard')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class AdvancedAnalyticsDashboardController {
  constructor(private readonly dashboardService: AdvancedAnalyticsDashboardService) {}

  // ==================== DASHBOARD MANAGEMENT ====================

  @Post('dashboards')
  @Roles('admin', 'manager', 'developer', 'analyst')
  @ApiOperation({ summary: 'Create a new dashboard' })
  @ApiResponse({ status: 201, description: 'Dashboard created successfully' })
  async createDashboard(
    @Body() createDashboardDto: CreateDashboardDto,
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
  ) {
    return this.dashboardService.createDashboard(createDashboardDto, organizationId, user.id);
  }

  @Get('dashboards')
  @Roles('admin', 'manager', 'developer', 'analyst', 'viewer')
  @ApiOperation({ summary: 'List dashboards with filters' })
  @ApiResponse({ status: 200, description: 'Dashboards retrieved successfully' })
  async getDashboards(
    @Query() query: DashboardQueryDto,
    @OrganizationContext() organizationId: string,
  ) {
    return this.dashboardService.getDashboards(query, organizationId);
  }

  @Get('dashboards/:id')
  @Roles('admin', 'manager', 'developer', 'analyst', 'viewer')
  @ApiOperation({ summary: 'Get dashboard by ID with widgets' })
  @ApiResponse({ status: 200, description: 'Dashboard retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Dashboard not found' })
  async getDashboard(
    @Param('id') id: string,
    @OrganizationContext() organizationId: string,
  ) {
    return this.dashboardService.getDashboardWithWidgets(id, organizationId);
  }

  @Put('dashboards/:id')
  @Roles('admin', 'manager', 'developer', 'analyst')
  @ApiOperation({ summary: 'Update dashboard' })
  @ApiResponse({ status: 200, description: 'Dashboard updated successfully' })
  async updateDashboard(
    @Param('id') id: string,
    @Body() updateDashboardDto: UpdateDashboardDto,
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
  ) {
    return this.dashboardService.updateDashboard(id, updateDashboardDto, organizationId, user.id);
  }

  @Delete('dashboards/:id')
  @Roles('admin', 'manager', 'developer', 'analyst')
  @ApiOperation({ summary: 'Delete dashboard' })
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteDashboard(
    @Param('id') id: string,
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
  ) {
    return this.dashboardService.deleteDashboard(id, organizationId, user.id);
  }

  @Post('dashboards/:id/duplicate')
  @Roles('admin', 'manager', 'developer', 'analyst')
  @ApiOperation({ summary: 'Duplicate dashboard' })
  async duplicateDashboard(
    @Param('id') id: string,
    @Body() body: { name?: string },
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
  ) {
    return this.dashboardService.duplicateDashboard(id, organizationId, user.id, body.name);
  }

  @Post('dashboards/:id/refresh')
  @Roles('admin', 'manager', 'developer', 'analyst', 'viewer')
  @ApiOperation({ summary: 'Refresh all dashboard widgets' })
  async refreshDashboard(
    @Param('id') id: string,
    @OrganizationContext() organizationId: string,
  ) {
    return this.dashboardService.refreshDashboardWidgets(id, organizationId);
  }

  // ==================== WIDGET MANAGEMENT ====================

  @Post('dashboards/:dashboardId/widgets')
  @Roles('admin', 'manager', 'developer', 'analyst')
  @ApiOperation({ summary: 'Create widget in dashboard' })
  async createWidget(
    @Param('dashboardId') dashboardId: string,
    @Body() createWidgetDto: CreateWidgetDto,
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
  ) {
    return this.dashboardService.createWidget(dashboardId, createWidgetDto, organizationId, user.id);
  }

  @Get('dashboards/:dashboardId/widgets')
  @Roles('admin', 'manager', 'developer', 'analyst', 'viewer')
  @ApiOperation({ summary: 'Get dashboard widgets' })
  async getWidgets(
    @Param('dashboardId') dashboardId: string,
    @OrganizationContext() organizationId: string,
  ) {
    return this.dashboardService.getWidgets(dashboardId, organizationId);
  }

  @Get('widgets/:widgetId')
  @Roles('admin', 'manager', 'developer', 'analyst', 'viewer')
  @ApiOperation({ summary: 'Get widget by ID' })
  async getWidget(
    @Param('widgetId') widgetId: string,
    @OrganizationContext() organizationId: string,
  ) {
    return this.dashboardService.getWidget(widgetId, organizationId);
  }

  @Put('widgets/:widgetId')
  @Roles('admin', 'manager', 'developer', 'analyst')
  @ApiOperation({ summary: 'Update widget' })
  async updateWidget(
    @Param('widgetId') widgetId: string,
    @Body() updateWidgetDto: UpdateWidgetDto,
    @OrganizationContext() organizationId: string,
  ) {
    return this.dashboardService.updateWidget(widgetId, updateWidgetDto, organizationId);
  }

  @Delete('widgets/:widgetId')
  @Roles('admin', 'manager', 'developer', 'analyst')
  @ApiOperation({ summary: 'Delete widget' })
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteWidget(
    @Param('widgetId') widgetId: string,
    @OrganizationContext() organizationId: string,
  ) {
    return this.dashboardService.deleteWidget(widgetId, organizationId);
  }

  @Post('widgets/:widgetId/refresh')
  @Roles('admin', 'manager', 'developer', 'analyst', 'viewer')
  @ApiOperation({ summary: 'Refresh widget data' })
  async refreshWidget(
    @Param('widgetId') widgetId: string,
    @OrganizationContext() organizationId: string,
  ) {
    return this.dashboardService.refreshWidget(widgetId, organizationId);
  }

  // ==================== DATA SOURCE MANAGEMENT ====================

  @Post('data-sources')
  @Roles('admin', 'manager', 'developer')
  @ApiOperation({ summary: 'Create data source' })
  async createDataSource(
    @Body() createDataSourceDto: CreateDataSourceDto,
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
  ) {
    return this.dashboardService.createDataSource(createDataSourceDto, organizationId, user.id);
  }

  @Get('data-sources')
  @Roles('admin', 'manager', 'developer', 'analyst', 'viewer')
  @ApiOperation({ summary: 'Get data sources' })
  @ApiQuery({ name: 'type', required: false, enum: ['postgresql', 'mysql', 'mongodb', 'elasticsearch', 'influxdb', 'prometheus', 'clickhouse', 'snowflake', 'bigquery', 'redshift', 'api', 'kafka', 'websocket', 'custom'] })
  async getDataSources(
    @Query('type') type?: string,
    @OrganizationContext() organizationId?: string,
  ) {
    return this.dashboardService.getDataSources(organizationId, type as any);
  }

  @Get('data-sources/:id')
  @Roles('admin', 'manager', 'developer', 'analyst', 'viewer')
  @ApiOperation({ summary: 'Get data source by ID' })
  async getDataSource(
    @Param('id') id: string,
    @OrganizationContext() organizationId: string,
  ) {
    return this.dashboardService.getDataSource(id, organizationId);
  }

  @Put('data-sources/:id')
  @Roles('admin', 'manager', 'developer')
  @ApiOperation({ summary: 'Update data source' })
  async updateDataSource(
    @Param('id') id: string,
    @Body() updateDataSourceDto: UpdateDataSourceDto,
    @OrganizationContext() organizationId: string,
  ) {
    return this.dashboardService.updateDataSource(id, updateDataSourceDto, organizationId);
  }

  @Delete('data-sources/:id')
  @Roles('admin', 'manager', 'developer')
  @ApiOperation({ summary: 'Delete data source' })
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteDataSource(
    @Param('id') id: string,
    @OrganizationContext() organizationId: string,
  ) {
    return this.dashboardService.deleteDataSource(id, organizationId);
  }

  @Post('data-sources/test')
  @Roles('admin', 'manager', 'developer')
  @ApiOperation({ summary: 'Test data source connection' })
  async testDataSource(
    @Body() testDto: TestDataSourceDto,
  ) {
    return this.dashboardService.testDataSource(testDto);
  }

  @Post('data-sources/:id/test-result')
  @Roles('admin', 'manager', 'developer')
  @ApiOperation({ summary: 'Save data source test result' })
  async saveTestResult(
    @Param('id') id: string,
    @Body() result: any,
  ) {
    return this.dashboardService.saveDataSourceTestResult(id, result);
  }

  // ==================== QUERY EXECUTION ====================

  @Post('data-sources/:dataSourceId/query')
  @Roles('admin', 'manager', 'developer', 'analyst')
  @ApiOperation({ summary: 'Execute query on data source' })
  async executeQuery(
    @Param('dataSourceId') dataSourceId: string,
    @Body() executeQueryDto: ExecuteQueryDto,
    @OrganizationContext() organizationId: string,
  ) {
    return this.dashboardService.executeQuery(dataSourceId, executeQueryDto, organizationId);
  }

  // ==================== SHARING ====================

  @Post('dashboards/:dashboardId/share')
  @Roles('admin', 'manager', 'developer', 'analyst')
  @ApiOperation({ summary: 'Share dashboard' })
  async shareDashboard(
    @Param('dashboardId') dashboardId: string,
    @Body() shareDto: ShareDashboardDto,
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
  ) {
    return this.dashboardService.shareDashboard(dashboardId, shareDto, organizationId, user.id);
  }

  @Get('dashboards/:dashboardId/shares')
  @Roles('admin', 'manager', 'developer', 'analyst', 'viewer')
  @ApiOperation({ summary: 'Get dashboard shares' })
  async getShares(
    @Param('dashboardId') dashboardId: string,
    @OrganizationContext() organizationId: string,
  ) {
    return this.dashboardService.getShares(dashboardId, organizationId);
  }

  @Delete('dashboards/:dashboardId/shares/:shareId')
  @Roles('admin', 'manager', 'developer', 'analyst')
  @ApiOperation({ summary: 'Revoke dashboard share' })
  @HttpCode(HttpStatus.NO_CONTENT)
  async revokeShare(
    @Param('dashboardId') dashboardId: string,
    @Param('shareId') shareId: string,
    @OrganizationContext() organizationId: string,
  ) {
    return this.dashboardService.revokeShare(dashboardId, shareId, organizationId);
  }

  // ==================== SNAPSHOTS ====================

  @Post('dashboards/:dashboardId/snapshots')
  @Roles('admin', 'manager', 'developer', 'analyst')
  @ApiOperation({ summary: 'Create dashboard snapshot' })
  async createSnapshot(
    @Param('dashboardId') dashboardId: string,
    @Body() createSnapshotDto: CreateSnapshotDto,
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
  ) {
    return this.dashboardService.createSnapshot(dashboardId, createSnapshotDto, organizationId, user.id);
  }

  @Get('dashboards/:dashboardId/snapshots')
  @Roles('admin', 'manager', 'developer', 'analyst', 'viewer')
  @ApiOperation({ summary: 'Get dashboard snapshots' })
  async getSnapshots(
    @Param('dashboardId') dashboardId: string,
    @OrganizationContext() organizationId: string,
  ) {
    return this.dashboardService.getSnapshots(dashboardId, organizationId);
  }

  @Post('snapshots/:snapshotId/restore')
  @Roles('admin', 'manager', 'developer', 'analyst')
  @ApiOperation({ summary: 'Restore dashboard from snapshot' })
  async restoreSnapshot(
    @Param('snapshotId') snapshotId: string,
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
  ) {
    return this.dashboardService.restoreSnapshot(snapshotId, organizationId, user.id);
  }

  // ==================== ALERTS ====================

  @Post('alerts')
  @Roles('admin', 'manager', 'developer', 'analyst')
  @ApiOperation({ summary: 'Create alert' })
  async createAlert(
    @Body() createAlertDto: CreateAlertDto,
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
  ) {
    return this.dashboardService.createAlert(createAlertDto, organizationId, user.id);
  }

  @Get('alerts')
  @Roles('admin', 'manager', 'developer', 'analyst', 'viewer')
  @ApiOperation({ summary: 'Get alerts' })
  @ApiQuery({ name: 'status', required: false, enum: ['active', 'acknowledged', 'resolved', 'suppressed'] })
  @ApiQuery({ name: 'widgetId', required: false })
  async getAlerts(
    @Query('status') status?: string,
    @Query('widgetId') widgetId?: string,
    @OrganizationContext() organizationId?: string,
  ) {
    return this.dashboardService.getAlerts(organizationId, status as any, widgetId);
  }

  @Put('alerts/:alertId')
  @Roles('admin', 'manager', 'developer', 'analyst')
  @ApiOperation({ summary: 'Update alert' })
  async updateAlert(
    @Param('alertId') alertId: string,
    @Body() updateAlertDto: UpdateAlertDto,
    @OrganizationContext() organizationId: string,
  ) {
    return this.dashboardService.updateAlert(alertId, updateAlertDto, organizationId);
  }

  @Delete('alerts/:alertId')
  @Roles('admin', 'manager', 'developer', 'analyst')
  @ApiOperation({ summary: 'Delete alert' })
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteAlert(
    @Param('alertId') alertId: string,
    @OrganizationContext() organizationId: string,
  ) {
    return this.dashboardService.deleteAlert(alertId, organizationId);
  }

  // ==================== REPORT SCHEDULES ====================

  @Post('report-schedules')
  @Roles('admin', 'manager', 'developer', 'analyst')
  @ApiOperation({ summary: 'Create report schedule' })
  async createReportSchedule(
    @Body() createReportScheduleDto: CreateReportScheduleDto,
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
  ) {
    return this.dashboardService.createReportSchedule(createReportScheduleDto, organizationId, user.id);
  }

  @Get('report-schedules')
  @Roles('admin', 'manager', 'developer', 'analyst', 'viewer')
  @ApiOperation({ summary: 'Get report schedules' })
  @ApiQuery({ name: 'dashboardId', required: false })
  async getReportSchedules(
    @Query('dashboardId') dashboardId?: string,
    @OrganizationContext() organizationId?: string,
  ) {
    return this.dashboardService.getReportSchedules(organizationId, dashboardId);
  }

  @Put('report-schedules/:scheduleId')
  @Roles('admin', 'manager', 'developer', 'analyst')
  @ApiOperation({ summary: 'Update report schedule' })
  async updateReportSchedule(
    @Param('scheduleId') scheduleId: string,
    @Body() updateReportScheduleDto: UpdateReportScheduleDto,
    @OrganizationContext() organizationId: string,
  ) {
    return this.dashboardService.updateReportSchedule(scheduleId, updateReportScheduleDto, organizationId);
  }

  @Delete('report-schedules/:scheduleId')
  @Roles('admin', 'manager', 'developer', 'analyst')
  @ApiOperation({ summary: 'Delete report schedule' })
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteReportSchedule(
    @Param('scheduleId') scheduleId: string,
    @OrganizationContext() organizationId: string,
  ) {
    return this.dashboardService.deleteReportSchedule(scheduleId, organizationId);
  }

  // ==================== EXPORTS ====================

  @Post('exports')
  @Roles('admin', 'manager', 'developer', 'analyst', 'viewer')
  @ApiOperation({ summary: 'Create export' })
  async createExport(
    @Body() createExportDto: CreateExportDto,
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
  ) {
    return this.dashboardService.createExport(createExportDto, organizationId, user.id);
  }

  @Get('exports')
  @Roles('admin', 'manager', 'developer', 'analyst', 'viewer')
  @ApiOperation({ summary: 'Get exports' })
  async getExports(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
  ) {
    return this.dashboardService.getExports(organizationId, user.id);
  }

  // ==================== ANNOTATIONS ====================

  @Post('annotations')
  @Roles('admin', 'manager', 'developer', 'analyst', 'viewer')
  @ApiOperation({ summary: 'Create annotation' })
  async createAnnotation(
    @Body() createAnnotationDto: CreateAnnotationDto,
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
  ) {
    return this.dashboardService.createAnnotation(createAnnotationDto, organizationId, user.id);
  }

  @Get('annotations')
  @Roles('admin', 'manager', 'developer', 'analyst', 'viewer')
  @ApiOperation({ summary: 'Get annotations' })
  @ApiQuery({ name: 'dashboardId', required: false })
  @ApiQuery({ name: 'widgetId', required: false })
  async getAnnotations(
    @Query('dashboardId') dashboardId?: string,
    @Query('widgetId') widgetId?: string,
    @OrganizationContext() organizationId?: string,
  ) {
    return this.dashboardService.getAnnotations(organizationId, dashboardId, widgetId);
  }

  @Delete('annotations/:annotationId')
  @Roles('admin', 'manager', 'developer', 'analyst', 'viewer')
  @ApiOperation({ summary: 'Delete annotation' })
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteAnnotation(
    @Param('annotationId') annotationId: string,
    @OrganizationContext() organizationId: string,
  ) {
    return this.dashboardService.deleteAnnotation(annotationId, organizationId);
  }
}