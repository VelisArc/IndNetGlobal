import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiParam, ApiQuery } from '@nestjs/swagger';

import { AdvancedReportingService } from '../services/advanced-reporting.service';
import { AuthGuard } from '../../guards/auth.guard';
import { ReportingPermissionsGuard } from '../guards/reporting-permissions.guard';
import { RequirePermissions } from '../../guards/permissions.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../iam/entities/user.entity';

@ApiTags('Advanced Reporting')
@ApiBearerAuth()
@Controller('api/v1/private/advanced-reporting')
@UseGuards(AuthGuard, ReportingPermissionsGuard)
export class AdvancedReportingController {
  constructor(private readonly reportingService: AdvancedReportingService) {}

  // ==================== REPORT DEFINITIONS ====================

  @Post('reports')
  @RequirePermissions('reporting:write')
  @ApiOperation({ summary: 'Create report definition' })
  @ApiResponse({ status: 201, description: 'Report definition created' })
  async createReport(
    @CurrentUser() user: User,
    @Body() data: any,
  ): Promise<any> {
    return this.reportingService.createReportDefinition(user.organization_id, user.id, data);
  }

  @Get('reports')
  @RequirePermissions('reporting:read')
  @ApiOperation({ summary: 'List report definitions' })
  @ApiResponse({ status: 200, description: 'Report definitions' })
  @ApiQuery({ name: 'category', required: false, type: String })
  @ApiQuery({ name: 'status', required: false, enum: ['draft', 'published', 'archived', 'deprecated'] })
  @ApiQuery({ name: 'isPublic', required: false, type: Boolean })
  @ApiQuery({ name: 'page', required: false, type: Number, example: 1 })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 20 })
  async listReports(
    @CurrentUser() user: User,
    @Query() filters: any,
  ): Promise<any> {
    const { page = 1, limit = 20, ...filterOptions } = filters;
    const pageNumber = Number.isFinite(Number(page)) ? Math.max(1, Math.floor(Number(page))) : 1;
    const pageSize = Number.isFinite(Number(limit)) ? Math.max(1, Math.min(100, Math.floor(Number(limit)))) : 20;
    return this.reportingService.getReportDefinitions(
      user.organization_id,
      filterOptions,
      pageSize,
      (pageNumber - 1) * pageSize,
      { userId: user.id, role: user.role, teamId: user.team_id },
    );
  }

  @Get('sources')
  @RequirePermissions('reporting:read')
  @ApiOperation({ summary: 'List tenant-scoped report sources and safe columns' })
  @ApiResponse({ status: 200, description: 'Available report sources' })
  async listReportSources(): Promise<any[]> {
    return this.reportingService.getReportableSources();
  }

  @Get('reports/:reportId')
  @RequirePermissions('reporting:read')
  @ApiOperation({ summary: 'Get report definition' })
  @ApiResponse({ status: 200, description: 'Report definition' })
  @ApiParam({ name: 'reportId', description: 'Report ID' })
  async getReport(
    @CurrentUser() user: User,
    @Param('reportId', ParseUUIDPipe) reportId: string,
  ): Promise<any> {
    return this.reportingService.getAccessibleReportDefinition(reportId, user.organization_id, {
      userId: user.id, role: user.role, teamId: user.team_id,
    });
  }

  @Put('reports/:reportId')
  @RequirePermissions('reporting:write')
  @ApiOperation({ summary: 'Update report definition' })
  @ApiResponse({ status: 200, description: 'Report definition updated' })
  @ApiParam({ name: 'reportId', description: 'Report ID' })
  async updateReport(
    @CurrentUser() user: User,
    @Param('reportId', ParseUUIDPipe) reportId: string,
    @Body() data: any,
  ): Promise<any> {
    return this.reportingService.updateReportDefinition(reportId, user.organization_id, user.id, data, {
      userId: user.id, role: user.role, teamId: user.team_id,
    });
  }

  @Post('reports/:reportId/publish')
  @RequirePermissions('reporting:write')
  @ApiOperation({ summary: 'Publish report definition' })
  @ApiResponse({ status: 200, description: 'Report definition published' })
  @ApiParam({ name: 'reportId', description: 'Report ID' })
  async publishReport(
    @CurrentUser() user: User,
    @Param('reportId', ParseUUIDPipe) reportId: string,
  ): Promise<any> {
    return this.reportingService.publishReportDefinition(reportId, user.organization_id, user.id, {
      userId: user.id, role: user.role, teamId: user.team_id,
    });
  }

  @Delete('reports/:reportId')
  @RequirePermissions('reporting:write')
  @ApiOperation({ summary: 'Delete report definition' })
  @ApiResponse({ status: 200, description: 'Report definition deleted' })
  @ApiParam({ name: 'reportId', description: 'Report ID' })
  async deleteReport(
    @CurrentUser() user: User,
    @Param('reportId', ParseUUIDPipe) reportId: string,
  ): Promise<void> {
    return this.reportingService.deleteReportDefinition(reportId, user.organization_id, {
      userId: user.id, role: user.role, teamId: user.team_id,
    });
  }

  // ==================== REPORT EXECUTION ====================

  @Post('reports/:reportId/execute')
  @RequirePermissions('reporting:execute')
  @ApiOperation({ summary: 'Execute report' })
  @ApiResponse({ status: 200, description: 'Report execution result' })
  @ApiParam({ name: 'reportId', description: 'Report ID' })
  async executeReport(
    @CurrentUser() user: User,
    @Param('reportId', ParseUUIDPipe) reportId: string,
    @Body() request: {
      parameters?: Record<string, any>;
    },
  ): Promise<any> {
    return this.reportingService.executeReport(user.organization_id, user.id, {
      report_id: reportId,
      parameters: request?.parameters || {},
    }, { userId: user.id, role: user.role, teamId: user.team_id });
  }

  @Post('reports/:reportId/export')
  @RequirePermissions('reporting:execute')
  @ApiOperation({ summary: 'Generate a bounded CSV or JSON report download' })
  @ApiResponse({ status: 200, description: 'Export filename, MIME type, and content' })
  async exportReport(
    @CurrentUser() user: User,
    @Param('reportId', ParseUUIDPipe) reportId: string,
    @Body() request: { parameters?: Record<string, any>; format: 'csv' | 'json' },
  ): Promise<any> {
    return this.reportingService.exportReport(
      user.organization_id,
      user.id,
      reportId,
      request?.parameters || {},
      request?.format,
      { userId: user.id, role: user.role, teamId: user.team_id },
    );
  }

  @Get('reports/:reportId/executions')
  @RequirePermissions('reporting:read')
  @ApiOperation({ summary: 'Get report executions' })
  @ApiResponse({ status: 200, description: 'Report executions' })
  @ApiParam({ name: 'reportId', description: 'Report ID' })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 50 })
  async getReportExecutions(
    @CurrentUser() user: User,
    @Param('reportId', ParseUUIDPipe) reportId: string,
    @Query('limit') limit?: number,
  ): Promise<any[]> {
    return this.reportingService.getReportExecutions(user.organization_id, reportId, limit, {
      userId: user.id, role: user.role, teamId: user.team_id,
    });
  }

  @Get('executions/:executionId')
  @RequirePermissions('reporting:read')
  @ApiOperation({ summary: 'Get report execution' })
  @ApiResponse({ status: 200, description: 'Report execution' })
  @ApiParam({ name: 'executionId', description: 'Execution ID' })
  async getReportExecution(
    @CurrentUser() user: User,
    @Param('executionId', ParseUUIDPipe) executionId: string,
  ): Promise<any> {
    return this.reportingService.getReportExecution(executionId, user.organization_id, {
      userId: user.id, role: user.role, teamId: user.team_id,
    });
  }

  // ==================== DASHBOARDS ====================

  @Post('dashboards')
  @RequirePermissions('reporting:write')
  @ApiOperation({ summary: 'Create dashboard' })
  @ApiResponse({ status: 201, description: 'Dashboard created' })
  async createDashboard(
    @CurrentUser() user: User,
    @Body() data: {
      name: string;
      description?: string;
      category: 'executive' | 'operational' | 'analytical' | 'tactical' | 'personal' | 'shared';
      layout: any;
      globalFilters?: any;
      theme?: any;
      isPublic?: boolean;
      sharing?: any;
    },
  ): Promise<any> {
    return this.reportingService.createDashboard(user.organization_id, user.id, data);
  }

  @Get('dashboards')
  @RequirePermissions('reporting:read')
  @ApiOperation({ summary: 'List dashboards' })
  @ApiResponse({ status: 200, description: 'Dashboards' })
  @ApiQuery({ name: 'category', required: false, type: String })
  @ApiQuery({ name: 'ownerId', required: false, type: String })
  @ApiQuery({ name: 'isPublic', required: false, type: Boolean })
  @ApiQuery({ name: 'status', required: false, enum: ['draft', 'published', 'archived'] })
  async listDashboards(
    @CurrentUser() user: User,
    @Query() filters: any,
  ): Promise<any[]> {
    return this.reportingService.getDashboards(user.organization_id, filters, user.id, user.role, user.team_id);
  }

  @Get('dashboards/:dashboardId')
  @RequirePermissions('reporting:read')
  @ApiOperation({ summary: 'Get dashboard' })
  @ApiResponse({ status: 200, description: 'Dashboard' })
  @ApiParam({ name: 'dashboardId', description: 'Dashboard ID' })
  async getDashboard(
    @CurrentUser() user: User,
    @Param('dashboardId', ParseUUIDPipe) dashboardId: string,
  ): Promise<any> {
    return this.reportingService.getDashboard(dashboardId, user.organization_id, user.id, user.role, user.team_id);
  }

  @Put('dashboards/:dashboardId')
  @RequirePermissions('reporting:write')
  @ApiOperation({ summary: 'Update dashboard' })
  @ApiResponse({ status: 200, description: 'Dashboard updated' })
  @ApiParam({ name: 'dashboardId', description: 'Dashboard ID' })
  async updateDashboard(
    @CurrentUser() user: User,
    @Param('dashboardId', ParseUUIDPipe) dashboardId: string,
    @Body() data: any,
  ): Promise<any> {
    return this.reportingService.updateDashboard(dashboardId, user.organization_id, user.id, data, user.role, user.team_id);
  }

  @Post('dashboards/:dashboardId/widgets')
  @RequirePermissions('reporting:write')
  @ApiOperation({ summary: 'Add widget to dashboard' })
  @ApiResponse({ status: 200, description: 'Widget added' })
  @ApiParam({ name: 'dashboardId', description: 'Dashboard ID' })
  async addWidget(
    @CurrentUser() user: User,
    @Param('dashboardId', ParseUUIDPipe) dashboardId: string,
    @Body() widget: any,
  ): Promise<any> {
    return this.reportingService.addWidgetToDashboard(dashboardId, user.organization_id, user.id, widget, user.role, user.team_id);
  }

  @Delete('dashboards/:dashboardId/widgets/:widgetId')
  @RequirePermissions('reporting:write')
  @ApiOperation({ summary: 'Remove widget from dashboard' })
  @ApiResponse({ status: 200, description: 'Widget removed' })
  @ApiParam({ name: 'dashboardId', description: 'Dashboard ID' })
  @ApiParam({ name: 'widgetId', description: 'Widget ID' })
  async removeWidget(
    @CurrentUser() user: User,
    @Param('dashboardId', ParseUUIDPipe) dashboardId: string,
    @Param('widgetId') widgetId: string,
  ): Promise<any> {
    return this.reportingService.removeWidgetFromDashboard(dashboardId, user.organization_id, user.id, widgetId, user.role, user.team_id);
  }

  @Put('dashboards/:dashboardId/share')
  @RequirePermissions('reporting:write')
  @ApiOperation({ summary: 'Share dashboard' })
  @ApiResponse({ status: 200, description: 'Dashboard sharing updated' })
  @ApiParam({ name: 'dashboardId', description: 'Dashboard ID' })
  async shareDashboard(
    @CurrentUser() user: User,
    @Param('dashboardId', ParseUUIDPipe) dashboardId: string,
    @Body() sharing: any,
  ): Promise<any> {
    return this.reportingService.shareDashboard(dashboardId, user.organization_id, user.id, sharing, user.role, user.team_id);
  }

  @Post('dashboards/:dashboardId/favorite')
  @RequirePermissions('reporting:read')
  @ApiOperation({ summary: 'Favorite dashboard' })
  @ApiResponse({ status: 200, description: 'Dashboard favorited' })
  @ApiParam({ name: 'dashboardId', description: 'Dashboard ID' })
  async favoriteDashboard(
    @CurrentUser() user: User,
    @Param('dashboardId', ParseUUIDPipe) dashboardId: string,
  ): Promise<any> {
    return this.reportingService.favoriteDashboard(dashboardId, user.organization_id, user.id, user.role, user.team_id);
  }

  // ==================== KPIs ====================

  @Post('kpis')
  @RequirePermissions('reporting:write')
  @ApiOperation({ summary: 'Create KPI' })
  @ApiResponse({ status: 201, description: 'KPI created' })
  async createKPI(
    @CurrentUser() user: User,
    @Body() data: any,
  ): Promise<any> {
    return this.reportingService.createKPI(user.organization_id, user.id, data);
  }

  @Get('kpis')
  @RequirePermissions('reporting:read')
  @ApiOperation({ summary: 'List KPIs' })
  @ApiResponse({ status: 200, description: 'KPIs' })
  @ApiQuery({ name: 'category', required: false, type: String })
  @ApiQuery({ name: 'isActive', required: false, type: Boolean })
  async listKPIs(
    @CurrentUser() user: User,
    @Query() filters: any,
  ): Promise<any[]> {
    return this.reportingService.getKPIs(user.organization_id, filters);
  }

  @Get('kpis/:kpiId')
  @RequirePermissions('reporting:read')
  @ApiOperation({ summary: 'Get KPI' })
  @ApiResponse({ status: 200, description: 'KPI' })
  @ApiParam({ name: 'kpiId', description: 'KPI ID' })
  async getKPI(
    @CurrentUser() user: User,
    @Param('kpiId', ParseUUIDPipe) kpiId: string,
  ): Promise<any> {
    return this.reportingService.getKPI(kpiId, user.organization_id);
  }

  @Post('kpis/:kpiId/calculate')
  @RequirePermissions('reporting:execute')
  @ApiOperation({ summary: 'Calculate KPI value for period' })
  @ApiResponse({ status: 200, description: 'KPI value calculated' })
  @ApiParam({ name: 'kpiId', description: 'KPI ID' })
  async calculateKPI(
    @CurrentUser() user: User,
    @Param('kpiId', ParseUUIDPipe) kpiId: string,
    @Body() data: {
      period: string;
      periodStart: string;
      periodEnd: string;
    },
  ): Promise<any> {
    return this.reportingService.calculateKPIValue(
      user.organization_id,
      kpiId,
      data.period,
      new Date(data.periodStart),
      new Date(data.periodEnd),
    );
  }

  @Get('kpis/:kpiId/values')
  @RequirePermissions('reporting:read')
  @ApiOperation({ summary: 'Get KPI historical values' })
  @ApiResponse({ status: 200, description: 'KPI values' })
  @ApiParam({ name: 'kpiId', description: 'KPI ID' })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 12 })
  async getKPIValues(
    @CurrentUser() user: User,
    @Param('kpiId', ParseUUIDPipe) kpiId: string,
    @Query('limit') limit?: number,
  ): Promise<any[]> {
    return this.reportingService.getKPIValues(user.organization_id, kpiId, limit);
  }

  @Get('kpis/trends')
  @RequirePermissions('reporting:read')
  @ApiOperation({ summary: 'Get KPI trends' })
  @ApiResponse({ status: 200, description: 'KPI trends' })
  @ApiQuery({ name: 'category', required: false, type: String })
  async getKPITrends(
    @CurrentUser() user: User,
    @Query('category') category?: string,
  ): Promise<any[]> {
    return this.reportingService.getKPITrends(user.organization_id, category);
  }

  // ==================== SCHEDULED REPORTS ====================

  @Post('scheduled-reports')
  @RequirePermissions('reporting:write')
  @ApiOperation({ summary: 'Create scheduled report' })
  @ApiResponse({ status: 201, description: 'Scheduled report created' })
  async createScheduledReport(
    @CurrentUser() user: User,
    @Body() data: {
      reportId: string;
      name: string;
      parameters: Record<string, any>;
      frequency: 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'custom';
      cronExpression?: string;
      timezone?: string;
      delivery: any;
    },
  ): Promise<any> {
    return this.reportingService.createScheduledReport(user.organization_id, user.id, {
      report_id: data.reportId,
      name: data.name,
      parameters: data.parameters || {},
      frequency: data.frequency as 'daily' | 'weekly' | 'monthly' | 'quarterly',
      cronExpression: data.cronExpression,
      timezone: data.timezone,
      delivery: data.delivery,
    }, { userId: user.id, role: user.role, teamId: user.team_id });
  }

  @Get('scheduled-reports')
  @RequirePermissions('reporting:read')
  @ApiOperation({ summary: 'List scheduled reports' })
  @ApiResponse({ status: 200, description: 'Scheduled reports' })
  async listScheduledReports(
    @CurrentUser() user: User,
  ): Promise<any[]> {
    return this.reportingService.getScheduledReports(user.organization_id, {
      userId: user.id, role: user.role, teamId: user.team_id,
    });
  }

  @Post('scheduled-reports/:scheduleId/run')
  @RequirePermissions('reporting:execute')
  @ApiOperation({ summary: 'Run scheduled report now' })
  @ApiResponse({ status: 200, description: 'Scheduled report executed' })
  @ApiParam({ name: 'scheduleId', description: 'Schedule ID' })
  async runScheduledReport(
    @CurrentUser() user: User,
    @Param('scheduleId', ParseUUIDPipe) scheduleId: string,
  ): Promise<any> {
    return this.reportingService.runScheduledReport(scheduleId, user.organization_id, {
      userId: user.id, role: user.role, teamId: user.team_id,
    });
  }

  // ==================== SUBSCRIPTIONS ====================

  @Post('subscriptions')
  @RequirePermissions('reporting:read')
  @ApiOperation({ summary: 'Subscribe to report/dashboard' })
  @ApiResponse({ status: 201, description: 'Subscription created' })
  async subscribe(
    @CurrentUser() user: User,
    @Body() data: {
      reportId?: string;
      dashboardId?: string;
      subscriptionType: 'favorite' | 'scheduled' | 'alert' | 'digest';
      preferences: any;
    },
  ): Promise<any> {
    return this.reportingService.subscribeToReport(user.organization_id, user.id, data, {
      userId: user.id, role: user.role, teamId: user.team_id,
    });
  }

  @Get('subscriptions')
  @RequirePermissions('reporting:read')
  @ApiOperation({ summary: 'Get user subscriptions' })
  @ApiResponse({ status: 200, description: 'User subscriptions' })
  async getSubscriptions(
    @CurrentUser() user: User,
  ): Promise<any[]> {
    return this.reportingService.getUserSubscriptions(user.organization_id, user.id, {
      userId: user.id, role: user.role, teamId: user.team_id,
    });
  }

  @Delete('subscriptions/:subscriptionId')
  @RequirePermissions('reporting:read')
  @ApiOperation({ summary: 'Remove a report or dashboard subscription' })
  @ApiResponse({ status: 200, description: 'Subscription removed' })
  async unsubscribe(
    @CurrentUser() user: User,
    @Param('subscriptionId', ParseUUIDPipe) subscriptionId: string,
  ): Promise<void> {
    return this.reportingService.unsubscribe(user.organization_id, user.id, subscriptionId);
  }
}

export * from './advanced-reporting.controller';
