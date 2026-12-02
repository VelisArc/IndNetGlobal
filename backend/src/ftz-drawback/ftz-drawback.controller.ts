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
import { FtzDrawbackActor, FtzDrawbackService } from './ftz-drawback.service';
import type {
  DrawbackClaimStatus,
  DrawbackClaimType,
  FtzAdmissionStatus,
  FtzEntryType,
  FtzSiteStatus,
} from './entities';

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
];

@Controller('api/v1/private/ftz-drawback')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class FtzDrawbackController {
  constructor(private readonly service: FtzDrawbackService) {}

  private actor(req: any): FtzDrawbackActor {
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

  @Get('duty-totals')
  @Roles(...READ_ROLES)
  dutyTotals(@Req() req: any) {
    return this.service.dutyTotals(this.actor(req));
  }

  // ---------------------------------------------------------------- sites

  @Get('sites')
  @Roles(...READ_ROLES)
  sites(@Req() req: any, @Query('status') status?: FtzSiteStatus) {
    return this.service.listSites(req.user.organization_id, status);
  }

  @Post('sites')
  @Roles(...WRITE_ROLES)
  createSite(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createSite(this.actor(req), body || {});
  }

  @Get('sites/:id')
  @Roles(...READ_ROLES)
  site(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getSite(req.user.organization_id, id);
  }

  @Patch('sites/:id')
  @Roles(...WRITE_ROLES)
  updateSite(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.updateSite(this.actor(req), id, body || {});
  }

  @Post('sites/:id/status')
  @Roles(...WRITE_ROLES)
  siteStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.transitionSite(this.actor(req), id, body || {});
  }

  // ----------------------------------------------------------- admissions

  @Get('admissions')
  @Roles(...READ_ROLES)
  admissions(
    @Req() req: any,
    @Query('site_id') siteId?: string,
    @Query('status') status?: FtzAdmissionStatus,
    @Query('entry_type') entryType?: FtzEntryType,
    @Query('hts_code') htsCode?: string,
  ) {
    return this.service.listAdmissions(req.user.organization_id, {
      siteId,
      status,
      entryType,
      htsCode,
    });
  }

  @Post('admissions')
  @Roles(...WRITE_ROLES)
  createAdmission(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createAdmission(this.actor(req), body || {});
  }

  @Get('admissions/:id')
  @Roles(...READ_ROLES)
  admission(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getAdmission(req.user.organization_id, id);
  }

  @Post('admissions/:id/confirm')
  @Roles(...WRITE_ROLES)
  confirmAdmission(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.confirmAdmission(this.actor(req), id);
  }

  /**
   * Take merchandise out of the zone. `mode` is one of `removal` (duty paid at
   * the removal rate), `export` or `scrap` (both duty-free).
   */
  @Post('admissions/:id/exit')
  @Roles(...WRITE_ROLES)
  exitAdmission(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.exitAdmission(this.actor(req), id, body || {});
  }

  // ------------------------------------------------------------ inventory

  @Get('inventory')
  @Roles(...READ_ROLES)
  inventory(@Req() req: any, @Query('site_id') siteId?: string) {
    return this.service.listInventory(req.user.organization_id, siteId);
  }

  @Get('inventory/:id')
  @Roles(...READ_ROLES)
  inventoryRow(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getInventory(req.user.organization_id, id);
  }

  // --------------------------------------------------------------- claims

  @Get('claims')
  @Roles(...READ_ROLES)
  claims(
    @Req() req: any,
    @Query('status') status?: DrawbackClaimStatus,
    @Query('claim_type') claimType?: DrawbackClaimType,
    @Query('late_filing') lateFiling?: string,
  ) {
    return this.service.listClaims(req.user.organization_id, {
      status,
      claimType,
      lateFiling:
        lateFiling === undefined
          ? undefined
          : lateFiling === 'true' || lateFiling === '1',
    });
  }

  @Get('claims/due-deadlines')
  @Roles(...READ_ROLES)
  dueDeadlines(@Req() req: any, @Query('days') days?: string) {
    return this.service.dueDeadlines(req.user.organization_id, days);
  }

  @Get('claims/late-filings')
  @Roles(...READ_ROLES)
  lateFilings(@Req() req: any) {
    return this.service.lateFilings(req.user.organization_id);
  }

  @Get('claims/inverted-tariff')
  @Roles(...READ_ROLES)
  invertedTariffSavings(@Req() req: any, @Query('as_of') asOf?: string) {
    return this.service.invertedTariffSavings(req.user.organization_id, asOf);
  }

  @Get('claims/:id')
  @Roles(...READ_ROLES)
  claim(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getClaim(req.user.organization_id, id);
  }

  @Post('claims')
  @Roles(...WRITE_ROLES)
  createClaim(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createClaim(this.actor(req), body || {});
  }

  @Patch('claims/:id')
  @Roles(...WRITE_ROLES)
  updateClaim(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.updateClaim(this.actor(req), id, body || {});
  }

  @Post('claims/:id/file')
  @Roles(...WRITE_ROLES)
  fileClaim(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.fileClaim(this.actor(req), id);
  }

  @Post('claims/:id/status')
  @Roles(...WRITE_ROLES)
  claimStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.transitionClaim(this.actor(req), id, body || {});
  }

  @Post('claims/:id/paid')
  @Roles(...WRITE_ROLES)
  claimPaid(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.markClaimPaid(this.actor(req), id, body || {});
  }

  @Post('claims/:id/liquidation-reserve')
  @Roles(...WRITE_ROLES)
  liquidationReserve(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.setLiquidationReserve(this.actor(req), id, body || {});
  }

  // ---------------------------------------------------------------- lines

  @Get('lines')
  @Roles(...READ_ROLES)
  lines(@Req() req: any, @Query('claim_id') claimId?: string) {
    return this.service.listLines(req.user.organization_id, claimId);
  }

  @Post('claims/:id/lines')
  @Roles(...WRITE_ROLES)
  addLine(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.addLine(this.actor(req), id, body || {});
  }

  @Patch('lines/:id')
  @Roles(...WRITE_ROLES)
  updateLine(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.updateLine(this.actor(req), id, body || {});
  }

  @Delete('lines/:id')
  @Roles(...WRITE_ROLES)
  removeLine(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.removeLine(this.actor(req), id);
  }

  // ---------------------------------------------------------------- rates

  @Get('rates')
  @Roles(...READ_ROLES)
  rates(@Req() req: any, @Query('hts_code') htsCode?: string) {
    return this.service.listRates(req.user.organization_id, htsCode);
  }

  @Post('rates')
  @Roles(...WRITE_ROLES)
  createRate(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createRate(this.actor(req), body || {});
  }

  @Get('rates/:id')
  @Roles(...READ_ROLES)
  rate(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getRate(req.user.organization_id, id);
  }

  @Post('rates/:id/close')
  @Roles(...WRITE_ROLES)
  closeRate(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.closeRate(this.actor(req), id, body || {});
  }
}