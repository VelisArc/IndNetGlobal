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
import { StatusPageService } from './status-page.service';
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

@Controller('api/v1/private/status-page')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class StatusPageController {
  constructor(private readonly service: StatusPageService) {}

  @Get('incidents')
  @Roles(...READ_ROLES)
  listIncidents(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('severity') severity?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const paging = parsePagination({ page, limit }, { defaultLimit: 50, maxLimit: 200 });
    return this.service.listIncidents(req.user.organization_id, {
      status,
      severity,
      page: paging.page,
      limit: paging.limit,
    });
  }

  @Post('incidents')
  @Roles(...WRITE_ROLES)
  createIncident(@Req() req: any, @Body() body: any) {
    return this.service.createIncident(req.user, body);
  }

  @Get('incidents/:id')
  @Roles(...READ_ROLES)
  getIncident(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getIncident(req.user.organization_id, id);
  }

  @Post('incidents/:id/updates')
  @Roles(...WRITE_ROLES)
  addUpdate(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status: string; message: string },
  ) {
    return this.service.addUpdate(req.user.organization_id, id, req.user, body);
  }

  @Post('incidents/:id/postmortem')
  @Roles(...WRITE_ROLES)
  addPostmortem(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { url?: string; summary?: string },
  ) {
    return this.service.addPostmortem(req.user.organization_id, id, req.user, body);
  }

  @Get('components')
  @Roles(...READ_ROLES)
  listComponents(@Req() req: any) {
    return this.service.listComponents(req.user.organization_id);
  }

  @Post('components')
  @Roles(...WRITE_ROLES)
  createComponent(@Req() req: any, @Body() body: any) {
    return this.service.createComponent(req.user, body);
  }

  @Post('components/:id')
  @Roles(...WRITE_ROLES)
  updateComponent(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.service.updateComponent(req.user.organization_id, id, req.user, body);
  }

  @Get('public')
  @Roles(...READ_ROLES)
  getPublicPage(@Req() req: any) {
    return this.service.getPublicPage(req.user.organization_id);
  }

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.service.summary(req.user.organization_id);
  }
}
