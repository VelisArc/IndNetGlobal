import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  Req,
  UseGuards,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { AdvancedIamService } from './advanced-iam.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import {
  CreatePermissionTemplateDto,
  UpdatePermissionTemplateDto,
  ClonePermissionTemplateDto,
  CreateAccessRequestDto,
  ApproveAccessRequestDto,
  CreateJITAccessRequestDto,
  ExtendJITAccessDto,
  JITAccessSummary,
} from './dto';

@Controller('api/v1')
export class AdvancedIamController {
  constructor(private readonly advancedIamService: AdvancedIamService) {}

  // ============================================================
  // Permission Templates
  // ============================================================

  @Post('private/advanced-iam/permission-templates')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN)
  async createPermissionTemplate(
    @Body() dto: CreatePermissionTemplateDto,
    @Req() req: any,
  ) {
    return this.advancedIamService.createPermissionTemplate(
      dto,
      req.user.organization_id,
      req.user.id,
    );
  }

  @Get('private/advanced-iam/permission-templates')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN, Role.PROCUREMENT_MANAGER)
  async listPermissionTemplates(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('type') type?: string,
    @Query('search') search?: string,
  ) {
    return this.advancedIamService.listPermissionTemplates(
      req.user.organization_id,
      { status, type, search },
    );
  }

  @Get('private/advanced-iam/permission-templates/:id')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN, Role.PROCUREMENT_MANAGER)
  async getPermissionTemplate(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
  ) {
    return this.advancedIamService.getPermissionTemplate(
      id,
      req.user.organization_id,
    );
  }

  @Put('private/advanced-iam/permission-templates/:id')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN)
  async updatePermissionTemplate(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePermissionTemplateDto,
    @Req() req: any,
  ) {
    return this.advancedIamService.updatePermissionTemplate(
      id,
      dto,
      req.user.organization_id,
      req.user.id,
    );
  }

  @Delete('private/advanced-iam/permission-templates/:id')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN)
  async deletePermissionTemplate(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
  ) {
    await this.advancedIamService.deletePermissionTemplate(
      id,
      req.user.organization_id,
      req.user.id,
    );
    return { message: 'Permission template deleted' };
  }

  @Post('private/advanced-iam/permission-templates/clone')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN)
  async clonePermissionTemplate(
    @Body() dto: ClonePermissionTemplateDto,
    @Req() req: any,
  ) {
    return this.advancedIamService.clonePermissionTemplate(
      dto,
      req.user.organization_id,
      req.user.id,
    );
  }

  // ============================================================
  // Access Requests
  // ============================================================

  @Post('private/advanced-iam/access-requests')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.APPROVER)
  async createAccessRequest(
    @Body() dto: CreateAccessRequestDto,
    @Req() req: any,
  ) {
    return this.advancedIamService.createAccessRequest(
      dto,
      req.user.organization_id,
      req.user.id,
    );
  }

  @Get('private/advanced-iam/access-requests')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.APPROVER)
  async listAccessRequests(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('requester_id') requesterId?: string,
    @Query('resource_type') resourceType?: string,
  ) {
    return this.advancedIamService.listAccessRequests(
      req.user.organization_id,
      { status, requester_id: requesterId, resource_type: resourceType },
    );
  }

  @Get('private/advanced-iam/access-requests/:id')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.APPROVER)
  async getAccessRequest(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
  ) {
    return this.advancedIamService.getAccessRequest(
      id,
      req.user.organization_id,
    );
  }

  @Put('private/advanced-iam/access-requests/:id/approve')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN, Role.APPROVER)
  async approveAccessRequest(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ApproveAccessRequestDto,
    @Req() req: any,
  ) {
    return this.advancedIamService.approveAccessRequest(
      id,
      dto,
      req.user.organization_id,
      req.user.id,
    );
  }

  @Put('private/advanced-iam/access-requests/:id/deny')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN, Role.APPROVER)
  async denyAccessRequest(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: { notes?: string },
    @Req() req: any,
  ) {
    return this.advancedIamService.denyAccessRequest(
      id,
      req.user.organization_id,
      req.user.id,
      dto.notes,
    );
  }

  // ============================================================
  // Just-in-Time Access
  // ============================================================

  @Post('private/advanced-iam/jit-access')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN, Role.PROCUREMENT_MANAGER)
  async createJITAccess(
    @Body() dto: CreateJITAccessRequestDto,
    @Req() req: any,
  ) {
    return this.advancedIamService.createJITAccessRequest(
      dto,
      req.user.organization_id,
      req.user.id,
    );
  }

  @Get('private/advanced-iam/jit-access')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN, Role.PROCUREMENT_MANAGER, Role.APPROVER)
  async listJITAccess(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('target_user_id') targetUserId?: string,
    @Query('resource_type') resourceType?: string,
  ) {
    return this.advancedIamService.listJITAccessRequests(
      req.user.organization_id,
      { status, target_user_id: targetUserId, resource_type: resourceType },
    );
  }

  @Get('private/advanced-iam/jit-access/user/:userId')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN, Role.APPROVER)
  async listActiveJITAccessForUser(
    @Param('userId', ParseUUIDPipe) userId: string,
    @Req() req: any,
  ): Promise<JITAccessSummary[]> {
    const requests = await this.advancedIamService.getActiveJITAccessForUser(
      userId,
      req.user.organization_id,
    );

    const now = new Date();
    return requests.map(req => ({
      id: req.id,
      target_user: req.target_user_id,
      resource_type: req.resource_type,
      resource_id: req.resource_id,
      permissions: req.requested_permissions,
      status: req.status,
      granted_at: req.granted_at,
      expires_at: req.expires_at,
      time_remaining_minutes: req.expires_at ? Math.max(0, Math.floor((req.expires_at.getTime() - now.getTime()) / 60000)) : undefined,
      is_expired: req.expires_at ? now > req.expires_at : false,
    }));
  }

  @Post('private/advanced-iam/jit-access/:id/extend')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN, Role.APPROVER)
  async extendJITAccess(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ExtendJITAccessDto,
    @Req() req: any,
  ) {
    return this.advancedIamService.extendJITAccess(
      { jit_request_id: id, additional_minutes: dto.additional_minutes },
      req.user.organization_id,
      req.user.id,
    );
  }

  @Get('private/advanced-iam/jit-access/:id/active')
  @UseGuards(JwtAuthGuard)
  async checkActiveJITAccess(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
  ): Promise<{ has_active_access: boolean }> {
    const requests = await this.advancedIamService.getActiveJITAccessForUser(
      req.user.id,
      req.user.organization_id,
    );
    const active = requests.some(r => r.id === id);
    return { has_active_access: active };
  }

  // ============================================================
  // Role Hierarchy
  // ============================================================

  @Post('private/advanced-iam/role-hierarchy')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles(Role.SUPER_ADMIN)
  async createRoleHierarchy(
    @Body() dto: { parent_role: string; child_role: string; notes?: string },
    @Req() req: any,
  ) {
    return this.advancedIamService.createRoleHierarchy(
      req.user.organization_id,
      dto.parent_role,
      dto.child_role,
      dto.notes,
    );
  }

  @Get('private/advanced-iam/role-hierarchy')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles(Role.SUPER_ADMIN)
  async listRoleHierarchies(@Req() req: any) {
    return this.advancedIamService.listRoleHierarchies(req.user.organization_id);
  }

  @Delete('private/advanced-iam/role-hierarchy')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles(Role.SUPER_ADMIN)
  async deleteRoleHierarchy(
    @Query('parent_role') parentRole: string,
    @Query('child_role') childRole: string,
    @Req() req: any,
  ) {
    await this.advancedIamService.deleteRoleHierarchy(
      req.user.organization_id,
      parentRole,
      childRole,
    );
    return { message: 'Role hierarchy relationship deleted' };
  }

  // ============================================================
  // Session Analytics
  // ============================================================

  @Post('private/advanced-iam/session/analytics')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN)
  async logSessionActivity(
    @Body() activity: {
      device_type?: string;
      device_name?: string;
      ip_address?: string;
      browser?: string;
      os?: string;
      access_patterns?: Record<string, any>;
    },
    @Req() req: any,
  ) {
    return this.advancedIamService.logSessionActivity(
      req.user.organization_id,
      req.user.id,
      req.user.sessionId || 'unknown',
      activity,
    );
  }

  @Get(['private/advanced-iam/session/analytics', 'private/advanced-iam/session-analytics'])
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN)
  async getSessionAnalytics(
    @Req() req: any,
    @Query('risk_level') riskLevel?: string,
    @Query('date_from') dateFrom?: string,
    @Query('date_to') dateTo?: string,
  ) {
    return this.advancedIamService.getSessionAnalytics(
      req.user.organization_id,
      { risk_level: riskLevel, date_from: dateFrom, date_to: dateTo },
    );
  }
}