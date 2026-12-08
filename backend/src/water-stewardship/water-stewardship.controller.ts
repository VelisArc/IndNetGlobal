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
import { WaterStewardshipService } from './water-stewardship.service';
import { parsePagination } from '../utils/validation.util';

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

@Controller('api/v1/private/water-stewardship')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class WaterStewardshipController {
  constructor(private readonly service: WaterStewardshipService) {}

  @Get('records')
  @Roles(...READ_ROLES)
  list(
    @Req() req: any,
    @Query('source_type') sourceType?: string,
    @Query('facility') facilityName?: string,
    @Query('period') period?: string,
    @Query('include_archived') includeArchived?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const paging = parsePagination({ page, limit }, { defaultLimit: 50, maxLimit: 200 });
    return this.service.list(req.user.organization_id, {
      sourceType,
      facilityName,
      period,
      includeArchived: includeArchived === 'true',
      page: paging.page,
      limit: paging.limit,
    });
  }

  @Post('records')
  @Roles(...WRITE_ROLES)
  create(@Req() req: any, @Body() body: any) {
    return this.service.create(req.user, body);
  }

  @Get('records/:id')
  @Roles(...READ_ROLES)
  get(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.get(req.user.organization_id, id);
  }

  @Post('records/:id/replenishment')
  @Roles(...WRITE_ROLES)
  addReplenishment(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.service.addReplenishment(req.user.organization_id, id, req.user, body);
  }

  @Post('records/:id/archive')
  @Roles(...WRITE_ROLES)
  archive(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.archive(req.user.organization_id, id, req.user);
  }

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any, @Query('period') period?: string) {
    return this.service.summary(req.user.organization_id, period);
  }
}
