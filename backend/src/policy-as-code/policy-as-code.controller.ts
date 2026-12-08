import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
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
import { parsePagination } from '../utils/validation.util';
import { PolicyAsCodeService } from './policy-as-code.service';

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

@Controller('api/v1/private/policy-as-code')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class PolicyAsCodeController {
  constructor(private readonly service: PolicyAsCodeService) {}

  @Get('policies')
  @Roles(...READ_ROLES)
  list(@Req() req: any, @Query() query: any) {
    const paging = parsePagination(query, { defaultLimit: 50, maxLimit: 200 });
    return this.service.listPolicies(req.user.organization_id, {
      status: query.status,
      subject_type: query.subject_type,
      enforcement: query.enforcement,
      page: paging.page,
      limit: paging.limit,
    });
  }

  @Post('policies')
  @Roles(...WRITE_ROLES)
  createPolicy(@Req() req: any, @Body() body: any) {
    return this.service.createPolicy(req.user, body);
  }

  @Get('policies/summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.service.getPolicySummary(req.user.organization_id);
  }

  @Post('evaluate')
  @Roles(...READ_ROLES)
  evaluate(@Req() req: any, @Body() body: any) {
    return this.service.evaluate(req.user.organization_id, req.user, body, { persist: true });
  }

  @Post('simulate')
  @Roles(...READ_ROLES)
  simulate(@Req() req: any, @Body() body: any) {
    return this.service.simulate(req.user.organization_id, req.user, body);
  }

  @Post('exceptions')
  @Roles(...WRITE_ROLES)
  requestException(@Req() req: any, @Body() body: any) {
    return this.service.requestException(req.user.organization_id, req.user, body);
  }

  @Post('exceptions/:exceptionId/grant')
  @Roles(Role.SUPER_ADMIN, Role.OWNER, Role.ORG_ADMIN)
  grantException(
    @Req() req: any,
    @Param('exceptionId', ParseUUIDPipe) exceptionId: string,
    @Body() body: { days?: number },
  ) {
    return this.service.grantException(req.user.organization_id, exceptionId, req.user, body);
  }

  @Post('exceptions/:exceptionId/revoke')
  @Roles(Role.SUPER_ADMIN, Role.OWNER, Role.ORG_ADMIN)
  revokeException(
    @Req() req: any,
    @Param('exceptionId', ParseUUIDPipe) exceptionId: string,
    @Body() body: { reason?: string },
  ) {
    return this.service.revokeException(
      req.user.organization_id,
      exceptionId,
      req.user,
      body?.reason,
    );
  }

  @Post('evaluations/expire-exceptions')
  @Roles(Role.SUPER_ADMIN, Role.OWNER, Role.ORG_ADMIN)
  expireExceptions(@Req() req: any) {
    return this.service.expireExceptions(req.user.organization_id);
  }

  @Get('evaluations')
  @Roles(...READ_ROLES)
  listEvaluations(@Req() req: any, @Query() query: any) {
    const paging = parsePagination(query, { defaultLimit: 50, maxLimit: 200 });
    return this.service.listEvaluations(req.user.organization_id, {
      policy_id: query.policy_id,
      decision: query.decision,
      page: paging.page,
      limit: paging.limit,
    });
  }

  @Get('policies/:id')
  @Roles(...READ_ROLES)
  getPolicy(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getPolicy(req.user.organization_id, id);
  }

  @Post('policies/:id')
  @Roles(...WRITE_ROLES)
  updatePolicy(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.updatePolicy(req.user.organization_id, id, req.user, body);
  }

  @Post('policies/:id/publish')
  @Roles(...WRITE_ROLES)
  publishPolicy(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.publishPolicy(req.user.organization_id, id, req.user);
  }

  @Post('policies/:id/rules')
  @Roles(...WRITE_ROLES)
  addRule(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.addRule(req.user.organization_id, id, req.user, body);
  }

  @Post('policies/:id/rules/:ruleId')
  @Roles(...WRITE_ROLES)
  updateRule(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('ruleId', ParseUUIDPipe) ruleId: string,
    @Body() body: any,
  ) {
    return this.service.updateRule(req.user.organization_id, id, ruleId, req.user, body);
  }

  @Delete('policies/:id/rules/:ruleId')
  @Roles(...WRITE_ROLES)
  deleteRule(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('ruleId', ParseUUIDPipe) ruleId: string,
  ) {
    return this.service.deleteRule(req.user.organization_id, id, ruleId, req.user);
  }

  @Post('policies/:id/evaluate')
  @Roles(...READ_ROLES)
  evaluatePolicy(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.evaluate(
      req.user.organization_id,
      req.user,
      { ...body, policy_id: id },
      { persist: true },
    );
  }
}