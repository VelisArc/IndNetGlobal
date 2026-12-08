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
import { ConflictMineralsService } from './conflict-minerals.service';
import { parseBoundedInt, parsePagination } from '../utils/validation.util';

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

@Controller('api/v1/private/conflict-minerals')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class ConflictMineralsController {
  constructor(private readonly service: ConflictMineralsService) {}

  @Get('reports')
  @Roles(...READ_ROLES)
  list(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('report_year') reportYear?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const paging = parsePagination({ page, limit }, { defaultLimit: 50, maxLimit: 200 });
    return this.service.list(req.user.organization_id, {
      status,
      reportYear: reportYear
        ? parseBoundedInt(reportYear, new Date().getUTCFullYear(), 2000, 2100)
        : undefined,
      page: paging.page,
      limit: paging.limit,
    });
  }

  @Post('reports')
  @Roles(...WRITE_ROLES)
  create(@Req() req: any, @Body() body: any) {
    return this.service.create(req.user, body);
  }

  @Get('reports/:id')
  @Roles(...READ_ROLES)
  get(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.get(req.user.organization_id, id);
  }

  @Post('reports/:id/surveys')
  @Roles(...WRITE_ROLES)
  addSurvey(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.service.addSurvey(req.user.organization_id, id, req.user, body);
  }

  @Post('reports/:id/smelters')
  @Roles(...WRITE_ROLES)
  addSmelter(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.service.addSmelter(req.user.organization_id, id, req.user, body);
  }

  @Post('reports/:id/analysis')
  @Roles(...WRITE_ROLES)
  moveToAnalysis(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.transition(req.user.organization_id, id, req.user, 'analysis');
  }

  @Post('reports/:id/file')
  @Roles(...WRITE_ROLES)
  file(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.transition(req.user.organization_id, id, req.user, 'filed');
  }

  @Post('reports/:id/archive')
  @Roles(...WRITE_ROLES)
  archive(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.transition(req.user.organization_id, id, req.user, 'archived');
  }

  @Get('reports/:id/export-cmrt')
  @Roles(...READ_ROLES)
  exportCmrt(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.exportCmrt(req.user.organization_id, id);
  }

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.service.summary(req.user.organization_id);
  }
}
