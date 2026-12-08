import {
  Body,
  Controller,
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
import {
  parseBoundedInt,
  parsePagination,
  requireBoolean,
  requireFields,
} from '../utils/validation.util';
import { ObligationRegisterService } from './obligation-register.service';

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

@Controller('api/v1/private/obligation-register')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class ObligationRegisterController {
  constructor(private readonly service: ObligationRegisterService) {}

  @Get('obligations')
  @Roles(...READ_ROLES)
  list(@Req() req: any, @Query() query: any) {
    const paging = parsePagination(query, { defaultLimit: 50, maxLimit: 200 });
    return this.service.listObligations(req.user.organization_id, {
      status: query.status,
      source_type: query.source_type,
      priority: query.priority,
      owner_user_id: query.owner_user_id,
      overdue: requireBoolean(query.overdue, false),
      due_before: query.due_before,
      page: paging.page,
      limit: paging.limit,
    });
  }

  @Post('obligations')
  @Roles(...WRITE_ROLES)
  create(@Req() req: any, @Body() body: any) {
    return this.service.createObligation(req.user, body);
  }

  @Get('obligations/upcoming')
  @Roles(...READ_ROLES)
  upcoming(@Req() req: any, @Query('days') days?: string) {
    return this.service.listUpcoming(
      req.user.organization_id,
      parseBoundedInt(days, 30, 1, 365),
    );
  }

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.service.getSummary(req.user.organization_id);
  }

  @Get('aging')
  @Roles(...READ_ROLES)
  aging(@Req() req: any) {
    return this.service.getAgingReport(req.user.organization_id);
  }

  @Post('scan')
  @Roles(...WRITE_ROLES)
  scan(@Req() req: any) {
    return this.service.scanOverdue(req.user);
  }

  @Post('scan-all')
  @Roles(Role.SUPER_ADMIN, Role.OWNER)
  scanAll() {
    return this.service.scanAllOrganizations();
  }

  @Get('obligations/:id')
  @Roles(...READ_ROLES)
  get(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getObligation(req.user.organization_id, id);
  }

  @Post('obligations/:id')
  @Roles(...WRITE_ROLES)
  update(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.updateObligation(req.user.organization_id, id, req.user, body);
  }

  @Post('obligations/:id/status')
  @Roles(...WRITE_ROLES)
  changeStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status?: string; reason?: string },
  ) {
    requireFields(body, ['status']);
    return this.service.changeStatus(
      req.user.organization_id,
      id,
      body.status,
      req.user,
      body.reason,
    );
  }

  @Post('obligations/:id/archive')
  @Roles(...WRITE_ROLES)
  archive(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.archive(req.user.organization_id, id, req.user);
  }

  @Get('obligations/:id/evidence')
  @Roles(...READ_ROLES)
  evidence(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.listEvidence(req.user.organization_id, id);
  }

  @Post('obligations/:id/evidence')
  @Roles(...WRITE_ROLES)
  addEvidence(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.addEvidence(req.user.organization_id, id, req.user, body);
  }

  @Post('obligations/:id/evidence/:evidenceId/verify')
  @Roles(...WRITE_ROLES)
  verifyEvidence(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('evidenceId', ParseUUIDPipe) evidenceId: string,
    @Body() body: { decision?: string; notes?: string },
  ) {
    return this.service.verifyEvidence(
      req.user.organization_id,
      id,
      evidenceId,
      req.user,
      body,
    );
  }

  @Get('obligations/:id/escalations')
  @Roles(...READ_ROLES)
  escalations(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.listEscalations(req.user.organization_id, id);
  }

  @Post('obligations/:id/escalate')
  @Roles(...WRITE_ROLES)
  escalate(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.escalate(req.user.organization_id, id, req.user, body);
  }

  @Post('obligations/:id/escalations/:escalationId/respond')
  @Roles(...WRITE_ROLES)
  respondToEscalation(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('escalationId', ParseUUIDPipe) escalationId: string,
    @Body() body: { status?: string },
  ) {
    return this.service.respondToEscalation(
      req.user.organization_id,
      id,
      escalationId,
      req.user,
      body,
    );
  }

  @Get('obligations/:id/timeline')
  @Roles(...READ_ROLES)
  timeline(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getTimeline(req.user.organization_id, id);
  }
}
