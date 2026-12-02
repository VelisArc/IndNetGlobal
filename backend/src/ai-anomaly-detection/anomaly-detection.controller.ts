import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
  Req,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { AnomalyDetectionService } from './anomaly-detection.service';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.FINANCE_VIEWER,
  Role.VIEWER,
];

const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
];

@Controller('api/v1/private/ai-anomaly-detection')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class AnomalyDetectionController {
  constructor(private readonly ad: AnomalyDetectionService) {}

  // ------------------------------------------------------------ Detection Rules
  @Get('rules')
  @Roles(...READ_ROLES)
  listRules(
    @Req() req: any,
    @Query('entity_type') entityType?: string,
    @Query('status') status?: string,
    @Query('severity') severity?: string,
  ) {
    return this.ad.listRules(req.user.organization_id, {
      entity_type: entityType,
      status,
      severity,
    });
  }

  @Post('rules')
  @Roles(...WRITE_ROLES)
  createRule(@Req() req: any, @Body() body: any) {
    return this.ad.createRule(req.user, body);
  }

  @Get('rules/:id')
  @Roles(...READ_ROLES)
  getRule(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.ad.getRule(req.user.organization_id, id);
  }

  @Post('rules/:id/toggle')
  @Roles(...WRITE_ROLES)
  toggleRule(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status: string },
  ) {
    return this.ad.toggleRule(req.user.organization_id, id, body.status);
  }

  // ------------------------------------------------------------ Detected Anomalies
  @Get('anomalies')
  @Roles(...READ_ROLES)
  listAnomalies(
    @Req() req: any,
    @Query('entity_type') entityType?: string,
    @Query('status') status?: string,
    @Query('severity') severity?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.ad.listAnomalies(req.user.organization_id, {
      entity_type: entityType,
      status,
      severity,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('anomalies/:id')
  @Roles(...READ_ROLES)
  getAnomaly(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.ad.getAnomaly(req.user.organization_id, id);
  }

  @Post('anomalies/:id/resolve')
  @Roles(...WRITE_ROLES)
  resolveAnomaly(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: {
      status: string;
      resolution_reason?: string;
      investigation_notes?: string;
    },
  ) {
    return this.ad.resolveAnomaly(
      req.user,
      id,
      body.status,
      body.resolution_reason,
      body.investigation_notes,
    );
  }

  @Post('anomalies/:id/assign')
  @Roles(...WRITE_ROLES)
  assignAnomaly(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { assigned_to: string },
  ) {
    return this.ad.assignAnomaly(req.user.organization_id, id, body.assigned_to);
  }

  // ------------------------------------------------------------ Detection Execution
  @Post('detect')
  @Roles(...WRITE_ROLES)
  runDetection(
    @Req() req: any,
    @Body() body: {
      entity_type?: string;
      lookback_days?: number;
      rule_id?: string;
    },
  ) {
    return this.ad.runDetection(req.user, {
      entity_type: body.entity_type,
      lookback_days: body.lookback_days,
      rule_id: body.rule_id,
    });
  }

  // ------------------------------------------------------------ Feedback
  @Post('feedback')
  @Roles(...WRITE_ROLES)
  submitFeedback(@Req() req: any, @Body() body: any) {
    return this.ad.submitFeedback(req.user, body);
  }

  // ------------------------------------------------------------ Dashboard
  @Get('dashboard')
  @Roles(...READ_ROLES)
  dashboard(@Req() req: any) {
    return this.ad.getDashboard(req.user.organization_id);
  }
}
