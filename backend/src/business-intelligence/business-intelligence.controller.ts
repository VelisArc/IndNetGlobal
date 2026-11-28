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
  Req,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiParam, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

import { BusinessIntelligenceService } from './business-intelligence.service';
import {
  CreateDashboardDto,
  UpdateDashboardDto,
  DashboardQueryDto,
  CloneDashboardDto,
} from './dto/dashboard.dto';
import {
  CreateWidgetDto,
  UpdateWidgetDto,
  WidgetQueryDto,
  ExecuteWidgetDto,
} from './dto/widget.dto';
import {
  CreateDatasetDto,
  UpdateDatasetDto,
  DatasetQueryDto,
  TestDatasetDto,
} from './dto/dataset.dto';
import {
  CreateReportDto,
  UpdateReportDto,
  ExecuteReportDto,
  ReportQueryDto,
  ScheduleReportDto,
} from './dto/report.dto';
import {
  CreateAlertDto,
  UpdateAlertDto,
  AlertQueryDto,
  TestAlertDto,
} from './dto/alert.dto';
import {
  CreateDataSourceDto,
  UpdateDataSourceDto,
  DataSourceQueryDto,
  TestDataSourceDto,
} from './dto/data-source.dto';

@ApiTags('Business Intelligence')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('api/v1/bi')
export class BusinessIntelligenceController {
  constructor(private readonly biService: BusinessIntelligenceService) {}

  // ==================== DASHBOARD ENDPOINTS ====================

  @Post('dashboards')
  @ApiOperation({ summary: 'Create a new dashboard' })
  @ApiResponse({ status: 201, description: 'Dashboard created successfully' })
  async createDashboard(
    @Req() req: any,
    @Body() dto: CreateDashboardDto,
  ) {
    return this.biService.createDashboard(req.user.organization_id, req.user.id, dto);
  }

  @Get('dashboards')
  @ApiOperation({ summary: 'Get all dashboards with filtering and pagination' })
  @ApiResponse({ status: 200, description: 'List of dashboards' })
  async getDashboards(
    @Req() req: any,
    @Query() query: DashboardQueryDto,
  ) {
    return this.biService.getDashboards(req.user.organization_id, query);
  }

  @Get('dashboards/stats')
  @ApiOperation({ summary: 'Get BI dashboard statistics' })
  @ApiResponse({ status: 200, description: 'Dashboard statistics' })
  async getStats(@Req() req: any) {
    return this.biService.getStats(req.user.organization_id);
  }

  @Get('dashboards/:id')
  @ApiOperation({ summary: 'Get a dashboard by ID' })
  @ApiParam({ name: 'id', description: 'Dashboard ID' })
  @ApiResponse({ status: 200, description: 'Dashboard details' })
  @ApiResponse({ status: 404, description: 'Dashboard not found' })
  async getDashboard(
    @Req() req: any,
    @Param('id') id: string,
  ) {
    return this.biService.getDashboard(req.user.organization_id, id);
  }

  @Put('dashboards/:id')
  @ApiOperation({ summary: 'Update a dashboard' })
  @ApiParam({ name: 'id', description: 'Dashboard ID' })
  @ApiResponse({ status: 200, description: 'Dashboard updated successfully' })
  @ApiResponse({ status: 404, description: 'Dashboard not found' })
  async updateDashboard(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateDashboardDto,
  ) {
    return this.biService.updateDashboard(req.user.organization_id, req.user.id, id, dto);
  }

