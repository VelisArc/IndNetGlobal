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
import { ContractRenewalService } from './contract-renewal.service';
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

@Controller('api/v1/private/contract-renewals')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
export class ContractRenewalController {
  constructor(private readonly service: ContractRenewalService) {}

  private getOrgId(@Req() req: any): string {
    return req.user.organization_id;
  }

  private getActorId(@Req() req: any): string {
    return req.user.id;
  }

  // ============================================================
  // Contract Renewals
  // ============================================================

  @Post()
  @Roles(...WRITE_ROLES)
  async createRenewal(@Body() dto: any, @Req() req: any) {
    return this.service.createRenewal(this.getOrgId(req), dto, this.getActorId(req));
  }

  @Get()
  @Roles(...READ_ROLES)
  async listRenewals(@Req() req: any, @Query() query: any) {
    return this.service.listRenewals(this.getOrgId(req), {
      status: query.status,
      renewal_type: query.renewal_type,
      q: query.q,
      page: query.page ? Number(query.page) : undefined,
      limit: query.limit ? Number(query.limit) : undefined,
    });
  }

  @Get(':id')
  @Roles(...READ_ROLES)
  async getRenewal(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
  ) {
    return this.service.getRenewal(this.getOrgId(req), id);
  }

  @Put(':id')
  @Roles(...WRITE_ROLES)
  async updateRenewal(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: any,
    @Req() req: any,
  ) {
    return this.service.updateRenewal(
      this.getOrgId(req),
      id,
      dto,
      this.getActorId(req),
    );
  }

  @Delete(':id')
  @Roles(...WRITE_ROLES)
  async deleteRenewal(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
  ) {
    await this.service.deleteRenewal(
      this.getOrgId(req),
      id,
      this.getActorId(req),
    );
    return { success: true };
  }

  @Post(':id/transition')
  @Roles(...WRITE_ROLES)
  async transitionRenewal(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status: string; note?: string },
    @Req() req: any,
  ) {
    requireFields(body, ['status']);
    return this.service.transitionRenewal(
      this.getOrgId(req),
      id,
      body.status as any,
      this.getActorId(req),
      body.note,
    );
  }

  // ============================================================
  // Expiry Alerts
  // ============================================================

  @Get('expiry-alerts')
  @Roles(...READ_ROLES)
  async listExpiryAlerts(@Req() req: any, @Query() query: any) {
    return this.service.listExpiryAlerts(this.getOrgId(req), {
      status: query.status,
      severity: query.severity,
      alert_type: query.alert_type,
      page: query.page ? Number(query.page) : undefined,
      limit: query.limit ? Number(query.limit) : undefined,
    });
  }

  @Post('expiry-alerts')
  @Roles(...WRITE_ROLES)
  async recordExpiryAlert(@Body() dto: any, @Req() req: any) {
    requireFields(dto, ['alert_type', 'severity']);
    return this.service.recordExpiryAlert(
      this.getOrgId(req),
      dto,
      this.getActorId(req),
    );
  }

  @Post('expiry-alerts/:id/acknowledge')
  @Roles(...WRITE_ROLES)
  async acknowledgeAlert(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
  ) {
    return this.service.acknowledgeAlert(this.getOrgId(req), id, this.getActorId(req));
  }

  @Post('expiry-alerts/:id/resolve')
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
  // Renewal Quotes
  // ============================================================

  @Post('quotes')
  @Roles(...WRITE_ROLES)
  async createRenewalQuote(@Body() dto: any, @Req() req: any) {
    requireFields(dto, ['contract_renewal_id', 'quoted_value']);
    return this.service.createRenewalQuote(
      this.getOrgId(req),
      dto,
      this.getActorId(req),
    );
  }

  @Get('quotes')
  @Roles(...READ_ROLES)
  async listRenewalQuotes(@Req() req: any, @Query() query: any) {
    return this.service.listRenewalQuotes(this.getOrgId(req), {
      contract_renewal_id: query.contract_renewal_id,
      status: query.status,
      page: query.page ? Number(query.page) : undefined,
      limit: query.limit ? Number(query.limit) : undefined,
    });
  }

  @Post('quotes/:id/decide')
  @Roles(...WRITE_ROLES)
  async decideRenewalQuote(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { decision: string; note?: string },
    @Req() req: any,
  ) {
    requireFields(body, ['decision']);
    return this.service.decideRenewalQuote(
      this.getOrgId(req),
      id,
      body.decision as any,
      this.getActorId(req),
      body.note,
    );
  }

  // ============================================================
  // Expiry Scan
  // ============================================================

  @Post('scan-expiries')
  @Roles(Role.OWNER, Role.WORKSPACE_OWNER, Role.SUPER_ADMIN, Role.ORG_ADMIN)
  async scanExpiries(
    @Body() body: { lookahead_days?: number },
    @Req() req: any,
  ) {
    const lookaheadDays = body?.lookahead_days !== undefined
      ? requireNumber(body.lookahead_days, 'lookahead_days', { min: 1, max: 365 })
      : 90;
    return this.service.scanExpiringContracts(
      this.getOrgId(req),
      lookaheadDays,
      this.getActorId(req),
    );
  }

  @Get('dashboard-summary')
  @Roles(...READ_ROLES)
  async dashboardSummary(@Req() req: any) {
    return this.service.getDashboardSummary(this.getOrgId(req));
  }
}
