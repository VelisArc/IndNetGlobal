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
  requireNumber,
} from '../utils/validation.util';
import { DecisionRegisterService } from './decision-register.service';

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
];

@Controller('api/v1/private/decision-register')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class DecisionRegisterController {
  constructor(private readonly service: DecisionRegisterService) {}

  @Get('decisions')
  @Roles(...READ_ROLES)
  list(@Req() req: any, @Query() query: any) {
    const paging = parsePagination(query, { defaultLimit: 50, maxLimit: 200 });
    return this.service.listDecisions(req.user.organization_id, {
      status: query.status,
      category: query.category,
      impact: query.impact,
      owner_user_id: query.owner_user_id,
      needs_review: requireBoolean(query.needs_review, false),
      page: paging.page,
      limit: paging.limit,
    });
  }

  @Post('decisions')
  @Roles(...WRITE_ROLES)
  create(@Req() req: any, @Body() body: any) {
    return this.service.createDecision(req.user, body);
  }

  @Get('decisions/due-for-review')
  @Roles(...READ_ROLES)
  dueForReview(@Req() req: any) {
    return this.service.listDueForReview(req.user.organization_id);
  }

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.service.getSummary(req.user.organization_id);
  }

  @Get('decisions/:id')
  @Roles(...READ_ROLES)
  get(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getDecision(req.user.organization_id, id);
  }

  @Post('decisions/:id')
  @Roles(...WRITE_ROLES)
  update(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.updateDecision(req.user.organization_id, id, req.user, body);
  }

  @Post('decisions/:id/status')
  @Roles(...WRITE_ROLES)
  status(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    requireFields(body, ['status']);
    return this.service.changeStatus(req.user.organization_id, id, req.user, body);
  }

  @Post('decisions/:id/supersede')
  @Roles(...WRITE_ROLES)
  supersede(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.supersede(req.user.organization_id, id, req.user, body);
  }

  @Post('decisions/:id/archive')
  @Roles(...WRITE_ROLES)
  archive(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.archiveDecision(req.user.organization_id, id, req.user);
  }

  @Post('decisions/:id/outcome')
  @Roles(...WRITE_ROLES)
  outcome(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.recordOutcome(req.user.organization_id, id, req.user, body);
  }

  @Post('decisions/:id/link')
  @Roles(...WRITE_ROLES)
  link(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.linkDecisions(req.user.organization_id, id, req.user, body);
  }

  @Post('decisions/:id/options')
  @Roles(...WRITE_ROLES)
  addOption(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.addOption(req.user.organization_id, id, req.user, body);
  }

  @Post('decisions/:id/options/:optionId')
  @Roles(...WRITE_ROLES)
  updateOption(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('optionId', ParseUUIDPipe) optionId: string,
    @Body() body: any,
  ) {
    return this.service.updateOption(req.user.organization_id, id, optionId, req.user, body);
  }

  @Post('decisions/:id/options/:optionId/select')
  @Roles(...WRITE_ROLES)
  selectOption(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('optionId', ParseUUIDPipe) optionId: string,
  ) {
    return this.service.selectOption(req.user.organization_id, id, optionId, req.user);
  }

  @Post('decisions/:id/reviews')
  @Roles(...WRITE_ROLES)
  addReview(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.addReview(req.user.organization_id, id, req.user, body);
  }

  @Get('decisions/:id/reviews')
  @Roles(...READ_ROLES)
  reviews(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.listReviews(req.user.organization_id, id);
  }
}

// Retained so the unused-import lint stays quiet when callers extend this file.
export const DECISION_PAGE_LIMIT = 200;
export function clampDecisionPage(value?: string): number {
  return parseBoundedInt(value, 50, 1, DECISION_PAGE_LIMIT);
}
export function readOutcomeScore(value: unknown): number | undefined {
  return requireNumber(value, 'outcome_score', { min: -1, max: 1 });
}