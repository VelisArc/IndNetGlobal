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
import { ChangeManagementService } from './change-management.service';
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

@Controller('api/v1/private/change-management')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class ChangeManagementController {
  constructor(private readonly service: ChangeManagementService) {}

  @Get('changes')
  @Roles(...READ_ROLES)
  list(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('change_type') changeType?: string,
    @Query('risk_level') riskLevel?: string,
    @Query('assigned_to') assignedTo?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const paging = parsePagination({ page, limit }, { defaultLimit: 50, maxLimit: 200 });
    return this.service.list(req.user.organization_id, {
      status,
      changeType,
      riskLevel,
      assignedTo,
      page: paging.page,
      limit: paging.limit,
    });
  }

  @Post('changes')
  @Roles(...WRITE_ROLES)
  create(@Req() req: any, @Body() body: any) {
    return this.service.create(req.user, body);
  }

  @Get('changes/:id')
  @Roles(...READ_ROLES)
  get(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.get(req.user.organization_id, id);
  }

  @Post('changes/:id/submit')
  @Roles(...WRITE_ROLES)
  submit(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.submit(req.user.organization_id, id, req.user);
  }

  @Post('changes/:id/approve')
  @Roles(...WRITE_ROLES)
  approve(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { comment?: string },
  ) {
    return this.service.approve(req.user.organization_id, id, req.user, body);
  }

  @Post('changes/:id/reject')
  @Roles(...WRITE_ROLES)
  reject(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { reason: string },
  ) {
    return this.service.reject(req.user.organization_id, id, req.user, body);
  }

  @Post('changes/:id/schedule')
  @Roles(...WRITE_ROLES)
  schedule(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { start: string; end: string },
  ) {
    return this.service.schedule(req.user.organization_id, id, req.user, body);
  }

  @Post('changes/:id/implement')
  @Roles(...WRITE_ROLES)
  startImplementation(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.startImplementation(req.user.organization_id, id, req.user);
  }

  @Post('changes/:id/complete')
  @Roles(...WRITE_ROLES)
  completeImplementation(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { rollback?: boolean },
  ) {
    return this.service.completeImplementation(
      req.user.organization_id,
      id,
      req.user,
      body,
    );
  }

  @Post('changes/:id/close')
  @Roles(...WRITE_ROLES)
  close(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.close(req.user.organization_id, id, req.user);
  }

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.service.summary(req.user.organization_id);
  }

  @Get('cab-agenda')
  @Roles(...READ_ROLES)
  cabAgenda(
    @Req() req: any,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.service.cabAgenda(req.user.organization_id, from, to);
  }
}
