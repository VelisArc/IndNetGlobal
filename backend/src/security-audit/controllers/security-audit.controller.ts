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
  UseGuards,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { SecurityAuditService } from '../services/security-audit.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { parseBoundedInt } from '../../utils/validation.util';

@Controller('api/v1')
export class SecurityAuditController {
  constructor(private readonly securityAuditService: SecurityAuditService) {}

  @Get('private/admin/security-audit/logs')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles('super_admin', 'org_admin')
  async listSecurityEvents(
    @Req() req: any,
    @Query('severity') severity?: string,
    @Query('eventType') eventType?: string,
    @Query('status') status?: string,
    @Query('userId') userId?: string,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const filters: any = {};
    if (severity && ['low', 'medium', 'high', 'critical'].includes(severity)) {
      filters.severity = severity as any;
    }
    if (eventType) {
      filters.eventType = eventType;
    }
    if (status && ['open', 'investigating', 'resolved', 'escalated'].includes(status)) {
      filters.status = status as any;
    }
    if (userId) {
      filters.userId = userId;
    }

    return this.securityAuditService.listSecurityEvents(
      req.user.organization_id,
      filters,
      {
        page: parseInt(page || '1', 10),
        limit: parseBoundedInt(limit, 50, 1, 100),
      },
    );
  }

  @Get('private/admin/security-audit/logs/:id')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles('super_admin', 'org_admin')
  async getSecurityEvent(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
  ) {
    return this.securityAuditService.getSecurityEvent(req.user.organization_id, id);
  }

  @Put('private/admin/security-audit/logs/:id/status')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles('super_admin', 'org_admin')
  async updateSecurityEventStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
    @Body() body: {
      status: 'open' | 'investigating' | 'resolved' | 'escalated';
      notes?: string;
      evidence?: Record<string, any>;
    },
  ) {
    return this.securityAuditService.updateSecurityEventStatus(
      req.user.organization_id,
      id,
      body.status,
      req.user.id,
      body.evidence,
      body.notes,
    );
  }

  @Get('private/admin/security-audit/summary')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles('super_admin', 'org_admin')
  async getSecuritySummary(
    @Req() req: any,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
  ) {
    return this.securityAuditService.getSecuritySummary(
      req.user.organization_id,
      dateFrom ? new Date(dateFrom) : undefined,
      dateTo ? new Date(dateTo) : undefined,
    );
  }

  @Get('private/admin/security-audit/search')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles('super_admin', 'org_admin')
  async searchSecurityEvents(
    @Req() req: any,
    @Query('q') q: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.securityAuditService.searchSecurityEvents(
      req.user.organization_id,
      q,
      {
        page: parseInt(page || '1', 10),
        limit: parseBoundedInt(limit, 50, 1, 100),
      },
    );
  }

  @Post('private/admin/security-audit/logs/:id/flag')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles('super_admin', 'org_admin')
  async flagForInvestigation(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
    @Body() body: { reason?: string },
  ) {
    return this.securityAuditService.flagForInvestigation(
      req.user.organization_id,
      id,
      body.reason,
    );
  }

  @Delete('private/admin/security-audit/logs/:id')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles('super_admin')
  async deleteSecurityEvent(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
  ) {
    await this.securityAuditService.deleteSecurityEvent(req.user.organization_id, id);
    return { message: 'Security event deleted' };
  }
}