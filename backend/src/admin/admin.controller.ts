import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { AdminService } from './admin.service';

/**
 * Platform administration API. Every route is restricted to `super_admin`;
 * tenant-scoped administration continues to live under `/private/iam`.
 */
@Controller('api/v1/private/admin')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Roles(Role.SUPER_ADMIN)
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('overview')
  async overview() {
    return this.adminService.getOverview();
  }

  @Get('organizations')
  async organizations(@Query() query: any) {
    return this.adminService.listOrganizations({
      q: query.q,
      type: query.type,
      status: query.status,
      verification_status: query.verification_status,
      page: query.page,
      limit: query.limit,
    });
  }

  @Patch('organizations/:id')
  async updateOrganization(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
    @Req() req: any,
  ) {
    return this.adminService.updateOrganization(id, body, req.user.id);
  }

  @Get('users')
  async users(@Query() query: any) {
    return this.adminService.listUsers({
      q: query.q,
      role: query.role,
      status: query.status,
      organization_id: query.organization_id,
      page: query.page,
      limit: query.limit,
    });
  }

  @Patch('users/:id')
  async updateUser(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { role?: string; status?: string },
    @Req() req: any,
  ) {
    return this.adminService.updateUser(id, body, {
      id: req.user.id,
      organization_id: req.user.organization_id,
    });
  }

  @Get('synonyms')
  async synonyms(@Query() query: any) {
    return this.adminService.listSynonyms({
      q: query.q,
      scope: query.scope,
      page: query.page,
      limit: query.limit,
    });
  }

  @Delete('synonyms/:id')
  async deleteSynonym(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
  ) {
    return this.adminService.deleteSynonym(id, {
      id: req.user.id,
      organization_id: req.user.organization_id,
    });
  }

  @Get('audit-logs')
  async auditLogs(@Query() query: any) {
    return this.adminService.listAuditLogs({
      q: query.q,
      action: query.action,
      organization_id: query.organization_id,
      page: query.page,
      limit: query.limit,
    });
  }
}
