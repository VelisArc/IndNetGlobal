import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../iam/entities/user.entity';
import { QualityService } from './quality.service';
import {
  QualityInspection,
  InspectionDisposition,
} from './entities/quality-inspection.entity';
import { QualityNcr, NcrStatus, NcrSeverity } from './entities/quality-ncr.entity';
import { QualityAuditTrail, type AuditAction } from './entities/quality-audit.entity';
import { QualityAlert, type AlertSeverity, type AlertStatus, type AlertType } from './entities/quality-alert.entity';
import { QualityMetric, type MetricType } from './entities/quality-metrics.entity';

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

@Controller('api/v1/private/quality')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class QualityController {
  constructor(private readonly qualityService: QualityService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.qualityService.getSummary(req.user.organization_id);
  }

  @Get('inspections')
  @Roles(...READ_ROLES)
  listInspections(
    @Req() req: any,
    @Query('disposition') disposition?: string,
    @Query('q') q?: string,
  ) {
    return this.qualityService.listInspections(req.user.organization_id, {
      disposition,
      q,
    });
  }

  @Post('inspections')
  @Roles(...WRITE_ROLES)
  recordInspection(@Req() req: any, @Body() body: any) {
    return this.qualityService.recordInspection(req.user, body);
  }

  @Get('ncrs')
  @Roles(...READ_ROLES)
  listNcrs(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('severity') severity?: string,
    @Query('q') q?: string,
  ) {
    return this.qualityService.listNcrs(req.user.organization_id, {
      status,
      severity,
      q,
    });
  }

  @Post('ncrs')
  @Roles(...WRITE_ROLES)
  createNcr(@Req() req: any, @Body() body: any) {
    return this.qualityService.createNcr(req.user, body);
  }

  @Patch('ncrs/:id')
  @Roles(...WRITE_ROLES)
  updateNcr(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.qualityService.updateNcr(req.user, id, body);
  }

  // ============================================================
  // QUALITY AUDIT TRAIL ENDPOINTS
  // ============================================================

  @Get('audit')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Get quality audit trail' })
  @ApiQuery({ name: 'action', required: false })
  @ApiQuery({ name: 'resource_type', required: false })
  @ApiQuery({ name: 'user_id', required: false })
  @ApiQuery({ name: 'from', required: false })
  @ApiQuery({ name: 'to', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  getAuditTrail(
    @Req() req: any,
    @Query('action') action?: AuditAction,
    @Query('resource_type') resource_type?: string,
    @Query('user_id') user_id?: string,
    @Query('from') from?: Date,
    @Query('to') to?: Date,
    @Query('page') page = 1,
    @Query('limit') limit = 50,
  ) {
    return this.qualityService.listAuditTrail(req.user.organization_id, {
      action,
      resource_type,
      user_id,
      date_from: from,
      date_to: to,
      page,
      limit,
    });
  }

  // ============================================================
  // QUALITY METRICS ENDPOINTS
  // ============================================================

  @Post('metrics')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Record quality metric' })
  recordMetric(
    @Req() req: any,
    @Body() body: {
      metric_type: MetricType;
      metric_name: string;
      value: number;
      date?: Date;
      product_id?: string;
      product_sku?: string;
      product_name?: string;
      supplier_id?: string;
      supplier_name?: string;
      location_id?: string;
      location_name?: string;
      sample_size?: number;
      upper_spec_limit?: number;
      lower_spec_limit?: number;
      target_value?: number;
      tolerance?: number;
      units?: string;
      dimensions?: Record<string, any>;
      is_anomaly?: boolean;
      anomaly_score?: number;
      tags?: string[];
    },
  ) {
    return this.qualityService.recordMetric(req.user.organization_id, body);
  }

  @Get('metrics')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Get quality metrics' })
  @ApiQuery({ name: 'metric_type', required: false })
  @ApiQuery({ name: 'product_id', required: false })
  @ApiQuery({ name: 'supplier_id', required: false })
  @ApiQuery({ name: 'is_anomaly', required: false, type: Boolean })
  @ApiQuery({ name: 'from', required: false })
  @ApiQuery({ name: 'to', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  getMetrics(
    @Req() req: any,
    @Query('metric_type') metric_type?: MetricType,
    @Query('product_id') product_id?: string,
    @Query('supplier_id') supplier_id?: string,
    @Query('is_anomaly') is_anomaly?: boolean,
    @Query('from') from?: Date,
    @Query('to') to?: Date,
    @Query('page') page = 1,
    @Query('limit') limit = 100,
  ) {
    return this.qualityService.getMetrics(req.user.organization_id, {
      metric_type,
      product_id,
      supplier_id,
      is_anomaly,
      date_from: from,
      date_to: to,
      page,
      limit,
    });
  }

  // ============================================================
  // QUALITY ALERTS ENDPOINTS
  // ============================================================

  @Post('alerts')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Create quality alert' })
  createAlert(
    @Req() req: any,
    @Body() body: {
      type: 'defect_threshold' | 'ncr_spike' | 'supplier_degradation' | 'process_capability' | 'inspection_failure' | 'trend_analysis' | 'custom_rule';
      severity: AlertSeverity;
      title: string;
      description: string;
      threshold_value?: number;
      actual_value?: number;
      product_id?: string;
      product_name?: string;
      supplier_id?: string;
      supplier_name?: string;
      inspection_id?: string;
      ncr_id?: string;
      rule_criteria?: Record<string, any>;
      notification_targets?: Record<string, any>;
      expires_at?: Date;
      requires_manual_acknowledgment?: boolean;
    },
  ) {
    return this.qualityService.createAlert(req.user.organization_id, req.user, body);
  }

  @Get('alerts')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List quality alerts' })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'severity', required: false })
  @ApiQuery({ name: 'type', required: false })
  @ApiQuery({ name: 'is_anomaly', required: false, type: Boolean })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  getAlerts(
    @Req() req: any,
    @Query('status') status?: AlertStatus,
    @Query('severity') severity?: AlertSeverity,
    @Query('type') type?: AlertType,
    @Query('is_anomaly') is_anomaly?: boolean,
    @Query('page') page = 1,
    @Query('limit') limit = 50,
  ) {
    return this.qualityService.listAlerts(req.user.organization_id, {
      status,
      severity,
      type,
      is_anomaly,
      page,
      limit,
    });
  }

  @Put('alerts/:id/acknowledge')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Acknowledge quality alert' })
  acknowledgeAlert(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { notes?: string },
  ) {
    return this.qualityService.acknowledgeAlert(req.user.organization_id, req.user, id, body.notes);
  }

  @Put('alerts/:id/resolve')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Resolve quality alert' })
  resolveAlert(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { resolution_notes?: string },
  ) {
    return this.qualityService.resolveAlert(req.user.organization_id, req.user, id, body.resolution_notes);
  }

  // ============================================================
  // QUALITY INTEGRATION ENDPOINTS
  // ============================================================

  @Post('inspections/:inspectionId/ncr/:ncrId/link')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Link NCR to inspection' })
  linkNcrToInspection(
    @Req() req: any,
    @Param('inspectionId', ParseUUIDPipe) inspectionId: string,
    @Param('ncrId', ParseUUIDPipe) ncrId: string,
  ) {
    return this.qualityService.linkNcrToInspection(req.user.organization_id, ncrId, inspectionId);
  }

  @Put('inspections/:id/disposition')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Update inspection disposition' })
  updateInspectionDisposition(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { disposition: InspectionDisposition; notes?: string; checklist?: any[] },
  ) {
    return this.qualityService.updateInspectionDisposition(req.user.organization_id, id, req.user, body.disposition, body.notes, body.checklist);
  }

  @Put('ncrs/:id/close')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Close NCR with CAPA' })
  closeNcr(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: {
      root_cause_analysis: string;
      corrective_action: string;
      preventive_action?: string;
    },
  ) {
    return this.qualityService.closeNcr(req.user.organization_id, req.user, id, body);
  }

  @Post('inspections/bulk')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Bulk create inspections' })
  bulkCreateInspections(
    @Req() req: any,
    @Body() body: {
      inspections: Array<{
        sku: string;
        item_name: string;
        sample_size: number;
        defects_found?: number;
        disposition: InspectionDisposition;
        supplier_name?: string;
        lot_number?: string;
        inbound_plan_id?: string;
        checklists?: any[];
        notes?: string;
      }>;
    },
  ) {
    return this.qualityService.bulkCreateInspections(req.user.organization_id, req.user, body.inspections);
  }

  // ============================================================
  // QUALITY DASHBOARD
  // ============================================================

  @Get('dashboard')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Get quality dashboard data' })
  @ApiQuery({ name: 'from', required: true })
  @ApiQuery({ name: 'to', required: true })
  getDashboard(
    @Req() req: any,
    @Query('from') from: Date,
    @Query('to') to: Date,
  ) {
    return this.qualityService.getQualityDashboardData(req.user.organization_id, { from, to });
  }
}
