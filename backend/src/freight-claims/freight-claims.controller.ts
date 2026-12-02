import {
  Body,
  Controller,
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
import { FreightClaimsActor, FreightClaimsService } from './freight-claims.service';
import { CLAIM_STATUSES, CLAIM_TYPES, type ClaimStatus, type ClaimType } from './entities';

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

@Controller('api/v1/private/freight-claims')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class FreightClaimsController {
  constructor(private readonly service: FreightClaimsService) {}

  private actor(req: any): FreightClaimsActor {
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

  @Get('claims/aging')
  @Roles(...READ_ROLES)
  aging(@Req() req: any, @Query('status') status?: ClaimStatus) {
    return this.service.claimAging(req.user.organization_id, { status });
  }

  @Get('claims/exposure')
  @Roles(...READ_ROLES)
  exposure(@Req() req: any) {
    return this.service.claimExposure(req.user.organization_id);
  }

  @Get('claims')
  @Roles(...READ_ROLES)
  claims(
    @Req() req: any,
    @Query('status') status?: ClaimStatus,
    @Query('claim_type') claimType?: ClaimType,
    @Query('priority') priority?: string,
    @Query('carrier_name') carrierName?: string,
    @Query('assigned_to') assignedTo?: string,
    @Query('late_filing') lateFiling?: string,
  ) {
    return this.service.listClaims(req.user.organization_id, {
      status,
      claimType,
      priority,
      carrierName,
      assignedTo,
      lateFiling: lateFiling === 'true' || lateFiling === '1',
    });
  }

  @Post('claims')
  @Roles(...WRITE_ROLES)
  createClaim(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createClaim(this.actor(req), body || {});
  }

  @Get('claims/:id')
  @Roles(...READ_ROLES)
  claim(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getClaim(req.user.organization_id, id);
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

  @Post('claims/:id/status')
  @Roles(...WRITE_ROLES)
  claimStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.setClaimStatus(this.actor(req), id, body || {});
  }

  @Post('claims/:id/submit')
  @Roles(...WRITE_ROLES)
  submitClaim(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.submitClaim(this.actor(req), id, body || {});
  }

  @Post('claims/:id/file')
  @Roles(...WRITE_ROLES)
  fileClaim(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.fileClaim(this.actor(req), id, body || {});
  }

  @Post('claims/:id/acknowledge')
  @Roles(...WRITE_ROLES)
  acknowledgeClaim(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.acknowledgeClaim(this.actor(req), id, body || {});
  }

  @Get('claims/:id/activity')
  @Roles(...READ_ROLES)
  activity(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.listActivity(req.user.organization_id, id);
  }

  @Post('claims/:id/activity')
  @Roles(...WRITE_ROLES)
  addActivity(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.addActivity(this.actor(req), id, body || {});
  }

  @Get('claims/:id/evidence')
  @Roles(...READ_ROLES)
  evidence(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.listEvidence(req.user.organization_id, id);
  }

  @Post('claims/:id/evidence')
  @Roles(...WRITE_ROLES)
  addEvidence(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.addEvidence(this.actor(req), id, body || {});
  }

  @Post('evidence/:id/verify')
  @Roles(...WRITE_ROLES)
  verifyEvidence(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.verifyEvidence(this.actor(req), id, body || {});
  }

  @Get('claims/:id/reserves')
  @Roles(...READ_ROLES)
  reserves(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.listReserves(req.user.organization_id, id);
  }

  @Post('claims/:id/reserves')
  @Roles(...WRITE_ROLES)
  addReserve(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.addReserve(this.actor(req), id, body || {});
  }

  @Get('claims/:id/settlements')
  @Roles(...READ_ROLES)
  settlements(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.listSettlements(req.user.organization_id, id);
  }

  @Post('claims/:id/settlements')
  @Roles(...WRITE_ROLES)
  addSettlement(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.addSettlement(this.actor(req), id, body || {});
  }

  @Get('claims/:id/denials')
  @Roles(...READ_ROLES)
  denials(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.listDenials(req.user.organization_id, id);
  }

  @Post('claims/:id/denials')
  @Roles(...WRITE_ROLES)
  addDenial(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.addDenial(this.actor(req), id, body || {});
  }

  @Post('denials/:id/appeal')
  @Roles(...WRITE_ROLES)
  fileAppeal(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.fileAppeal(this.actor(req), id, body || {});
  }

  @Post('denials/:id/appeal/decide')
  @Roles(...WRITE_ROLES)
  decideAppeal(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.decideAppeal(this.actor(req), id, body || {});
  }
}