import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { AnalyticsReportsService } from './analytics-reports.service';
import { parsePagination } from '../utils/validation.util';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.FINANCE_VIEWER,
  Role.PRODUCT_DESIGNER,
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

@Controller('api/v1/private/analytics-reports')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class AnalyticsReportsController {
  constructor(private readonly service: AnalyticsReportsService) {}

  @Get()
  @Roles(...READ_ROLES)
  list(@Req() req: any) {
    return this.service.listReports(req.user.organization_id);
  }

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.service.dashboardSummary(req.user.organization_id);
  }

  @Get(':id')
  @Roles(...READ_ROLES)
  get(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getReport(req.user.organization_id, id);
  }

  @Post()
  @Roles(...WRITE_ROLES)
  create(@Req() req: any, @Body() body: any) {
    return this.service.createReport(req.user, body);
  }

  @Patch(':id')
  @Roles(...WRITE_ROLES)
  update(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.updateReport(req.user.organization_id, id, body);
  }

  @Delete(':id')
  @Roles(...WRITE_ROLES)
  remove(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.deleteReport(req.user.organization_id, id);
  }

  @Post(':id/run')
  @Roles(...WRITE_ROLES)
  run(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.runReport(req.user.organization_id, id, req.user.id);
  }

  @Get('snapshots')
  @Roles(...READ_ROLES)
  snapshots(
    @Req() req: any,
    @Query('category') category?: string,
    @Query('metric_name') metricName?: string,
    @Query('limit') limit?: string,
  ) {
    return this.service.getSnapshots(
      req.user.organization_id,
      category,
      metricName,
      limit ? Number(limit) : 100,
    );
  }

  @Post('snapshots')
  @Roles(...WRITE_ROLES)
  captureSnapshot(
    @Req() req: any,
    @Body() body: { category: string; metric_name: string; value: number; unit?: string; dimensions?: Record<string, any> },
  ) {
    return this.service.captureSnapshot(
      req.user.organization_id,
      body.category,
      body.metric_name,
      body.value,
      body.unit || 'count',
      body.dimensions,
    );
  }
}
