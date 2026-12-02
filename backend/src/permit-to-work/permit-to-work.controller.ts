import {
  BadRequestException,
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
import { PermitToWorkService, PtwActor } from './permit-to-work.service';
import {
  PTW_APPROVER_ROLES,
  PTW_PERMIT_STATUSES,
  PTW_PERMIT_TYPES,
  PTW_RISK_LEVELS,
} from './entities';
import type {
  PtwApproverRole,
  PtwPermitStatus,
  PtwPermitType,
  PtwRiskLevel,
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

@Controller('api/v1/private/permit-to-work')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class PermitToWorkController {
  constructor(private readonly service: PermitToWorkService) {}

  private actor(req: any): PtwActor {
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

  @Get('compliance')
  @Roles(...READ_ROLES)
  compliance(@Req() req: any) {
    return this.service.compliance(req.user.organization_id);
  }

  @Get('analytics/risk-profile')
  @Roles(...READ_ROLES)
  riskProfile(@Req() req: any) {
    return this.service.riskProfile(req.user.organization_id);
  }

  @Get('analytics/confinement-delay')
  @Roles(...READ_ROLES)
  confinementDelay(@Req() req: any) {
    return this.service.confinementDelayStats(req.user.organization_id);
  }

  @Get('analytics/fire-watch')
  @Roles(...READ_ROLES)
  fireWatch(@Req() req: any) {
    return this.service.fireWatchStats(req.user.organization_id);
  }

  @Get('permits')
  @Roles(...READ_ROLES)
  permits(
    @Req() req: any,
    @Query('status') status?: PtwPermitStatus,
    @Query('permit_type') permitType?: PtwPermitType,
    @Query('risk_level') riskLevel?: PtwRiskLevel,
    @Query('contractor_company') contractorCompany?: string,
  ) {
    return this.service.listPermits(req.user.organization_id, {
      status,
      permitType,
      riskLevel,
      contractorCompany,
    });
  }

  @Post('permits')
  @Roles(...WRITE_ROLES)
  createPermit(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createPermit(this.actor(req), body || {});
  }

  @Get('permits/:id')
  @Roles(...READ_ROLES)
  permit(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getPermit(req.user.organization_id, id);
  }

  @Patch('permits/:id')
  @Roles(...WRITE_ROLES)
  updatePermit(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.updatePermit(this.actor(req), id, body || {});
  }

  @Post('permits/:id/request-approval')
  @Roles(...WRITE_ROLES)
  requestApproval(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.requestApproval(this.actor(req), id);
  }

  @Post('permits/:id/activate')
  @Roles(...WRITE_ROLES)
  activate(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.activatePermit(this.actor(req), id);
  }

  @Post('permits/:id/resume')
  @Roles(...WRITE_ROLES)
  resume(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.resumePermit(this.actor(req), id, body || {});
  }

  @Post('permits/:id/suspend')
  @Roles(...WRITE_ROLES)
  suspend(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.suspendPermit(this.actor(req), id, body || {});
  }

  @Post('permits/:id/cancel')
  @Roles(...WRITE_ROLES)
  cancel(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.cancelPermit(this.actor(req), id, body || {});
  }

  @Post('permits/:id/close')
  @Roles(...WRITE_ROLES)
  close(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.closePermit(this.actor(req), id, body || {});
  }

  @Get('permits/:id/closeout')
  @Roles(...READ_ROLES)
  closeout(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getCloseout(req.user.organization_id, id);
  }

  @Get('permits/:id/isolations')
  @Roles(...READ_ROLES)
  isolations(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.listIsolations(req.user.organization_id, id);
  }

  @Post('permits/:id/isolations')
  @Roles(...WRITE_ROLES)
  addIsolation(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.addIsolation(this.actor(req), id, body || {});
  }

  @Patch('isolations/:id')
  @Roles(...WRITE_ROLES)
  transitionIsolation(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.transitionIsolation(this.actor(req), id, body || {});
  }

  @Get('permits/:id/gas-tests')
  @Roles(...READ_ROLES)
  gasTests(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.listGasTests(req.user.organization_id, id);
  }

  @Post('permits/:id/gas-tests')
  @Roles(...WRITE_ROLES)
  addGasTest(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.addGasTest(this.actor(req), id, body || {});
  }

  @Get('permits/:id/jsa-steps')
  @Roles(...READ_ROLES)
  jsaSteps(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.listJsaSteps(req.user.organization_id, id);
  }

  @Post('permits/:id/jsa-steps')
  @Roles(...WRITE_ROLES)
  addJsaStep(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.addJsaStep(this.actor(req), id, body || {});
  }

  @Patch('jsa-steps/:id')
  @Roles(...WRITE_ROLES)
  updateJsaStep(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.updateJsaStep(this.actor(req), id, body || {});
  }

  @Get('permits/:id/approvals')
  @Roles(...READ_ROLES)
  approvals(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.listApprovals(req.user.organization_id, id);
  }

  @Post('permits/:id/approvals/:role/decide')
  @Roles(...WRITE_ROLES)
  decideApproval(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('role') role: string,
    @Body() body: Record<string, any>,
  ) {
    if (!PTW_APPROVER_ROLES.includes(role as PtwApproverRole)) {
      throw new BadRequestException(
        `approver_role must be one of: ${PTW_APPROVER_ROLES.join(', ')}`,
      );
    }
    return this.service.decideApproval(
      this.actor(req),
      id,
      role as PtwApproverRole,
      body || {},
    );
  }

  @Post('sweep-expire')
  @Roles(...WRITE_ROLES)
  sweepExpire(@Req() req: any) {
    return this.service.sweepExpired(this.actor(req));
  }
}