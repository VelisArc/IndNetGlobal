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
import { OrganizationRoleRequestService } from '../services/organization-role-request.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { Public } from '../../auth/decorators/public.decorator';
import {
  UpdateSecuritySettingsDto,
  BulkSecuritySettingsDto,
  AlertChannelsDto,
} from '../dto/security-settings.dto';
import { parseBoundedInt } from '../../utils/validation.util';

const ROLE_HIERARCHY: Record<string, number> = {
  viewer: 1,
  procurement_manager: 2,
  finance_viewer: 2,
  product_designer: 2,
  approver: 3,
  org_admin: 4,
  workspace_owner: 5,
  super_admin: 6,
  owner: 7,
};

function canApproveRole(
  approverRole: string,
  requestedRole: string,
): boolean {
  const approverLevel = ROLE_HIERARCHY[approverRole.toLowerCase()] || 0;
  const requestedLevel = ROLE_HIERARCHY[requestedRole.toLowerCase()] || 0;
  return approverLevel >= 4 && requestedLevel > approverLevel;
}

@Controller('api/v1')
export class OrganizationRoleRequestController {
  constructor(
    private readonly roleRequestService: OrganizationRoleRequestService,
  ) {}

  // ============================================================
  // Role Request Endpoints
  // ============================================================

  @Post('private/iam/role-requests')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles('org_admin', 'super_admin', 'owner', 'procurement_manager', 'approver')
  async createRoleRequest(
    @Req() req: any,
    @Body()
    body: {
      target_user_id: string;
      requested_role: string;
      reason?: string;
      expiration_hours?: number;
      requires_2fa_confirmation?: boolean;
    },
  ) {
    return this.roleRequestService.createRoleRequest(
      req.user.organization_id,
      req.user.id,
      body.target_user_id,
      body.requested_role,
      body.reason,
      { reason: body.reason },
      body.expiration_hours,
      body.requires_2fa_confirmation,
      req.user.role,
    );
  }

  @Get('private/iam/role-requests')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles(
    'org_admin',
    'super_admin',
    'owner',
    'procurement_manager',
    'approver',
    'viewer',
  )
  async listRoleRequests(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('targetUserId') targetUserId?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const filters: any = {};
    if (status) {
      if (['pending', 'approved', 'rejected', 'cancelled', 'expired'].includes(status)) {
        filters.status = status as any;
      }
    }
    if (targetUserId) {
      filters.target_user_id = targetUserId;
    }

    return this.roleRequestService.listRoleRequests(
      req.user.organization_id,
      filters,
      {
        page: parseInt(page || '1', 10),
        limit: parseBoundedInt(limit, 20, 1, 100),
      },
    );
  }

  @Get('private/iam/role-requests/my')
  @UseGuards(JwtAuthGuard)
  async getMyRoleRequests(@Req() req: any) {
    return this.roleRequestService.listRoleRequests(
      req.user.organization_id,
      { requester_id: req.user.id },
      { page: 1, limit: 50 },
    );
  }

  @Get('private/iam/role-requests/:id')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles(
    'org_admin',
    'super_admin',
    'owner',
    'procurement_manager',
    'approver',
  )
  async getRoleRequest(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
  ) {
    return this.roleRequestService.getRoleRequest(req.user.organization_id, id);
  }

  @Put('private/iam/role-requests/:id/approve')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles('org_admin', 'super_admin', 'owner')
  async approveRoleRequest(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
  ) {
    // Verify that the user can approve this request before approving
    const request = await this.roleRequestService.getRoleRequest(
      req.user.organization_id,
      id,
    );
    if (request.status !== 'pending') {
      return { status: request.status };
    }
    if (!canApproveRole(req.user.role, request.requested_role)) {
      return { error: 'Insufficient privileges to approve this role change' };
    }

    return this.roleRequestService.approveRoleRequest(
      req.user.organization_id,
      id,
      req.user.id,
      req.user.role,
    );
  }

  @Put('private/iam/role-requests/:id/reject')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles('org_admin', 'super_admin', 'owner')
  async rejectRoleRequest(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
    @Body() body: { reason?: string },
  ) {
    return this.roleRequestService.rejectRoleRequest(
      req.user.organization_id,
      id,
      req.user.id,
      req.user.role,
      body.reason,
    );
  }

  @Delete('private/iam/role-requests/:id')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles('org_admin', 'super_admin', 'owner')
  async cancelRoleRequest(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
  ) {
    await this.roleRequestService.cancelRoleRequest(
      req.user.organization_id,
      id,
      req.user.id,
    );
    return { message: 'Role request cancelled' };
  }

