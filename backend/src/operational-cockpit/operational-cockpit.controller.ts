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
  Req,
  ParseUUIDPipe,
} from '@nestjs/common';
import { Public } from '../auth/decorators/public.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { OperationalCockpitService } from './operational-cockpit.service';
import {
  OperationalMetric,
  MetricType,
  Aggregation,
  TimeWindow,
} from './entities/operational-metric.entity';
import { ModuleStatus } from './entities/module-health.entity';
import { AlertCondition, AlertRule } from './entities/alert-rule.entity';
import { AlertSeverity, AlertStatus } from './entities/alert.entity';
import { DashboardWidget, type WidgetType } from './entities/dashboard-widget.entity';

@Controller('api/v1/operational-cockpit')
@UseGuards(JwtAuthGuard, RolesGuard)
export class OperationalCockpitController {
  constructor(private readonly cockpit: OperationalCockpitService) {}

  // --------------------------------------------------------------
  // Overview
  // --------------------------------------------------------------
  @Get('overview')
  async overview(@Req() req: any) {
    return this.cockpit.getCockpitOverview(req.user.organization_id);
  }

  // --------------------------------------------------------------
  // Metrics
  // --------------------------------------------------------------
  @Get('metrics')
  listMetrics(@Req() req: any) {
    return this.cockpit.listMetrics(req.user.organization_id);
  }

