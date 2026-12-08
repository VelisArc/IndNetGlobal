import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  Req,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../iam/entities/user.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { QualityOperationsCenterService } from './quality-operations-center.service';
import {
  QualityDashboard,
  DashboardWidget,
  AdvancedQualityAlert,
  DashboardLayout,
  WidgetType,
} from './entities';

const QOC_READ_ROLES = [
  'owner', 'org_admin', 'admin', 'quality_manager', 'quality_user', 'viewer', 'analyst', 'executive'
];

const QOC_WRITE_ROLES = [
  'owner', 'org_admin', 'admin', 'quality_manager'
];

@ApiTags('Quality Operations Center')
@Controller('api/v1/private/quality-operations-center')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class QualityOperationsCenterController {
  constructor(private readonly service: QualityOperationsCenterService) {}

  // ============================================================
  // DASHBOARDS
  // ============================================================

  @Post('dashboards')
  @Roles(...QOC_WRITE_ROLES)
  @ApiOperation({ summary: 'Create a new quality dashboard' })
  @ApiResponse({ status: 201, type: QualityDashboard })
  createDashboard(
    @CurrentUser() user: User,
    @Body() body: {
      name: string;
      layout?: DashboardLayout;
      is_public?: boolean;
      sharing_level?: 'owner' | 'team' | 'organization' | 'public';
      description?: string;
      layout_config?: any;
    },
  ): Promise<QualityDashboard> {
    return this.service.createDashboard(user.organization_id, user.id, body);
  }

  @Get('dashboards')
  @Roles(...QOC_READ_ROLES)
  @ApiOperation({ summary: 'List quality dashboards' })
  @ApiQuery({ name: 'is_public', required: false, type: Boolean })
  @ApiQuery({ name: 'is_starred', required: false, type: Boolean })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  getDashboards(
    @CurrentUser() user: User,
    @Query('is_public') is_public?: boolean,
    @Query('is_starred') is_starred?: boolean,
    @Query('page') page = 1,
    @Query('limit') limit = 50,
  ): Promise<{ data: QualityDashboard[]; total: number; page: number; limit: number }> {
    return this.service.getDashboards(user.organization_id, { is_public, is_starred, page, limit });
  }

  @Get('dashboards/:id')
  @Roles(...QOC_READ_ROLES)
  @ApiOperation({ summary: 'Get quality dashboard by ID' })
  @ApiResponse({ status: 200, type: QualityDashboard })
  getDashboard(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<QualityDashboard> {
    return this.service.getDashboard(user.organization_id, id);
  }

  @Put('dashboards/:id')
  @Roles(...QOC_WRITE_ROLES)
  @ApiOperation({ summary: 'Update quality dashboard' })
  @ApiResponse({ status: 200, type: QualityDashboard })
  updateDashboard(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Partial<QualityDashboard>,
  ): Promise<QualityDashboard> {
    return this.service.updateDashboard(user.organization_id, id, user.id, body);
  }

  @Delete('dashboards/:id')
  @Roles(...QOC_WRITE_ROLES)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete quality dashboard' })
  deleteDashboard(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.service.deleteDashboard(user.organization_id, id, user.id);
  }

  // ============================================================
  // WIDGETS
  // ============================================================

  @Post('dashboards/:dashboardId/widgets')
  @Roles(...QOC_WRITE_ROLES)
  @ApiOperation({ summary: 'Create a widget on dashboard' })
  @ApiResponse({ status: 201, type: DashboardWidget })
  createWidget(
    @CurrentUser() user: User,
    @Param('dashboardId', ParseUUIDPipe) dashboardId: string,
    @Body() body: {
      type: WidgetType;
      title: string;
      position_x: number;
      position_y: number;
      width?: number;
      height?: number;
      data_source: any;
      visualization_options?: any;
      is_active?: boolean;
      refresh_config?: any;
    },
  ): Promise<DashboardWidget> {
    return this.service.createWidget(user.organization_id, dashboardId, user.id, body);
  }

  @Get('dashboards/:dashboardId/widgets')
  @Roles(...QOC_READ_ROLES)
  @ApiOperation({ summary: 'Get widgets for dashboard' })
  getWidgets(
    @Param('dashboardId', ParseUUIDPipe) dashboardId: string,
  ): Promise<DashboardWidget[]> {
    return this.service.getWidgets(dashboardId);
  }

  @Put('widgets/:id')
  @Roles(...QOC_WRITE_ROLES)
  @ApiOperation({ summary: 'Update widget' })
  @ApiResponse({ status: 200, type: DashboardWidget })
  updateWidget(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Partial<DashboardWidget>,
  ): Promise<DashboardWidget> {
    return this.service.updateWidget(user.organization_id, id, user.id, body);
  }

  @Delete('widgets/:id')
  @Roles(...QOC_WRITE_ROLES)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete widget' })
  deleteWidget(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.service.deleteWidget(user.organization_id, id, user.id);
  }

  // ============================================================
  // ADVANCED ALERTS
  // ============================================================

  @Post('alerts')
  @Roles(...QOC_WRITE_ROLES)
  @ApiOperation({ summary: 'Create advanced quality alert' })
  @ApiResponse({ status: 201, type: AdvancedQualityAlert })
  createAlert(
    @CurrentUser() user: User,
    @Body() body: {
      alert_key: string;
      title: string;
      description: string;
      severity: 'info' | 'low' | 'medium' | 'high' | 'critical';
      category?: string;
      product_id?: string;
      product_sku?: string;
      supplier_id?: string;
      location_id?: string;
      current_value?: number;
      threshold_value?: number;
      dimensions?: Record<string, any>;
      expires_at?: Date;
      tags?: string[];
      notifications?: any;
    },
  ): Promise<AdvancedQualityAlert> {
    return this.service.createAdvancedAlert(user.organization_id, user.id, body);
  }

  @Get('alerts')
  @Roles(...QOC_READ_ROLES)
  @ApiOperation({ summary: 'List advanced quality alerts' })
  @ApiQuery({ name: 'severity', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'category', required: false })
  @ApiQuery({ name: 'product_id', required: false })
  @ApiQuery({ name: 'supplier_id', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  getAlerts(
    @CurrentUser() user: User,
    @Query('severity') severity?: 'info' | 'low' | 'medium' | 'high' | 'critical',
    @Query('status') status?: 'new' | 'acknowledged' | 'in_progress' | 'resolved' | 'closed',
    @Query('category') category?: string,
    @Query('product_id') product_id?: string,
    @Query('supplier_id') supplier_id?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 50,
  ): Promise<{ data: AdvancedQualityAlert[]; total: number; page: number; limit: number }> {
    return this.service.getAlerts(user.organization_id, {
      severity,
      status,
      category,
      product_id,
      supplier_id,
      page,
      limit,
    });
  }

  @Put('alerts/:id/acknowledge')
  @Roles(...QOC_WRITE_ROLES)
  @ApiOperation({ summary: 'Acknowledge quality alert' })
  @ApiResponse({ status: 200, type: AdvancedQualityAlert })
  acknowledgeAlert(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AdvancedQualityAlert> {
    return this.service.acknowledgeAlert(user.organization_id, id, user.id);
  }

  @Put('alerts/:id/resolve')
  @Roles(...QOC_WRITE_ROLES)
  @ApiOperation({ summary: 'Resolve quality alert' })
  @ApiResponse({ status: 200, type: AdvancedQualityAlert })
  resolveAlert(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AdvancedQualityAlert> {
    return this.service.resolveAlert(user.organization_id, id, user.id);
  }

  // ============================================================
  // ANALYTICS & INSIGHTS
  // ============================================================

  @Get('insights')
  @Roles(...QOC_READ_ROLES)
  @ApiOperation({ summary: 'Get quality insights' })
  @ApiQuery({ name: 'timeRange', required: false, enum: ['24h', '7d', '30d', '90d', '1y'] })
  @ApiQuery({ name: 'groupBy', required: false })
  @ApiQuery({ name: 'metrics', required: false })
  getInsights(
    @CurrentUser() user: User,
    @Query('timeRange') timeRange = '7d',
    @Query('groupBy') groupBy?: string,
    @Query('metrics') metrics?: string,
  ): Promise<any> {
    return this.service.getQualityInsights(user.organization_id, {
      timeRange: timeRange as any,
      groupBy: groupBy ? groupBy.split(',') : undefined,
      metrics: metrics ? metrics.split(',') : undefined,
    });
  }

  @Get('health')
  @Roles(...QOC_READ_ROLES)
  @ApiOperation({ summary: 'Get quality system health' })
  getHealth(
    @CurrentUser() user: User,
  ): Promise<any> {
    return this.service.getSystemHealth(user.organization_id);
  }
}