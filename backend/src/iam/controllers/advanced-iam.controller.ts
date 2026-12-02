import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Param,
  Body,
  Req,
  Query,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { Role } from '../../auth/dto/login.dto';
import { AdvancedIamService } from '../../advanced-iam/advanced-iam.service';
import {
  CreateRoleTemplateDto,
  UpdateRoleTemplateDto,
  CreatePermissionPolicyDto,
  UpdatePermissionPolicyDto,
  RequestJitAccessDto,
  ApproveAccessRequestDto,
  RejectAccessRequestDto,
  GenerateJitTokenDto,
  RecordSessionDto,
  SessionAnalyticsFilterDto,
  AssignRoleTemplateDto,
  UserPermissionsCheckDto,
} from '../dto/advanced-iam.dto';
import { parseBoundedInt } from '../../utils/validation.util';

const ADMIN_ROLES = [Role.SUPER_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.ORG_ADMIN];

@ApiTags('Advanced IAM')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/private/advanced-iam')
export class AdvancedIamController {
  constructor(private readonly advancedIamService: AdvancedIamService) {}

  // ============================================================
  // Role Templates
  // ============================================================

  @Get('role-templates')
  @Roles(...ADMIN_ROLES)
  @ApiOperation({ summary: 'List all role templates for the organization' })
  async listRoleTemplates(@Req() req: any) {
    return this.advancedIamService.listRoleTemplates(req.user.organization_id);
  }

  @Get('role-templates/:id')
  @Roles(...ADMIN_ROLES)
  @ApiOperation({ summary: 'Get a specific role template' })
  async getRoleTemplate(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.advancedIamService.getRoleTemplate(req.user.organization_id, id);
  }

  @Post('role-templates')
  @Roles(...ADMIN_ROLES)
  @ApiOperation({ summary: 'Create a new role template' })
  async createRoleTemplate(
    @Req() req: any,
    @Body() dto: CreateRoleTemplateDto,
  ) {
    return this.advancedIamService.createRoleTemplate(req.user.organization_id, req.user, dto);
  }

  @Put('role-templates/:id')
  @Roles(...ADMIN_ROLES)
  @ApiOperation({ summary: 'Update a role template' })
  async updateRoleTemplate(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateRoleTemplateDto,
  ) {
    return this.advancedIamService.updateRoleTemplate(req.user.organization_id, req.user, id, dto);
  }

  @Delete('role-templates/:id')
  @Roles(...ADMIN_ROLES)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a role template' })
  async deleteRoleTemplate(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.advancedIamService.deleteRoleTemplate(req.user.organization_id, req.user);
  }

  @Post('role-templates/assign')
  @Roles(...ADMIN_ROLES)
  @ApiOperation({ summary: 'Assign a role template to a user' })
  async assignRoleTemplate(
    @Req() req: any,
    @Body() dto: AssignRoleTemplateDto,
  ) {
    await this.advancedIamService.assignTemplateToUser(
      req.user.organization_id,
      req.user,
      dto.userId,
      dto.templateId,
    );
    return { success: true };
  }

  // ============================================================
  // Permission Policies
  // ============================================================

  @Get('permission-policies')
  @Roles(...ADMIN_ROLES)
  @ApiOperation({ summary: 'List all permission policies' })
  async listPermissionPolicies(@Req() req: any) {
    return this.advancedIamService.listPermissionPolicies(req.user.organization_id);
  }

  @Get('permission-policies/:id')
  @Roles(...ADMIN_ROLES)
  @ApiOperation({ summary: 'Get a specific permission policy' })
  async getPermissionPolicy(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.advancedIamService.getPermissionPolicy(req.user.organization_id, id);
  }

  @Post('permission-policies')
  @Roles(...ADMIN_ROLES)
  @ApiOperation({ summary: 'Create a new permission policy' })
  async createPermissionPolicy(
    @Req() req: any,
    @Body() dto: CreatePermissionPolicyDto,
  ) {
    return this.advancedIamService.createPermissionPolicy(req.user.organization_id, req.user, dto);
  }

  @Put('permission-policies/:id')
  @Roles(...ADMIN_ROLES)
  @ApiOperation({ summary: 'Update a permission policy' })
  async updatePermissionPolicy(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePermissionPolicyDto,
  ) {
    return this.advancedIamService.updatePermissionPolicy(req.user.organization_id, req.user, id, dto);
  }

  // ============================================================
  // Just-in-Time Access
  // ============================================================

  @Post('jit-access/request')
  @ApiOperation({ summary: 'Request just-in-time access' })
  @UseGuards(JwtAuthGuard)
  async requestJitAccess(
    @Req() req: any,
    @Body() dto: RequestJitAccessDto,
  ) {
    // Allow self-requesting for some roles
    if (!['org_admin', 'owner', 'super_admin', 'workspace_owner'].includes(req.user.role)) {
      throw new Error('Insufficient permissions to request JIT access');
    }

    return this.advancedIamService.requestJitAccess(
      req.user.organization_id,
      req.user,
      dto,
    );
  }

  @Post('jit-access/approve')
  @Roles(...ADMIN_ROLES)
  @ApiOperation({ summary: 'Approve a JIT access request' })
  async approveJitAccess(
    @Req() req: any,
    @Body() dto: ApproveAccessRequestDto,
  ) {
    return this.advancedIamService.approveAccessRequest(
      req.user.organization_id,
      req.user,
      dto.requestId,
    );
  }

