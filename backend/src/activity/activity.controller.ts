import { Controller, Get, Param, Query, Req, UseGuards } from '@nestjs/common';
import { ActivityService } from './activity.service';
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

const ACCOUNTABILITY_ROLES = [
  Role.ORG_ADMIN,
  Role.WORKSPACE_OWNER,
  Role.PROCUREMENT_MANAGER,
] as const;

@Controller('api/v1/private/activity')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class ActivityController {
  constructor(private readonly activity: ActivityService) {}

  @Get()
  @Roles(...ACCOUNTABILITY_ROLES)
  async list(@Query() query: any, @Req() req: any) {
    const paging = parsePagination(query, { defaultLimit: 30, maxLimit: 200 });
    return this.activity.list({
      organizationId: req.user.organization_id,
      actorUserId: query.actor_user_id,
      action: query.action,
      resourceType: query.resource_type,
      resourceId: query.resource_id,
      q: query.q,
      startDate: optionalDate(query.start_date, 'start_date'),
      endDate: optionalDate(query.end_date, 'end_date'),
      page: paging.page,
      limit: paging.limit,
      skip: paging.skip,
    });
  }

  @Get('members')
  @Roles(...ACCOUNTABILITY_ROLES)
  async members(@Query() query: any, @Req() req: any) {
    return this.activity.memberSummary(req.user.organization_id, {
      startDate: optionalDate(query.start_date, 'start_date'),
      endDate: optionalDate(query.end_date, 'end_date'),
      days: parseBoundedInt(query.days, 30, 1, 365),
    });
  }

  @Get('resource/:type/:id')
  @Roles(...ACCOUNTABILITY_ROLES)
  async resource(
    @Req() req: any,
    @Param('type') type: string,
    @Param('id') id: string,
  ) {
    return this.activity.resourceTrail(req.user.organization_id, type, id);
  }
}