  @Post('metrics')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OPERATIONS_MANAGER)
  createMetric(@Req() req: any, @Body() body: Partial<OperationalMetric>) {
    return this.cockpit.createMetric(req.user.organization_id, {
      name: body.name,
      display_name: body.display_name,
      description: body.description,
      module: body.module,
      metric_type: body.metric_type as MetricType,
      unit: body.unit,
      source_entity: body.source_entity,
      source_field: body.source_field,
      aggregation: body.aggregation as Aggregation,
      time_window: body.time_window as TimeWindow,
      filters: body.filters,
      target_value: body.target_value,
      warning_threshold: body.warning_threshold,
      critical_threshold: body.critical_threshold,
      is_active: body.is_active,
    });
  }

  @Get('metrics/:id')
  getMetric(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.cockpit.getMetric(req.user.organization_id, id);
  }

  @Put('metrics/:id')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OPERATIONS_MANAGER)
  updateMetric(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Partial<OperationalMetric>,
  ) {
    return this.cockpit.updateMetric(req.user.organization_id, id, body);
  }

  @Delete('metrics/:id')
  @Roles(Role.ORG_ADMIN)
  deleteMetric(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.cockpit.deleteMetric(req.user.organization_id, id);
  }

  // --------------------------------------------------------------
  // Snapshots
  // --------------------------------------------------------------
  @Get('metrics/:id/snapshots')
  listSnapshots(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) metricId: string,
    @Query() query: { period?: string; from?: string; to?: string; limit?: string },
  ) {
    return this.cockpit.listSnapshots(req.user.organization_id, metricId, {
      period: query.period,
      from: query.from ? new Date(query.from) : undefined,
      to: query.to ? new Date(query.to) : undefined,
      limit: query.limit ? parseInt(query.limit, 10) : undefined,
    });
  }

  @Get('metrics/:id/latest')
  getMetricLatest(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) metricId: string,
  ) {
    return this.cockpit.getMetricLatest(req.user.organization_id, metricId);
  }

  @Post('metrics/:id/snapshots')
  @Roles(Role.ORG_ADMIN, Role.OPERATIONS_MANAGER)
  recordSnapshot(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) metricId: string,
    @Body() body: { value: number; timestamp?: string; period?: string; metadata?: Record<string, any> },
  ) {
    return this.cockpit.recordSnapshot(
      metricId,
      req.user.organization_id,
      body.value,
      body.timestamp ? new Date(body.timestamp) : new Date(),
      body.period || '24h',
      body.metadata,
    );
  }

  // --------------------------------------------------------------
  // Module health
  // --------------------------------------------------------------
  @Get('health')
  listHealth(@Req() req: any) {
    return this.cockpit.listModuleHealth(req.user.organization_id);
  }

  @Post('health')
  @Roles(Role.ORG_ADMIN, Role.OPERATIONS_MANAGER)
  recordHealth(
    @Req() req: any,
    @Body() body: {
      module: string;
      status: ModuleStatus;
      response_time_ms?: number;
      error_rate?: number;
      details?: Record<string, any>;
    },
  ) {
    return this.cockpit.recordModuleHealth(
      req.user.organization_id,
      body.module,
      body.status,
      {
        response_time_ms: body.response_time_ms,
        error_rate: body.error_rate,
        details: body.details,
      },
    );
  }

  // --------------------------------------------------------------
  // Alert rules
  // --------------------------------------------------------------
  @Get('alert-rules')
  listAlertRules(@Req() req: any) {
    return this.cockpit.listAlertRules(req.user.organization_id);
  }

  @Post('alert-rules')
  @Roles(Role.ORG_ADMIN, Role.OPERATIONS_MANAGER)
  createAlertRule(@Req() req: any, @Body() body: Partial<AlertRule>) {
    return this.cockpit.createAlertRule(req.user.organization_id, {
      name: body.name,
      description: body.description,
      metric_id: body.metric_id,
      condition: body.condition as AlertCondition,
      threshold_value: body.threshold_value,
      severity: body.severity as AlertSeverity,
      notification_channels: body.notification_channels,
      cooldown_minutes: body.cooldown_minutes,
      is_active: body.is_active,
    });
  }

  @Put('alert-rules/:id')
  @Roles(Role.ORG_ADMIN, Role.OPERATIONS_MANAGER)
  updateAlertRule(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Partial<AlertRule>,
  ) {
    return this.cockpit.updateAlertRule(req.user.organization_id, id, body);
  }

  @Delete('alert-rules/:id')
  @Roles(Role.ORG_ADMIN)
  deleteAlertRule(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.cockpit.deleteAlertRule(req.user.organization_id, id);
  }

  // --------------------------------------------------------------
  // Alerts
  // --------------------------------------------------------------
  @Get('alerts')
  listAlerts(
    @Req() req: any,
    @Query() query: { status?: AlertStatus; severity?: AlertSeverity; limit?: string },
  ) {
    return this.cockpit.listAlerts(req.user.organization_id, {
      status: query.status,
      severity: query.severity,
      limit: query.limit ? parseInt(query.limit, 10) : undefined,
    });
  }

  @Post('alerts/:id/acknowledge')
  acknowledgeAlert(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.cockpit.acknowledgeAlert(req.user.organization_id, id, req.user.id);
  }

  @Post('alerts/:id/resolve')
  resolveAlert(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.cockpit.resolveAlert(req.user.organization_id, id, req.user.id);
  }

  // --------------------------------------------------------------
  // Dashboard widgets
  // --------------------------------------------------------------
  @Get('widgets')
  listWidgets(@Req() req: any) {
    return this.cockpit.listWidgets(req.user.organization_id);
  }

  @Post('widgets')
  @Roles(Role.ORG_ADMIN, Role.OPERATIONS_MANAGER)
  createWidget(@Req() req: any, @Body() body: Partial<DashboardWidget>) {
    return this.cockpit.createWidget(req.user.organization_id, {
      dashboard_name: body.dashboard_name,
      widget_type: body.widget_type as WidgetType,
      title: body.title,
      config: body.config,
      position_x: body.position_x,
      position_y: body.position_y,
      width: body.width,
      height: body.height,
      is_active: body.is_active,
    });
  }

  @Put('widgets/:id')
  @Roles(Role.ORG_ADMIN, Role.OPERATIONS_MANAGER)
  updateWidget(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Partial<DashboardWidget>,
  ) {
    return this.cockpit.updateWidget(req.user.organization_id, id, body);
  }

  @Delete('widgets/:id')
  @Roles(Role.ORG_ADMIN)
  deleteWidget(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.cockpit.deleteWidget(req.user.organization_id, id);
  }
}