  // ============================================================
  // Organization Security Settings Endpoints
  // ============================================================

  @Get('private/iam/organizations/:id/security-settings')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles('org_admin', 'super_admin', 'owner')
  async getSecuritySettings(
    @Param('id', ParseUUIDPipe) orgId: string,
    @Req() req: any,
  ) {
    // Only allow viewing own org's settings unless super_admin
    if (orgId !== req.user.organization_id && req.user.role !== 'super_admin') {
      throw new Error('Access denied');
    }

    const { OrganizationSecuritySetting } = require('../entities/organization-security-setting.entity');
    const setting = await OrganizationSecuritySetting.findOne({
      where: { organization_id: orgId },
    });

    return setting || this.getDefaultSecuritySettings(orgId);
  }

  @Put('private/iam/organizations/:id/security-settings')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles('org_admin', 'super_admin', 'owner')
  async updateSecuritySettings(
    @Param('id', ParseUUIDPipe) orgId: string,
    @Req() req: any,
    @Body() settings: UpdateSecuritySettingsDto,
  ) {
    if (orgId !== req.user.organization_id && req.user.role !== 'super_admin') {
      throw new Error('Access denied');
    }

    const { OrganizationSecuritySetting } = require('../entities/organization-security-setting.entity');
    
    let securitySetting = await OrganizationSecuritySetting.findOne({
      where: { organization_id: orgId },
    });

    if (!securitySetting) {
      securitySetting = OrganizationSecuritySetting.create({
        organization_id: orgId,
      });
    }

    Object.assign(securitySetting, settings);
    const saved = await OrganizationSecuritySetting.save(securitySetting);

    return saved;
  }

  @Post('private/iam/organizations/:id/security-settings/bulk-update')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles('super_admin')
  async bulkUpdateSecuritySettings(
    @Req() req: any,
    @Body() body: BulkSecuritySettingsDto,
  ) {
    const results = [];
    const errors = [];

    for (const settings of body.settings || []) {
      try {
        const { OrganizationSecuritySetting } = require('../entities/organization-security-setting.entity');
        
        let securitySetting = await OrganizationSecuritySetting.findOne({
          where: { organization_id: settings.organization_id },
        });

        if (!securitySetting) {
          securitySetting = OrganizationSecuritySetting.create({
            organization_id: settings.organization_id,
          });
        }

        Object.assign(securitySetting, settings.settings);
        await OrganizationSecuritySetting.save(securitySetting);
        results.push({ organization_id: settings.organization_id, success: true });
      } catch (error) {
        errors.push({ organization_id: settings.organization_id, error: error.message });
      }
    }

    return { results, errors };
  }

  // ============================================================
  // Helper Endpoints
  // ============================================================

  private getDefaultSecuritySettings(orgId: string) {
    return {
      organization_id: orgId,
      password_min_length: 8,
      password_require_uppercase: true,
      password_require_lowercase: true,
      password_require_digit: true,
      password_require_special: true,
      password_max_age_days: 90,
      password_history_count: 5,
      require_2fa_for_all: false,
      enforce_2fa_for_roles: 'admin_only',
      preferred_2fa_method: 'totp',
      totp_window: 12,
      backup_codes_count: 10,
      session_duration_hours: 8,
      max_concurrent_sessions: 5,
      ip_locking: false,
      require_mfa_for_sensitive_actions: false,
      device_trust_enforcement: false,
      max_device_trust_days: 12,
      max_failed_login_attempts: 5,
      lockout_duration_minutes: 15,
      account_lockout_enabled: true,
      login_from_trusted_devices_only: false,
      api_key_max_duration_days: 30,
      require_ip_whitelist_for_api_keys: false,
      api_key_scoped_enforcement: true,
      log_all_access_events: true,
      gdpr_compliance_enabled: false,
      iso27001_compliance_enabled: false,
      soc2_compliance_enabled: false,
      audit_log_retention_days: 90,
      immutable_audit_log: false,
      sso_mandatory: false,
      sso_enforcement_scope: 'any',
      domain_whitelist_scope: 'all',
      anomaly_detection_enabled: true,
      risk_based_auth_mode: 'adaptive',
      risk_review_interval_hours: 24,
      notify_on_suspicious_activity: true,
      notify_on_new_device: true,
      notify_on_role_change: true,
      notify_on_failed_login: false,
      alert_channels: { email: [] },
      breach_notification_required: false,
      security_assessment_interval_days: 90,
      pen_test_required: false,
      vulnerability_scan_enabled: true,
      vulnerability_severity_threshold: 'moderate',
      experimental_features_enabled: false,
    };
  }
}