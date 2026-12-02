import {
  Controller,
  Get,
  Post,
  Param,
  Query,
  Req,
  Res,
  UseGuards,
  ParseUUIDPipe,
} from '@nestjs/common';
import type { Response } from 'express';
import { AuditService } from './audit.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import {
  optionalDate,
  parseBoundedInt,
  parsePagination,
} from '../utils/validation.util';

@Controller('api/v1/private/audit')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get('logs')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async listLogs(@Query() query: any, @Req() req: any) {
    const paging = parsePagination(query, {
      defaultLimit: 50,
      maxLimit: 200,
    });
    const result = await this.auditService.findByOrganization({
      organization_id: req.user.organization_id,
      q: query.q,
      actorUserId: query.actor_user_id,
      action: query.action,
      resourceType: query.resource_type,
      resourceId: query.resource_id,
      startDate: optionalDate(query.start_date, 'start_date'),
      endDate: optionalDate(query.end_date, 'end_date'),
      page: paging.page,
      limit: paging.limit,
    });
    return result;
  }

  @Get('summary')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async getSummary(@Query() query: any, @Req() req: any) {
    return this.auditService.getActionSummary({
      organization_id: req.user.organization_id,
      startDate: optionalDate(query.start_date, 'start_date'),
      endDate: optionalDate(query.end_date, 'end_date'),
    });
  }

  @Get('report')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async getReport(@Query() query: any, @Req() req: any) {
    return this.auditService.generateReport({
      organization_id: req.user.organization_id,
      startDate: optionalDate(query.start_date, 'start_date'),
      endDate: optionalDate(query.end_date, 'end_date'),
    });
  }

  @Get('resource/:type/:id')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async getResourceAuditTrail(
    @Req() req: any,
    @Param('type') resourceType: string,
    @Param('id', ParseUUIDPipe) resourceId: string,
  ) {
    return this.auditService.findByResource(
      req.user.organization_id,
      resourceType,
      resourceId,
    );
  }

  @Get('export')
  @Roles(Role.ORG_ADMIN)
  async exportCSV(@Query() query: any, @Req() req: any, @Res() res: Response) {
    const result = await this.auditService.exportToCSV({
      organization_id: req.user.organization_id,
      actorUserId: query.actor_user_id,
      action: query.action,
      resourceType: query.resource_type,
      resourceId: query.resource_id,
      startDate: optionalDate(query.start_date, 'start_date'),
      endDate: optionalDate(query.end_date, 'end_date'),
    });
    res.setHeader('Content-Type', result.mime_type);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${result.filename}"`,
    );
    res.send(result.content);
  }

  @Get('anomalies')
  @Roles(Role.ORG_ADMIN)
  async detectAnomalies(@Req() req: any, @Query('hours') hours: string) {
    return this.auditService.detectAnomalies(
      req.user.organization_id,
      parseBoundedInt(hours, 24, 1, 24 * 90),
    );
  }

  @Get('verify-immutability')
  @Roles(Role.ORG_ADMIN)
  async verifyImmutability(@Req() req: any, @Query() query: any) {
    return this.auditService.verifyImmutability(
      req.user.organization_id,
      optionalDate(query.start_date, 'start_date'),
      optionalDate(query.end_date, 'end_date'),
      req.user.id,
    );
  }

  @Get('login-history')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async loginHistory(
    @Req() req: any,
    @Query('userId') userId: string,
    @Query('limit') limit: string,
  ) {
    return this.auditService.getLoginHistory(
      req.user.organization_id,
      userId,
      parseBoundedInt(limit, 100, 1, 500),
    );
  }
}