  @Post('jit-access/reject')
  @Roles(...ADMIN_ROLES)
  @ApiOperation({ summary: 'Reject a JIT access request' })
  async rejectJitAccess(
    @Req() req: any,
    @Body() dto: RejectAccessRequestDto,
  ) {
    return this.advancedIamService.rejectAccessRequest(
      req.user.organization_id,
      req.user,
      dto.requestId,
      dto.reason,
    );
  }

  @Post('jit-access/tokens')
  @Roles(...ADMIN_ROLES)
  @ApiOperation({ summary: 'Generate a JIT access token' })
  async generateJitToken(
    @Req() req: any,
    @Body() dto: GenerateJitTokenDto,
  ) {
    return this.advancedIamService.generateJitAccessToken(
      req.user.organization_id,
      dto.userId,
      dto.role,
      dto.permissions,
      new Date(Date.now() + (dto.durationMinutes || 60) * 60 * 1000),
    );
  }

  @Get('jit-access/tokens/:tokenId/validate')
  @ApiOperation({ summary: 'Validate a JIT access token' })
  @UseGuards(JwtAuthGuard)
  async validateJitToken(
    @Req() req: any,
    @Param('tokenId', ParseUUIDPipe) tokenId: string,
  ) {
    const token = await this.advancedIamService.validateJitToken(req.user.organization_id, tokenId);
    return {
      valid: !!token,
      role: token?.role_assigned || null,
      permissions: token?.permissions || [],
      expires_at: token?.expires_at || null,
    };
  }

  @Delete('jit-access/tokens/:tokenId')
  @Roles(...ADMIN_ROLES)
  @ApiOperation({ summary: 'Revoke a JIT access token' })
  async revokeJitToken(
    @Req() req: any,
    @Param('tokenId', ParseUUIDPipe) tokenId: string,
    @Body() body: { reason?: string },
  ) {
    await this.advancedIamService.revokeJitToken(
      req.user.organization_id,
      req.user,
      tokenId,
      body.reason,
    );
    return { revoked: true };
  }

  // ============================================================
  // Session Analytics
  // ============================================================

  @Post('sessions/record')
  @ApiOperation({ summary: 'Record a user session' })
  @UseGuards(JwtAuthGuard)
  async recordSession(
    @Req() req: any,
    @Body() dto: RecordSessionDto,
  ) {
    return this.advancedIamService.recordSession(req.user.organization_id, {
      ...dto,
      userId: req.user.id,
    });
  }

  @Get('sessions/analytics')
  @Roles(...ADMIN_ROLES)
  @ApiQuery({ name: 'userId', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'dateFrom', required: false })
  @ApiQuery({ name: 'dateTo', required: false })
  @ApiQuery({ name: 'minRiskScore', required: false })
  @ApiOperation({ summary: 'Get session analytics summary' })
  async getSessionAnalytics(
    @Req() req: any,
    @Query('userId') userId?: string,
    @Query('status') status?: string,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
    @Query('minRiskScore') minRiskScore?: string,
  ) {
    const filter: SessionAnalyticsFilterDto = {};

    if (userId) filter.userId = userId;
    if (status) filter.status = status as 'active' | 'ended';
    if (dateFrom) filter.dateFrom = new Date(dateFrom);
    if (dateTo) filter.dateTo = new Date(dateTo);
    if (minRiskScore) filter.minRiskScore = parseInt(minRiskScore, 10);

    return this.advancedIamService.getSessionAnalytics(req.user.organization_id, filter);
  }

  @Get('sessions/active')
  @Roles(...ADMIN_ROLES)
  @ApiOperation({ summary: 'List active sessions' })
  async listActiveSessions(@Req() req: any) {
    return this.advancedIamService.getSessionAnalytics(req.user.organization_id, {
      status: 'active',
    });
  }

  @Get('sessions/geographic')
  @Roles(...ADMIN_ROLES)
  @ApiOperation({ summary: 'Get geographic distribution of sessions' })
  async getGeographicDistribution(@Req() req: any) {
    const analytics = await this.advancedIamService.getSessionAnalytics(req.user.organization_id, {});
    return analytics.geographicDistribution;
  }

  @Get('sessions/user/:userId')
  @Roles(...ADMIN_ROLES)
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiOperation({ summary: 'Get sessions for a specific user' })
  async getUserSessions(
    @Req() req: any,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Query('limit') limit?: string,
  ) {
    const pageSize = parseBoundedInt(limit, 50, 1, 100);
    // Return latest sessions for the user
    const analytics = await this.advancedIamService.getSessionAnalytics(req.user.organization_id, {
      userId,
    });
    return analytics;
  }

  // ============================================================
  // Permission Check
  // ============================================================

  @Post('permissions/check')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Check if user has permission on a resource' })
  async checkPermission(
    @Req() req: any,
    @Body() dto: UserPermissionsCheckDto,
  ) {
    return this.advancedIamService.getUserPermissionsWithPolicies(
      req.user.id,
      req.user.organization_id,
      dto.resourceType,
      dto.action,
    );
  }

  @Get('permissions/me')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Get permissions for current user' })
  async getMyPermissions(@Req() req: any) {
    const permissions = req.user.permissions || [];
    const roles = req.user.all_roles || [req.user.role];
    
    return {
      user_id: req.user.id,
      roles: roles,
      rbac_permissions: permissions,
      api_key_scopes: req.apiKeyContext?.scopes || [],
    };
  }
}