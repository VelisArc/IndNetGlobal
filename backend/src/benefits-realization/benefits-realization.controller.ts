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
import { parsePagination, requireBoolean, requireFields } from '../utils/validation.util';
import { BenefitsRealizationService } from './benefits-realization.service';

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
  Role.APPROVER,
  Role.FINANCE_VIEWER,
];

@Controller('api/v1/private/benefits-realization')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class BenefitsRealizationController {
  constructor(private readonly service: BenefitsRealizationService) {}

  @Get('initiatives')
  @Roles(...READ_ROLES)
  list(@Req() req: any, @Query() query: any) {
    const paging = parsePagination(query, { defaultLimit: 50, maxLimit: 200 });
    return this.service.listInitiatives(req.user.organization_id, {
      status: query.status,
      category: query.category,
      owner_user_id: query.owner_user_id,
      portfolio: query.portfolio,
      at_risk_only: requireBoolean(query.at_risk_only, false),
      page: paging.page,
      limit: paging.limit,
    });
  }

  @Post('initiatives')
  @Roles(...WRITE_ROLES)
  create(@Req() req: any, @Body() body: any) {
    return this.service.createInitiative(req.user, body);
  }

  @Get('initiatives/at-risk')
  @Roles(...READ_ROLES)
  atRisk(@Req() req: any) {
    return this.service.listAtRisk(req.user.organization_id);
  }

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.service.getPortfolioSummary(req.user.organization_id);
  }

  @Get('initiatives/:id')
  @Roles(...READ_ROLES)
  get(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getInitiative(req.user.organization_id, id);
  }

  @Post('initiatives/:id')
  @Roles(...WRITE_ROLES)
  update(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.updateInitiative(req.user.organization_id, id, req.user, body);
  }

  @Post('initiatives/:id/archive')
  @Roles(...WRITE_ROLES)
  archive(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.archiveInitiative(req.user.organization_id, id, req.user);
  }

  @Get('initiatives/:id/measurements')
  @Roles(...READ_ROLES)
  measurements(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.listMeasurements(req.user.organization_id, id);
  }

  @Post('initiatives/:id/measurements')
  @Roles(...WRITE_ROLES)
  recordMeasurement(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.recordMeasurement(req.user.organization_id, id, req.user, body);
  }

  @Get('initiatives/:id/milestones')
  @Roles(...READ_ROLES)
  milestones(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.listMilestones(req.user.organization_id, id);
  }

  @Post('initiatives/:id/milestones')
  @Roles(...WRITE_ROLES)
  addMilestone(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    requireFields(body, ['name']);
    return this.service.addMilestone(req.user.organization_id, id, req.user, body);
  }

  @Post('initiatives/:id/milestones/:milestoneId')
  @Roles(...WRITE_ROLES)
  updateMilestone(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('milestoneId', ParseUUIDPipe) milestoneId: string,
    @Body() body: any,
  ) {
    return this.service.updateMilestone(
      req.user.organization_id,
      id,
      milestoneId,
      req.user,
      body,
    );
  }
}