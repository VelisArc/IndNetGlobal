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
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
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
      organizationId: req.user.organization_id,
      q: query.q,
      actorUserId: query.actor_user_id,
      action: query.action,
      actionKind: query.action_kind,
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
      organizationId: req.user.organization_id,
      startDate: optionalDate(query.start_date, 'start_date'),
      endDate: optionalDate(query.end_date, 'end_date'),
    });
  }

  @Get('report')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async getReport(@Query() query: any, @Req() req: any) {
    return this.auditService.generateReport({
      organizationId: req.user.organization_id,
      startDate: optionalDate(query.start_date, 'start_date'),
      endDate: optionalDate(query.end_date, 'end_date'),
    });
  }

  @Get('resource/:type/:id')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async getResourceAuditTrail(
    @Req() req: any,
    @Res({ passthrough: true }) res: Response,
    @Param('type') resourceType: string,
    @Param('id', ParseUUIDPipe) resourceId: string,
  ) {
    const result = await this.auditService.resourceHistory(req.user.organization_id, resourceType, resourceId, 1000);
    res.setHeader('Deprecation', 'true');
    if (result.next_cursor) res.setHeader('X-Audit-Next-Cursor', result.next_cursor);
    return result.items;
  }

  @Get('resource/:type/:id/history')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  resourceHistory(@Req() req: any, @Param('type') type: string, @Param('id') id: string, @Query() query: any) {
    return this.auditService.resourceHistory(req.user.organization_id, type, id,
      parseBoundedInt(query.limit, 50, 1, 200), query.cursor);
  }

  @Get('export')
  @Roles(Role.ORG_ADMIN)
  async exportCSV(@Query() query: any, @Req() req: any, @Res() res: Response) {
    const params = { organizationId: req.user.organization_id, q: query.q,
      actorUserId: query.actor_user_id, action: query.action, actionKind: query.action_kind, resourceType: query.resource_type,
      resourceId: query.resource_id, startDate: optionalDate(query.start_date, 'start_date'),
      endDate: optionalDate(query.end_date, 'end_date') };
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="audit-logs-' + new Date().toISOString().slice(0, 10) + '.csv"');
    await pipeline(Readable.from(this.auditService.exportCSV(params)), res);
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

  @Post('checkpoints')
  @Roles(Role.ORG_ADMIN)
  async createCheckpoint(@Req() req: any, @Query() query: any) {
    return this.auditService.verifyImmutability(req.user.organization_id,
      optionalDate(query.start_date, 'start_date'), optionalDate(query.end_date, 'end_date'), req.user.id, true);
  }

  @Get('checkpoints')
  @Roles(Role.ORG_ADMIN)
  listCheckpoints(@Req() req: any, @Query() query: any) {
    const { page, limit } = parsePagination(query, { defaultLimit: 20, maxLimit: 100 });
    return this.auditService.listCheckpoints(req.user.organization_id, page, limit);
  }

  @Get('checkpoints/:id/verify')
  @Roles(Role.ORG_ADMIN)
  verifyCheckpoint(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.auditService.verifyCheckpoint(req.user.organization_id, id);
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
