import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ActivityService } from './activity.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { PLATFORM_AUDIT_ROLES } from '../admin/platform-team.constants';
import {
  optionalDate,
  parseBoundedInt,
  parsePagination,
} from '../utils/validation.util';

@Controller('api/v1/private/admin/activity')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class ActivityAdminController {
  constructor(private readonly activity: ActivityService) {}

  @Get()
  @Roles(...PLATFORM_AUDIT_ROLES)
  async list(@Query() query: any) {
    const paging = parsePagination(query, { defaultLimit: 50, maxLimit: 200 });
    return this.activity.listAll({
      organizationId: query.organization_id,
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
  @Roles(...PLATFORM_AUDIT_ROLES)
  async members(@Query() query: any) {
    if (!query.organization_id) {
      return [];
    }
    return this.activity.memberSummary(String(query.organization_id), {
      startDate: optionalDate(query.start_date, 'start_date'),
      endDate: optionalDate(query.end_date, 'end_date'),
      days: parseBoundedInt(query.days, 30, 1, 365),
    });
  }
}
