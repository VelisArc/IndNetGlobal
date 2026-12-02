import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Param,
  Body,
  Query,
  Req,
  UseGuards,
  UsePipes,
  ValidationPipe,
  ParseUUIDPipe,
  HttpException,
  HttpStatus,
  BadRequestException,
} from '@nestjs/common';
import { OperationsCommandCenterService } from './operations-command-center.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import {
  requireFields,
  requireString,
  requireNumber,
} from '../utils/validation.util';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.FINANCE_VIEWER,
  Role.VIEWER,
];

const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
];

@Controller('api/v1/private/operations-command-center')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
export class OperationsCommandCenterController {
  constructor(private readonly service: OperationsCommandCenterService) {}

  private getOrgId(@Req() req: any): string {
    return req.user.organization_id;
  }

  private getActorId(@Req() req: any): string {
    return req.user.id;
  }

  // ============================================================
  // Widgets
  // ============================================================

  @Post('widgets')
  @Roles(...WRITE_ROLES)
  async createWidget(@Body() dto: any, @Req() req: any) {
    requireFields(dto, ['name', 'widget_type']);
    return this.service.createWidget(this.getOrgId(req), dto, this.getActorId(req));
  }

  @Get('widgets')
  @Roles(...READ_ROLES)
  async listWidgets(@Req() req: any, @Query() query: any) {
    return this.service.listWidgets(this.getOrgId(req), {
      module: query.module,
      is_active: query.is_active === 'true' ? true : query.is_active === 'false' ? false : undefined,
      page: query.page ? Number(query.page) : undefined,
      limit: query.limit ? Number(query.limit) : undefined,
    });
  }

  @Get('widgets/:id')
  @Roles(...READ_ROLES)
  async getWidget(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
  ) {
    return this.service.getWidget(this.getOrgId(req), id);
  }

  @Put('widgets/:id')
  @Roles(...WRITE_ROLES)
  async updateWidget(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: any,
    @Req() req: any,
  ) {
    return this.service.updateWidget(this.getOrgId(req), id, dto, this.getActorId(req));
  }

  @Delete('widgets/:id')
  @Roles(...WRITE_ROLES)
  async deleteWidget(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
  ) {
    await this.service.deleteWidget(this.getOrgId(req), id, this.getActorId(req));
    return { success: true };
  }

  // ============================================================
  // Operational Alerts
  // ============================================================

  @Post('alerts')
  @Roles(...WRITE_ROLES)
  async createAlert(@Body() dto: any, @Req() req: any) {
    requireFields(dto, ['title', 'message', 'alert_type', 'severity']);
    return this.service.createAlert(this.getOrgId(req), dto, this.getActorId(req));
  }

  @Get('alerts')
  @Roles(...READ_ROLES)
  async listAlerts(@Req() req: any, @Query() query: any) {
    return this.service.listAlerts(this.getOrgId(req), {
      source_module: query.source_module,
      alert_type: query.alert_type,
      severity: query.severity,
      status: query.status,
      page: query.page ? Number(query.page) : undefined,
      limit: query.limit ? Number(query.limit) : undefined,
    });
  }

  @Post('alerts/:id/acknowledge')
  @Roles(...WRITE_ROLES)
  async acknowledgeAlert(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
  ) {
    return this.service.acknowledgeAlert(this.getOrgId(req), id, this.getActorId(req));
  }

  @Post('alerts/:id/resolve')
  @Roles(...WRITE_ROLES)
  async resolveAlert(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { note?: string },
    @Req() req: any,
  ) {
    return this.service.resolveAlert(
      this.getOrgId(req),
      id,
      this.getActorId(req),
      body?.note,
    );
  }

  // ============================================================
  // Metric Snapshots
  // ============================================================

  @Post('metrics')
  @Roles(...WRITE_ROLES)
  async recordMetric(@Body() dto: any, @Req() req: any) {
    requireFields(dto, ['metric_name', 'value']);
    return this.service.recordMetricSnapshot(this.getOrgId(req), dto, this.getActorId(req));
  }

  @Get('metrics')
  @Roles(...READ_ROLES)
  async listMetrics(@Req() req: any, @Query() query: any) {
    return this.service.listMetricSnapshots(this.getOrgId(req), {
      metric_name: query.metric_name,
      module: query.module,
      granularity: query.granularity,
      from: query.from,
      to: query.to,
      page: query.page ? Number(query.page) : undefined,
      limit: query.limit ? Number(query.limit) : undefined,
    });
  }

  // ============================================================
  // Dashboard
  // ============================================================

  @Get('dashboard')
  @Roles(...READ_ROLES)
  async dashboard(@Req() req: any) {
    return this.service.getDashboardData(this.getOrgId(req));
  }

  @Post('refresh-metrics')
  @Roles(Role.OWNER, Role.WORKSPACE_OWNER, Role.SUPER_ADMIN, Role.ORG_ADMIN)
  async refreshMetrics(@Req() req: any) {
    return this.service.refreshModuleMetrics(this.getOrgId(req));
  }
}
