import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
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
import {
  PLATFORM_ADMIN_ROLES,
  PLATFORM_AUDIT_ROLES,
  PLATFORM_OPERATIONS_ROLES,
  PLATFORM_PAYMENT_ROLES,
  PLATFORM_READ_ROLES,
  PLATFORM_SUPPORT_ROLES,
  PLATFORM_TEAM_READ_ROLES,
  PLATFORM_USER_READ_ROLES,
} from './platform-team.constants';

/**
 * Platform administration API with owner, administrator, and read-only staff
 * access. Internal team administration remains owner-only.
 */
@Controller('api/v1/private/admin')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Roles(...PLATFORM_READ_ROLES)
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('overview')
  @Roles(...PLATFORM_READ_ROLES)
  async overview() {
    return this.adminService.getOverview();
  }

  @Get('organizations')
  @Roles(...PLATFORM_READ_ROLES)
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
  @Roles(...PLATFORM_OPERATIONS_ROLES)
  async updateOrganization(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
    @Req() req: any,
  ) {
    return this.adminService.updateOrganization(id, body, req.user.id);
  }

  /** Complete company view: profile, team, ecosystem, money, activity. */
  @Get('organizations/:id/dossier')
  @Roles(...PLATFORM_READ_ROLES)
  async organizationDossier(@Param('id', ParseUUIDPipe) id: string) {
    return this.adminService.getOrganizationDossier(id);
  }

  /** Complete user view: profile, sessions, activity. */
  @Get('users/:id/dossier')
  @Roles(...PLATFORM_USER_READ_ROLES)
  async userDossier(@Param('id', ParseUUIDPipe) id: string) {
    return this.adminService.getUserDossier(id);
  }

  // ============================================================
  // Platform team management
  // ============================================================

  @Get('teams')
  @Roles(...PLATFORM_TEAM_READ_ROLES)
  async teams(@Query() query: any) {
    return this.adminService.listTeams({
      q: query.q,
      organization_id: query.organization_id,
      page: query.page,
      limit: query.limit,
    });
  }

  @Patch('teams/:id')
  @Roles(...PLATFORM_OPERATIONS_ROLES)
  async updateTeam(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
    @Req() req: any,
  ) {
    return this.adminService.updateTeam(id, body, req.user.id);
  }

  @Get('teams/:id/invitations')
  @Roles(...PLATFORM_TEAM_READ_ROLES)
  async teamInvitations(@Param('id', ParseUUIDPipe) id: string) {
    return this.adminService.listTeamInvitations(id);
  }

  @Post('teams/:id/invitations')
  @Roles(...PLATFORM_OPERATIONS_ROLES)
  async inviteTeamMember(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { email: string; role: string },
    @Req() req: any,
  ) {
    return this.adminService.inviteTeamMember(id, body, req.user.id);
  }

  @Delete('teams/:id/invitations/:invitationId')
  @Roles(...PLATFORM_OPERATIONS_ROLES)
  async revokeTeamInvitation(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('invitationId', ParseUUIDPipe) invitationId: string,
    @Req() req: any,
  ) {
    return this.adminService.revokeTeamInvitation(id, invitationId, req.user.id);
  }

  // Internal IndNet staff are isolated from customer workspace teams.
  @Get('platform-team')
  @Roles(Role.OWNER, Role.SUPER_ADMIN)
  async platformTeam() {
    return this.adminService.listPlatformTeam();
  }

  @Post('platform-team/invitations')
  @Roles(Role.OWNER, Role.SUPER_ADMIN)
  async invitePlatformTeamMember(
    @Body() body: { email: string; role: string },
    @Req() req: any,
  ) {
    return this.adminService.invitePlatformTeamMember(
      body?.email,
      body?.role,
      req.user.id,
    );
  }

  @Patch('platform-team/:id')
  @Roles(Role.OWNER, Role.SUPER_ADMIN)
  async updatePlatformTeamMember(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { role?: string; status?: string },
    @Req() req: any,
  ) {
    return this.adminService.updatePlatformTeamMember(id, body, req.user.id);
  }

  @Delete('platform-team/invitations/:invitationId')
  @Roles(Role.OWNER, Role.SUPER_ADMIN)
  async revokePlatformTeamInvitation(
    @Param('invitationId', ParseUUIDPipe) invitationId: string,
    @Req() req: any,
  ) {
    return this.adminService.revokePlatformTeamInvitation(
      invitationId,
      req.user.id,
    );
  }

  // ============================================================
  // Platform ecosystem + payments monitoring
  // ============================================================

  @Get('connections')
  @Roles(...PLATFORM_TEAM_READ_ROLES)
  async connections(@Query() query: any) {
    return this.adminService.listConnections({
      q: query.q,
      status: query.status,
      organization_id: query.organization_id,
      page: query.page,
      limit: query.limit,
    });
  }

  @Patch('connections/:id')
  @Roles(...PLATFORM_OPERATIONS_ROLES)
  async updateConnection(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status?: string },
    @Req() req: any,
  ) {
    return this.adminService.updateConnectionStatus(
      id,
      String(body?.status ?? ''),
      req.user.id,
    );
  }

  @Get('payments')
  @Roles(...PLATFORM_PAYMENT_ROLES)
  async payments(@Query() query: any) {
    return this.adminService.listPayments({
      q: query.q,
      status: query.status,
      organization_id: query.organization_id,
      page: query.page,
      limit: query.limit,
    });
  }

  @Get('catalog/products')
  @Roles(...PLATFORM_USER_READ_ROLES)
  async catalogProducts(@Query() query: any) {
    return this.adminService.listCatalogProducts({
      q: query.q,
      organization_id: query.organization_id,
      status: query.status,
      visibility: query.visibility,
      page: query.page,
      limit: query.limit,
    });
  }

  @Patch('catalog/products/:id')
  @Roles(...PLATFORM_OPERATIONS_ROLES)
  async updateCatalogProduct(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
    @Req() req: any,
  ) {
    return this.adminService.updateCatalogProduct(id, body, req.user.id);
  }

  @Get('users')
  @Roles(...PLATFORM_USER_READ_ROLES)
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
  @Roles(...PLATFORM_SUPPORT_ROLES)
  async updateUser(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status?: string },
    @Req() req: any,
  ) {
    return this.adminService.updateUser(id, body, {
      id: req.user.id,
      organization_id: req.user.organization_id,
    });
  }

  @Delete('users/:id/sessions/:sessionId')
  @Roles(...PLATFORM_SUPPORT_ROLES)
  async revokeUserSession(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Req() req: any,
  ) {
    return this.adminService.revokeUserSession(id, sessionId, req.user.id);
  }

  @Get('synonyms')
  @Roles(...PLATFORM_ADMIN_ROLES)
  async synonyms(@Query() query: any) {
    return this.adminService.listSynonyms({
      q: query.q,
      scope: query.scope,
      page: query.page,
      limit: query.limit,
    });
  }

  @Delete('synonyms/:id')
  @Roles(...PLATFORM_ADMIN_ROLES)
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
  @Roles(...PLATFORM_AUDIT_ROLES)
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