  @Delete('dashboards/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a dashboard' })
  @ApiParam({ name: 'id', description: 'Dashboard ID' })
  @ApiResponse({ status: 204, description: 'Dashboard deleted successfully' })
  @ApiResponse({ status: 404, description: 'Dashboard not found' })
  async deleteDashboard(
    @Req() req: any,
    @Param('id') id: string,
  ) {
    return this.biService.deleteDashboard(req.user.organization_id, req.user.id, id);
  }

  @Post('dashboards/:id/clone')
  @ApiOperation({ summary: 'Clone a dashboard' })
  @ApiParam({ name: 'id', description: 'Dashboard ID to clone' })
  @ApiResponse({ status: 201, description: 'Dashboard cloned successfully' })
  async cloneDashboard(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: CloneDashboardDto,
  ) {
    return this.biService.cloneDashboard(req.user.organization_id, req.user.id, id, dto);
  }

  @Post('dashboards/:id/publish')
  @ApiOperation({ summary: 'Publish a dashboard' })
  @ApiParam({ name: 'id', description: 'Dashboard ID' })
  @ApiResponse({ status: 200, description: 'Dashboard published successfully' })
  async publishDashboard(
    @Req() req: any,
    @Param('id') id: string,
  ) {
    return this.biService.publishDashboard(req.user.organization_id, req.user.id, id);
  }

  @Post('dashboards/:id/favorite')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Add dashboard to favorites' })
  @ApiParam({ name: 'id', description: 'Dashboard ID' })
  @ApiResponse({ status: 204, description: 'Added to favorites' })
  async addToFavorites(
    @Req() req: any,
    @Param('id') id: string,
  ) {
    return this.biService.addDashboardToFavorites(req.user.organization_id, req.user.id, id);
  }

  @Delete('dashboards/:id/favorite')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove dashboard from favorites' })
  @ApiParam({ name: 'id', description: 'Dashboard ID' })
  @ApiResponse({ status: 204, description: 'Removed from favorites' })
  async removeFromFavorites(
    @Req() req: any,
    @Param('id') id: string,
  ) {
    return this.biService.removeDashboardFromFavorites(req.user.organization_id, req.user.id, id);
  }

  // ==================== WIDGET ENDPOINTS ====================

  @Post('widgets')
  @ApiOperation({ summary: 'Create a new widget' })
  @ApiResponse({ status: 201, description: 'Widget created successfully' })
  async createWidget(
    @Req() req: any,
    @Body() dto: CreateWidgetDto,
  ) {
    return this.biService.createWidget(req.user.organization_id, req.user.id, dto);
  }

  @Get('widgets')
  @ApiOperation({ summary: 'Get all widgets with filtering and pagination' })
  @ApiResponse({ status: 200, description: 'List of widgets' })
  async getWidgets(
    @Req() req: any,
    @Query() query: WidgetQueryDto,
  ) {
    return this.biService.getWidgets(req.user.organization_id, query);
  }

  @Get('widgets/templates')
  @ApiOperation({ summary: 'Get widget templates' })
  @ApiResponse({ status: 200, description: 'List of widget templates' })
  async getWidgetTemplates(@Req() req: any) {
    return this.biService.getWidgetTemplates(req.user.organization_id);
  }

  @Get('widgets/:id')
  @ApiOperation({ summary: 'Get a widget by ID' })
  @ApiParam({ name: 'id', description: 'Widget ID' })
  @ApiResponse({ status: 200, description: 'Widget details' })
  @ApiResponse({ status: 404, description: 'Widget not found' })
  async getWidget(
    @Req() req: any,
    @Param('id') id: string,
  ) {
    return this.biService.getWidget(req.user.organization_id, id);
  }

  @Put('widgets/:id')
  @ApiOperation({ summary: 'Update a widget' })
  @ApiParam({ name: 'id', description: 'Widget ID' })
  @ApiResponse({ status: 200, description: 'Widget updated successfully' })
  @ApiResponse({ status: 404, description: 'Widget not found' })
  async updateWidget(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateWidgetDto,
  ) {
    return this.biService.updateWidget(req.user.organization_id, req.user.id, id, dto);
  }

  @Delete('widgets/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a widget' })
  @ApiParam({ name: 'id', description: 'Widget ID' })
  @ApiResponse({ status: 204, description: 'Widget deleted successfully' })
  @ApiResponse({ status: 404, description: 'Widget not found' })
  async deleteWidget(
    @Req() req: any,
    @Param('id') id: string,
  ) {
    return this.biService.deleteWidget(req.user.organization_id, req.user.id, id);
  }

  @Post('widgets/:id/execute')
  @ApiOperation({ summary: 'Execute a widget and get data' })
  @ApiParam({ name: 'id', description: 'Widget ID' })
  @ApiResponse({ status: 200, description: 'Widget execution result' })
  async executeWidget(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: ExecuteWidgetDto,
  ) {
    return this.biService.executeWidget(req.user.organization_id, id, dto);
  }

  // ==================== DATASET ENDPOINTS ====================

  @Post('datasets')
  @ApiOperation({ summary: 'Create a new dataset' })
  @ApiResponse({ status: 201, description: 'Dataset created successfully' })
  async createDataset(
    @Req() req: any,
    @Body() dto: CreateDatasetDto,
  ) {
    return this.biService.createDataset(req.user.organization_id, req.user.id, dto);
  }

  @Get('datasets')
  @ApiOperation({ summary: 'Get all datasets with filtering and pagination' })
  @ApiResponse({ status: 200, description: 'List of datasets' })
  async getDatasets(
    @Req() req: any,
    @Query() query: DatasetQueryDto,
  ) {
    return this.biService.getDatasets(req.user.organization_id, query);
  }

  @Get('datasets/:id')
  @ApiOperation({ summary: 'Get a dataset by ID' })
  @ApiParam({ name: 'id', description: 'Dataset ID' })
  @ApiResponse({ status: 200, description: 'Dataset details' })
  @ApiResponse({ status: 404, description: 'Dataset not found' })
  async getDataset(
    @Req() req: any,
    @Param('id') id: string,
  ) {
    return this.biService.getDataset(req.user.organization_id, id);
  }

  @Put('datasets/:id')
  @ApiOperation({ summary: 'Update a dataset' })
  @ApiParam({ name: 'id', description: 'Dataset ID' })
  @ApiResponse({ status: 200, description: 'Dataset updated successfully' })
  @ApiResponse({ status: 404, description: 'Dataset not found' })
  async updateDataset(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateDatasetDto,
  ) {
    return this.biService.updateDataset(req.user.organization_id, req.user.id, id, dto);
  }

  @Delete('datasets/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a dataset' })
  @ApiParam({ name: 'id', description: 'Dataset ID' })
  @ApiResponse({ status: 204, description: 'Dataset deleted successfully' })
  @ApiResponse({ status: 404, description: 'Dataset not found' })
  async deleteDataset(
    @Req() req: any,
    @Param('id') id: string,
  ) {
    return this.biService.deleteDataset(req.user.organization_id, req.user.id, id);
  }

  @Post('datasets/test')
  @ApiOperation({ summary: 'Test a dataset configuration' })
  @ApiResponse({ status: 200, description: 'Test result' })
  async testDataset(
    @Req() req: any,
    @Body() dto: TestDatasetDto,
  ) {
    return this.biService.testDataset(req.user.organization_id, dto);
  }

  @Post('datasets/:id/refresh')
  @ApiOperation({ summary: 'Refresh a dataset' })
  @ApiParam({ name: 'id', description: 'Dataset ID' })
  @ApiResponse({ status: 200, description: 'Dataset refresh triggered' })
  async refreshDataset(
    @Req() req: any,
    @Param('id') id: string,
  ) {
    return this.biService.refreshDataset(req.user.organization_id, id);
  }

  @Get('datasets/:id/lineage')
  @ApiOperation({ summary: 'Get dataset lineage' })
  @ApiParam({ name: 'id', description: 'Dataset ID' })
  @ApiResponse({ status: 200, description: 'Dataset lineage information' })
  async getDatasetLineage(
    @Req() req: any,
    @Param('id') id: string,
  ) {
    return this.biService.getDatasetLineage(req.user.organization_id, id);
  }

  // ==================== REPORT ENDPOINTS ====================

  @Post('reports')
  @ApiOperation({ summary: 'Create a new report' })
  @ApiResponse({ status: 201, description: 'Report created successfully' })
  async createReport(
    @Req() req: any,
    @Body() dto: CreateReportDto,
  ) {
    return this.biService.createReport(req.user.organization_id, req.user.id, dto);
  }

  @Get('reports')
  @ApiOperation({ summary: 'Get all reports with filtering and pagination' })
  @ApiResponse({ status: 200, description: 'List of reports' })
  async getReports(
    @Req() req: any,
    @Query() query: ReportQueryDto,
  ) {
    return this.biService.getReports(req.user.organization_id, query);
  }

  @Get('reports/:id')
  @ApiOperation({ summary: 'Get a report by ID' })
  @ApiParam({ name: 'id', description: 'Report ID' })
  @ApiResponse({ status: 200, description: 'Report details' })
  @ApiResponse({ status: 404, description: 'Report not found' })
  async getReport(
    @Req() req: any,
    @Param('id') id: string,
  ) {
    return this.biService.getReport(req.user.organization_id, id);
  }

  @Put('reports/:id')
  @ApiOperation({ summary: 'Update a report' })
  @ApiParam({ name: 'id', description: 'Report ID' })
  @ApiResponse({ status: 200, description: 'Report updated successfully' })
  @ApiResponse({ status: 404, description: 'Report not found' })
  async updateReport(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateReportDto,
  ) {
    return this.biService.updateReport(req.user.organization_id, req.user.id, id, dto);
  }

  @Delete('reports/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a report' })
  @ApiParam({ name: 'id', description: 'Report ID' })
  @ApiResponse({ status: 204, description: 'Report deleted successfully' })
  @ApiResponse({ status: 404, description: 'Report not found' })
  async deleteReport(
    @Req() req: any,
    @Param('id') id: string,
  ) {
    return this.biService.deleteReport(req.user.organization_id, req.user.id, id);
  }

  @Post('reports/:id/execute')
  @ApiOperation({ summary: 'Execute a report' })
  @ApiParam({ name: 'id', description: 'Report ID' })
  @ApiResponse({ status: 200, description: 'Report execution started' })
  async executeReport(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: ExecuteReportDto,
  ) {
    return this.biService.executeReport(req.user.organization_id, req.user.id, id, dto);
  }

  @Get('reports/:id/executions')
  @ApiOperation({ summary: 'Get report execution history' })
  @ApiParam({ name: 'id', description: 'Report ID' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200, description: 'List of report executions' })
  async getReportExecutions(
    @Req() req: any,
    @Param('id') id: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.biService.getReportExecutions(req.user.organization_id, id, page, limit);
  }

  @Post('reports/:id/schedule')
  @ApiOperation({ summary: 'Schedule a report' })
  @ApiParam({ name: 'id', description: 'Report ID' })
  @ApiResponse({ status: 200, description: 'Report scheduled successfully' })
  async scheduleReport(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: ScheduleReportDto,
  ) {
    return this.biService.scheduleReport(req.user.organization_id, req.user.id, id, dto);
  }

  @Delete('reports/:id/schedule')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Unschedule a report' })
  @ApiParam({ name: 'id', description: 'Report ID' })
  @ApiResponse({ status: 204, description: 'Report unscheduled successfully' })
  async unscheduleReport(
    @Req() req: any,
    @Param('id') id: string,
  ) {
    return this.biService.unscheduleReport(req.user.organization_id, req.user.id, id);
  }

  // ==================== ALERT ENDPOINTS ====================

  @Post('alerts')
  @ApiOperation({ summary: 'Create a new alert' })
  @ApiResponse({ status: 201, description: 'Alert created successfully' })
  async createAlert(
    @Req() req: any,
    @Body() dto: CreateAlertDto,
  ) {
    return this.biService.createAlert(req.user.organization_id, req.user.id, dto);
  }

  @Get('alerts')
  @ApiOperation({ summary: 'Get all alerts with filtering and pagination' })
  @ApiResponse({ status: 200, description: 'List of alerts' })
  async getAlerts(
    @Req() req: any,
    @Query() query: AlertQueryDto,
  ) {
    return this.biService.getAlerts(req.user.organization_id, query);
  }

  @Get('alerts/:id')
  @ApiOperation({ summary: 'Get an alert by ID' })
  @ApiParam({ name: 'id', description: 'Alert ID' })
  @ApiResponse({ status: 200, description: 'Alert details' })
  @ApiResponse({ status: 404, description: 'Alert not found' })
  async getAlert(
    @Req() req: any,
    @Param('id') id: string,
  ) {
    return this.biService.getAlert(req.user.organization_id, id);
  }

  @Put('alerts/:id')
  @ApiOperation({ summary: 'Update an alert' })
  @ApiParam({ name: 'id', description: 'Alert ID' })
  @ApiResponse({ status: 200, description: 'Alert updated successfully' })
  @ApiResponse({ status: 404, description: 'Alert not found' })
  async updateAlert(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateAlertDto,
  ) {
    return this.biService.updateAlert(req.user.organization_id, req.user.id, id, dto);
  }

  @Delete('alerts/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an alert' })
  @ApiParam({ name: 'id', description: 'Alert ID' })
  @ApiResponse({ status: 204, description: 'Alert deleted successfully' })
  @ApiResponse({ status: 404, description: 'Alert not found' })
  async deleteAlert(
    @Req() req: any,
    @Param('id') id: string,
  ) {
    return this.biService.deleteAlert(req.user.organization_id, req.user.id, id);
  }

  @Post('alerts/:id/test')
  @ApiOperation({ summary: 'Test an alert' })
  @ApiParam({ name: 'id', description: 'Alert ID' })
  @ApiResponse({ status: 200, description: 'Test result' })
  async testAlert(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: TestAlertDto,
  ) {
    return this.biService.testAlert(req.user.organization_id, req.user.id, id, dto);
  }

  @Post('alerts/:id/acknowledge')
  @ApiOperation({ summary: 'Acknowledge an alert' })
  @ApiParam({ name: 'id', description: 'Alert ID' })
  @ApiResponse({ status: 200, description: 'Alert acknowledged' })
  async acknowledgeAlert(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: { note?: string },
  ) {
    return this.biService.acknowledgeAlert(req.user.organization_id, req.user.id, id, dto?.note);
  }

  // ==================== DATA SOURCE ENDPOINTS ====================

  @Post('data-sources')
  @ApiOperation({ summary: 'Create a new data source' })
  @ApiResponse({ status: 201, description: 'Data source created successfully' })
  async createDataSource(
    @Req() req: any,
    @Body() dto: CreateDataSourceDto,
  ) {
    return this.biService.createDataSource(req.user.organization_id, req.user.id, dto);
  }

  @Get('data-sources')
  @ApiOperation({ summary: 'Get all data sources with filtering and pagination' })
  @ApiResponse({ status: 200, description: 'List of data sources' })
  async getDataSources(
    @Req() req: any,
    @Query() query: DataSourceQueryDto,
  ) {
    return this.biService.getDataSources(req.user.organization_id, query);
  }

  @Get('data-sources/:id')
  @ApiOperation({ summary: 'Get a data source by ID' })
  @ApiParam({ name: 'id', description: 'Data source ID' })
  @ApiResponse({ status: 200, description: 'Data source details (credentials hidden)' })
  @ApiResponse({ status: 404, description: 'Data source not found' })
  async getDataSource(
    @Req() req: any,
    @Param('id') id: string,
  ) {
    return this.biService.getDataSource(req.user.organization_id, id);
  }

  @Put('data-sources/:id')
  @ApiOperation({ summary: 'Update a data source' })
  @ApiParam({ name: 'id', description: 'Data source ID' })
  @ApiResponse({ status: 200, description: 'Data source updated successfully' })
  @ApiResponse({ status: 404, description: 'Data source not found' })
  async updateDataSource(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateDataSourceDto,
  ) {
    return this.biService.updateDataSource(req.user.organization_id, req.user.id, id, dto);
  }

  @Delete('data-sources/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a data source' })
  @ApiParam({ name: 'id', description: 'Data source ID' })
  @ApiResponse({ status: 204, description: 'Data source deleted successfully' })
  @ApiResponse({ status: 404, description: 'Data source not found' })
  async deleteDataSource(
    @Req() req: any,
    @Param('id') id: string,
  ) {
    return this.biService.deleteDataSource(req.user.organization_id, req.user.id, id);
  }

  @Post('data-sources/:id/test')
  @ApiOperation({ summary: 'Test a data source connection' })
  @ApiParam({ name: 'id', description: 'Data source ID' })
  @ApiResponse({ status: 200, description: 'Test result' })
  async testDataSource(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: TestDataSourceDto,
  ) {
    return this.biService.testDataSource(req.user.organization_id, id, dto);
  }
}
