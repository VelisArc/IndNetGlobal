import {
  Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, Req, UseGuards,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { BillingActor, UsageBillingService } from './usage-billing.service';
import type { AggregateStatus, InvoiceLineStatus } from './entities';

const READ_ROLES = [
  Role.OWNER, Role.WORKSPACE_OWNER, Role.SUPER_ADMIN, Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER, Role.APPROVER, Role.FINANCE_VIEWER, Role.VIEWER,
];
const WRITE_ROLES = [
  Role.OWNER, Role.WORKSPACE_OWNER, Role.SUPER_ADMIN, Role.ORG_ADMIN, Role.FINANCE_VIEWER,
];

@Controller('api/v1/private/usage')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class UsageBillingController {
  constructor(private readonly service: UsageBillingService) {}

  private actor(req: any): BillingActor {
    return {
      id: req.user.id || req.user.sub,
      organization_id: req.user.organization_id,
    };
  }

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.service.summary(req.user.organization_id);
  }

  @Get('meters')
  @Roles(...READ_ROLES)
  meters(@Req() req: any, @Query('active_only') activeOnly?: string) {
    return this.service.listMeters(req.user.organization_id, activeOnly === 'true');
  }

  @Post('meters')
  @Roles(...WRITE_ROLES)
  createMeter(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createMeter(this.actor(req), body || {});
  }

  @Patch('meters/:id')
  @Roles(...WRITE_ROLES)
  updateMeter(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.updateMeter(this.actor(req), id, body || {});
  }

  @Post('meters/:id/active')
  @Roles(...WRITE_ROLES)
  setActive(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { active: boolean },
  ) {
    return this.service.setMeterActive(this.actor(req), id, Boolean(body?.active));
  }

  @Get('events')
  @Roles(...READ_ROLES)
  events(
    @Req() req: any,
    @Query('meter_id') meterId?: string,
    @Query('subject_id') subjectId?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.service.listEvents(req.user.organization_id, { meterId, subjectId, from, to });
  }

  @Post('events')
  @Roles(...WRITE_ROLES)
  ingest(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.ingest(this.actor(req), body || {});
  }

  @Post('events/batch')
  @Roles(...WRITE_ROLES)
  ingestBatch(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.ingestBatch(this.actor(req), body || {});
  }

  @Get('aggregates')
  @Roles(...READ_ROLES)
  aggregates(
    @Req() req: any,
    @Query('meter_id') meterId?: string,
    @Query('subject_id') subjectId?: string,
    @Query('status') status?: AggregateStatus,
  ) {
    return this.service.listAggregates(req.user.organization_id, { meterId, subjectId, status });
  }

  @Post('aggregates/recompute')
  @Roles(...WRITE_ROLES)
  recompute(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.recompute(this.actor(req), body || {});
  }

  @Post('aggregates/:id/close')
  @Roles(...WRITE_ROLES)
  closeAggregate(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.closeAggregate(this.actor(req), id);
  }

  @Get('report')
  @Roles(...READ_ROLES)
  report(@Req() req: any, @Query('period') period?: string) {
    return this.service.report(req.user.organization_id, period);
  }

  @Get('invoice-lines')
  @Roles(...READ_ROLES)
  invoiceLines(@Req() req: any, @Query('status') status?: InvoiceLineStatus) {
    return this.service.listInvoiceLines(req.user.organization_id, status);
  }

  @Post('invoice-lines/generate')
  @Roles(...WRITE_ROLES)
  generateInvoiceLines(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.generateInvoiceLines(this.actor(req), body || {});
  }

  @Patch('invoice-lines/:id/status')
  @Roles(...WRITE_ROLES)
  lineStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.setInvoiceLineStatus(this.actor(req), id, body || {});
  }
}
