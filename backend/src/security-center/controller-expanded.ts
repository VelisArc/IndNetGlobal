import {
  Body,
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  UseGuards,
  Req,
  Query,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { SecurityCenterExpandedService } from './service-expanded';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import {
  CreateSecurityEventDto,
  UpdateSecurityEventDto,
  SecurityEventQueryDto,
  AlertRuleDto,
  ThreatIndicatorDto,
} from './dto/create-security-event.dto';

const securityRoles = [
  Role.SUPER_ADMIN,
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.ORG_ADMIN,
  Role.APPROVER,
];

@Controller('api/v1/private/security')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class SecurityCenterExpandedController {
  constructor(
    private readonly security: SecurityCenterExpandedService,
  ) {}

  // ============================================================
  // ENHANCED SECURITY EVENTS
  // ============================================================

  @Post('events/enhanced')
  @Roles(...securityRoles)
  async createEnhancedEvent(
    @Req() req: any,
    @Body() body: CreateSecurityEventDto,
  ) {
    return this.security.createEnhancedEvent(
      req.user.organization_id,
      req.user.id,
      body as any,
    );
  }

  @Get('events/enhanced')
  @Roles(...securityRoles)
  async listEnhancedEvents(
    @Req() req: any,
    @Query() query: SecurityEventQueryDto,
  ) {
    return this.security.listEnhancedEvents(req.user.organization_id, query as any);
  }

  @Patch('events/enhanced/:id/resolve')
  @Roles(...securityRoles)
  async resolveEvent(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { resolution_notes?: string },
  ) {
    return this.security.resolveEvent(
      req.user.organization_id,
      id,
      req.user.id,
      body.resolution_notes,
    );
  }

  @Patch('events/enhanced/:id/escalate')
  @Roles(...securityRoles)
  async escalateEvent(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.security.escalateEvent(
      req.user.organization_id,
      id,
      req.user.id,
    );
    return { escalated: true };
  }

  @Post('events/enhanced/bulk')
  @Roles(...securityRoles)
  async bulkCreateEvents(
    @Req() req: any,
    @Body() body: { events: CreateSecurityEventDto[] },
  ) {
    return this.security.bulkCreateSecurityEvents(
      req.user.organization_id,
      req.user.id,
      body.events as any,
    );
  }

  // ============================================================
  // ALERT RULES ENGINE
  // ============================================================

  @Post('alerts/rules')
  @Roles(...securityRoles)
  async createAlertRule(
    @Req() req: any,
    @Body() body: AlertRuleDto,
  ) {
    return this.security.createAlertRule(
      req.user.organization_id,
      body as any,
    );
  }

  @Get('alerts/rules')
  @Roles(...securityRoles)
  async listAlertRules(
    @Req() req: any,
    @Query('search') search?: string,
    @Query('active') active?: string,
  ) {
    return this.security.listAlertRules(req.user.organization_id, {
      search,
      is_active: active === 'true',
    });
  }

  @Patch('alerts/rules/:id')
  @Roles(...securityRoles)
  async updateAlertRule(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Partial<AlertRuleDto>,
  ) {
    return this.security.updateAlertRule(req.user.organization_id, id, body as any);
  }

  @Delete('alerts/rules/:id')
  @Roles(...securityRoles)
  async deleteAlertRule(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.security.deleteAlertRule(req.user.organization_id, id);
    return { deleted: true };
  }

  // ============================================================
  // THREAT INTELLIGENCE
  // ============================================================

  @Post('threat-indicators')
  @Roles(...securityRoles)
  async addThreatIndicator(
    @Req() req: any,
    @Body() body: ThreatIndicatorDto,
  ) {
    return this.security.addThreatIndicator(
      req.user.organization_id,
      { ...body as any, added_by: req.user.id } as any,
    );
  }

  @Get('threat-indicators')
  @Roles(...securityRoles)
  async listThreatIndicators(
    @Req() req: any,
    @Query('type') type?: string,
  ) {
    return this.security.listThreatIndicators(req.user.organization_id, { type });
  }

  @Post('threat-match')
  @Roles(...securityRoles)
  async checkThreatMatch(
    @Req() req: any,
    @Body() body: { ip_address?: string; user_agent?: string; email?: string },
  ) {
    return this.security.checkThreatMatch(
      req.user.organization_id,
      body.ip_address,
      body.user_agent,
      body.email,
    );
  }

  @Post('threat-indicators/bulk')
  @Roles(...securityRoles)
  async bulkImportThreatIndicators(
    @Req() req: any,
    @Body() body: { indicators: ThreatIndicatorDto[] },
  ) {
    return this.security.bulkImportThreatIndicators(
      req.user.organization_id,
      body.indicators as any,
      req.user.id,
    );
  }

  // ============================================================
  // SECURITY INCIDENTS MANAGEMENT
  // ============================================================

  @Post('incidents')
  @Roles(...securityRoles)
  async createIncident(
    @Req() req: any,
    @Body() body: any,
  ) {
    return this.security.createIncident(req.user.organization_id, {
      ...body,
      reported_by: req.user.id,
    });
  }

  @Get('incidents')
  @Roles(...securityRoles)
  async listIncidents(
    @Req() req: any,
    @Query() query: any,
  ) {
    return this.security.listIncidents(req.user.organization_id, {
      status: query.status,
      priority: query.priority,
      assigned_to: query.assigned_to,
      limit: query.limit ? parseInt(query.limit, 10) : 25,
      page: query.page ? parseInt(query.page, 10) : 1,
    });
  }

  @Patch('incidents/:id')
  @Roles(...securityRoles)
  async updateIncident(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.security.updateIncident(req.user.organization_id, id, body);
  }

  // ============================================================
  // COMPLIANCE AUDITING
  // ============================================================

  @Post('compliance/audit')
  @Roles(...securityRoles)
  async recordComplianceAudit(
    @Req() req: any,
    @Body() body: any,
  ) {
    return this.security.recordComplianceAudit(
      req.user.organization_id,
      { ...body, performed_by: req.user.id },
    );
  }

  @Get('compliance/audit')
  @Roles(...securityRoles)
  async listComplianceAudits(
    @Req() req: any,
    @Query('type') type?: string,
    @Query('standard') standard?: string,
    @Query('violations') violations?: string,
  ) {
    return this.security.listComplianceAudits(req.user.organization_id, {
      audit_type: type,
      compliance_standard: standard,
      is_compliant: violations === 'true' ? false : undefined,
    });
  }

  @Patch('compliance/audit/:id/verify')
  @Roles(...securityRoles)
  async verifyCompliance(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { is_compliant: boolean },
  ) {
    return this.security.verifyCompliance(
      req.user.organization_id,
      id,
      req.user.id,
      body.is_compliant,
    );
  }

  // ============================================================
  // SECURITY DASHBOARD
  // ============================================================

  @Get('dashboard/metrics')
  @Roles(...securityRoles)
  async getSecurityDashboardMetrics(
    @Req() req: any,
    @Query('days') days?: string,
  ) {
    return this.security.getSecurityDashboardMetrics(
      req.user.organization_id,
      days ? parseInt(days, 10) : 30,
    );
  }
}