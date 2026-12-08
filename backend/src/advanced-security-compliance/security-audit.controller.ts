import {
  Controller,
  Get,
  Query,
  Param,
  Body,
  Post,
  Req,
  UseGuards,
  ParseUUIDPipe,
  BadRequestException,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { SecurityAuditService } from './security-audit.service';
import { SecurityAuditLog } from './entities/security-audit-log.entity';

@Controller('api/v1/private/security-audit')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Roles(
  Role.SUPER_ADMIN,
  Role.OWNER,
  Role.ORG_ADMIN,
  Role.PLATFORM_SUPPORT,
)
export class SecurityAuditController {
  constructor(private readonly securityAuditService: SecurityAuditService) {}

  @Get('events')
  @Roles(Role.ORG_ADMIN, Role.PLATFORM_SUPPORT)
  async queryEvents(
    @Req() req: any,
    @Query('eventType') eventType?: string,
    @Query('severity') severity?: string,
    @Query('resourceType') resourceType?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('limit') limit?: string,
  ) {
    const eventTypes = eventType?.split(',');
    const severities = severity?.split(',');
    const parsedLimit = limit ? parseInt(limit, 10) : 100;

    return this.securityAuditService.querySecurityEvents(
      req.user.organization_id,
      {
        eventType: eventTypes,
        severity: severities as any,
        resourceType,
        startDate: startDate ? new Date(startDate) : undefined,
        endDate: endDate ? new Date(endDate) : undefined,
        limit: parsedLimit,
      },
    );
  }

  @Get('metrics')
  @Roles(Role.ORG_ADMIN)
  async getMetrics(
    @Req() req: any,
    @Query('days') days?: string,
  ) {
    const daysBack = days ? parseInt(days, 10) : 30;
    return this.securityAuditService.getSecurityMetrics(
      req.user.organization_id,
      daysBack,
    );
  }

  @Get('export')
  @Roles(Role.SUPER_ADMIN, Role.OWNER)
  async exportAuditLog(
    @Req() req: any,
    @Query('format') format?: 'json' | 'csv' | 'pdf',
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    const result = await this.securityAuditService.exportAuditLog(
      req.user.organization_id,
      {
        format: format || 'json',
        startDate: startDate ? new Date(startDate) : undefined,
        endDate: endDate ? new Date(endDate) : undefined,
      },
    );

    if (format === 'csv') {
      return {
        data: result,
        contentType: 'text/csv',
        filename: `security-audit-${new Date().toISOString().split('T')[0]}.csv`,
      };
    }

    return {
      data: result,
      contentType: 'application/json',
    };
  }

  @Post('log')
  @Roles(Role.SUPER_ADMIN, Role.ORG_ADMIN)
  async logSecurityEvent(
    @Req() req: any,
    @Body() body: {
      eventType: string;
      severity: 'low' | 'medium' | 'high' | 'critical';
      resourceType?: string;
      resourceId?: string;
      description: string;
      metadata?: Record<string, any>;
    },
  ) {
    if (!body.eventType || !body.description) {
      throw new BadRequestException('eventType and description are required');
    }

    return this.securityAuditService.logSecurityEvent(
      req.user.organization_id,
      {
        eventType: body.eventType,
        severity: body.severity,
        actorUserId: req.user.id,
        actorIp: req.ip,
        resourceType: body.resourceType,
        resourceId: body.resourceId,
        description: body.description,
        metadata: body.metadata,
      },
    );
  }
}