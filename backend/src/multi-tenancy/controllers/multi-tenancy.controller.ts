import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  BadRequestException,
  Param,
  Query,
  Body,
  HttpCode,
  HttpStatus,
  ParseUUIDPipe,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiQuery, ApiParam, ApiBearerAuth } from '@nestjs/swagger';
import { MultiTenancyService, TenantFilters, FeatureFilters, DomainFilters, UsageFilters } from '../services/multi-tenancy.service';
import * as __decoratedTypes0 from '../services/multi-tenancy.service';
import { TenantBillingService, type Invoice, type InvoicePayment } from '../services/tenant-billing.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { Role } from '../../iam/enums/role.enum';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import * as AuthTypes from '../../auth/types/auth.types';
import { Tenant, TenantStatus, TenantTier, TenantIsolationLevel } from '../entities/tenant.entity';
import { TenantFeature, TenantFeatureType, TenantFeatureStatus } from '../entities/tenant-feature.entity';
import { TenantDomain, TenantDomainStatus, TenantDomainType } from '../entities/tenant-domain.entity';
import { TenantUsage, TenantUsageMetricType } from '../entities/tenant-usage.entity';
import { TenantInvitation, TenantInvitationStatus, TenantInvitationRole } from '../entities/tenant-invitation.entity';
import { TenantOwnershipGuard } from '../guards/tenant-ownership.guard';

const MULTI_TENANCY_ROLES = [Role.ORG_ADMIN, Role.WORKSPACE_OWNER, Role.PLATFORM_ADMIN] as const;
const MULTI_TENANCY_READ_ROLES = [...MULTI_TENANCY_ROLES, Role.ANALYST, Role.VIEWER] as const;

@ApiTags('multi-tenancy')
@ApiBearerAuth()
@Controller('api/v1/private/multi-tenancy')
@UseGuards(JwtAuthGuard, OrgScopeGuard, TenantOwnershipGuard, RolesGuard)
export class MultiTenancyController {
  constructor(
    private readonly multiTenancyService: MultiTenancyService,
    private readonly tenantBillingService: TenantBillingService,
  ) {}

  // ==================== Dashboard ====================

  @Get('dashboard')
  @Roles(...MULTI_TENANCY_READ_ROLES)
  @ApiOperation({ summary: 'Get multi-tenancy dashboard' })
  async getDashboard(@CurrentUser() user: AuthTypes.JwtUser) {
    return this.multiTenancyService.getMultiTenancyDashboard(user.organization_id);
  }

  // ==================== Tenant Endpoints ====================

  @Post('tenants')
  @Roles(...MULTI_TENANCY_ROLES)
  @ApiOperation({ summary: 'Create a new tenant' })
  @ApiResponse({ status: 201, description: 'Tenant created', type: Tenant })
  async createTenant(
    @CurrentUser() user: AuthTypes.JwtUser,
    @Body() body: {
      name: string;
      subdomain: string;
      custom_domain?: string;
      description?: string;
      tier?: TenantTier;
      isolation_level?: TenantIsolationLevel;
      owner_user_id?: string;
      branding?: Tenant['branding'];
      settings?: Tenant['settings'];
      limits?: Tenant['limits'];
      trial_days?: number;
      metadata?: Record<string, any>;
    },
  ): Promise<Tenant> {
    return this.multiTenancyService.createTenant(user.organization_id, body);
  }

  @Get('tenants')
  @Roles(...MULTI_TENANCY_READ_ROLES)
  @ApiOperation({ summary: 'List tenants' })
  @ApiQuery({ name: 'status', required: false, isArray: true, enum: TenantStatus })
  @ApiQuery({ name: 'tier', required: false, isArray: true, enum: TenantTier })
  @ApiQuery({ name: 'isolation_level', required: false, isArray: true, enum: TenantIsolationLevel })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listTenants(
    @CurrentUser() user: AuthTypes.JwtUser,
    @Query() query: __decoratedTypes0.TenantFilters,
  ): Promise<{ items: Tenant[]; total: number }> {
    return this.multiTenancyService.getTenants(user.organization_id, query);
  }

  @Get('tenants/:id')
  @Roles(...MULTI_TENANCY_READ_ROLES)
  @ApiOperation({ summary: 'Get tenant by ID' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async getTenant(
    @CurrentUser() user: AuthTypes.JwtUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<Tenant | null> {
    return this.multiTenancyService.getTenantById(user.organization_id, id);
  }

  // ==================== Billing Endpoints ====================

  @Get('tenants/:tenantId/billing')
  @Roles(...MULTI_TENANCY_READ_ROLES)
  @ApiOperation({ summary: 'Get current tenant billing estimate' })
  async getTenantBilling(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
  ) {
    return this.tenantBillingService.calculateTenantBilling(tenantId);
  }

  @Get('tenants/:tenantId/billing/history')
  @Roles(...MULTI_TENANCY_READ_ROLES)
  @ApiOperation({ summary: 'Get tenant billing history' })
  async getTenantBillingHistory(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Query('limit') limit?: string,
  ) {
    const parsedLimit = limit === undefined ? 12 : Number.parseInt(limit, 10);
    if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 60) {
      throw new BadRequestException('limit must be an integer between 1 and 60');
    }
    return this.tenantBillingService.getTenantBillingHistory(tenantId, parsedLimit);
  }

  @Get('tenants/:tenantId/billing/invoices/upcoming')
  @Roles(...MULTI_TENANCY_READ_ROLES)
  @ApiOperation({ summary: 'List upcoming tenant invoices' })
  async getUpcomingTenantInvoices(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
  ): Promise<Invoice[]> {
    return this.tenantBillingService.getUpcomingInvoices(tenantId);
  }

  @Post('tenants/:tenantId/billing/invoices')
  @Roles(...MULTI_TENANCY_ROLES)
  @ApiOperation({ summary: 'Generate and persist a tenant invoice' })
  async generateTenantInvoice(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Body() body: { period_start?: string; period_end?: string },
  ): Promise<Invoice> {
    const periodStart = body.period_start ? new Date(body.period_start) : undefined;
    const periodEnd = body.period_end ? new Date(body.period_end) : undefined;
    if (periodStart && Number.isNaN(periodStart.getTime())) {
      throw new BadRequestException('period_start must be a valid date');
    }
    if (periodEnd && Number.isNaN(periodEnd.getTime())) {
      throw new BadRequestException('period_end must be a valid date');
    }
    if (periodStart && periodEnd && periodStart > periodEnd) {
      throw new BadRequestException('period_start must be on or before period_end');
    }
    return this.tenantBillingService.generateInvoice(tenantId, periodStart, periodEnd);
  }

  @Post('tenants/:tenantId/billing/invoices/:invoiceId/payments')
  @Roles(...MULTI_TENANCY_ROLES)
  @ApiOperation({ summary: 'Record a tenant invoice payment' })
  async recordTenantInvoicePayment(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('invoiceId', ParseUUIDPipe) invoiceId: string,
    @Body() payment: Omit<InvoicePayment, 'id' | 'paid_at'>,
  ): Promise<Invoice> {
    return this.tenantBillingService.recordPayment(tenantId, invoiceId, payment);
  }

  @Put('tenants/:id')
  @Roles(...MULTI_TENANCY_ROLES)
  @ApiOperation({ summary: 'Update tenant' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async updateTenant(
    @CurrentUser() user: AuthTypes.JwtUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Partial<Pick<Tenant,
      'name' | 'description' | 'tier' | 'branding' | 'settings' | 'limits' | 'feature_flags' |
      'billing_email' | 'billing_address' | 'payment_method' | 'metadata' | 'status'
    >>,
  ): Promise<Tenant> {
    return this.multiTenancyService.updateTenant(user.organization_id, id, body);
  }

  @Delete('tenants/:id')
  @Roles(...MULTI_TENANCY_ROLES)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete tenant' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async deleteTenant(
    @CurrentUser() user: AuthTypes.JwtUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.multiTenancyService.deleteTenant(user.organization_id, id);
  }

  @Post('tenants/:id/suspend')
  @Roles(...MULTI_TENANCY_ROLES)
  @ApiOperation({ summary: 'Suspend tenant' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async suspendTenant(
    @CurrentUser() user: AuthTypes.JwtUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { reason: string },
  ): Promise<Tenant> {
    return this.multiTenancyService.suspendTenant(user.organization_id, id, body.reason);
  }

  @Post('tenants/:id/reactivate')
  @Roles(...MULTI_TENANCY_ROLES)
  @ApiOperation({ summary: 'Reactivate suspended tenant' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async reactivateTenant(
    @CurrentUser() user: AuthTypes.JwtUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<Tenant> {
    return this.multiTenancyService.reactivateTenant(user.organization_id, id);
  }

  // ==================== Feature Endpoints ====================

  @Get('tenants/:tenantId/features')
  @Roles(...MULTI_TENANCY_READ_ROLES)
  @ApiOperation({ summary: 'List tenant features' })
  @ApiParam({ name: 'tenantId', format: 'uuid' })
  @ApiQuery({ name: 'type', required: false, isArray: true, enum: TenantFeatureType })
  @ApiQuery({ name: 'status', required: false, isArray: true, enum: TenantFeatureStatus })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listTenantFeatures(
    @CurrentUser() user: AuthTypes.JwtUser,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Query() query: __decoratedTypes0.FeatureFilters,
  ): Promise<{ items: TenantFeature[]; total: number }> {
    return this.multiTenancyService.getTenantFeatures(tenantId, query);
  }

  @Post('tenants/:tenantId/features/:featureKey/enable')
  @Roles(...MULTI_TENANCY_ROLES)
  @ApiOperation({ summary: 'Enable tenant feature' })
  @ApiParam({ name: 'tenantId', format: 'uuid' })
  @ApiParam({ name: 'featureKey' })
  async enableFeature(
    @CurrentUser() user: AuthTypes.JwtUser,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('featureKey') featureKey: string,
    @Body() body?: { config?: Record<string, any> },
  ): Promise<TenantFeature> {
    return this.multiTenancyService.enableFeature(tenantId, featureKey, body?.config);
  }

  @Post('tenants/:tenantId/features/:featureKey/disable')
  @Roles(...MULTI_TENANCY_ROLES)
  @ApiOperation({ summary: 'Disable tenant feature' })
  @ApiParam({ name: 'tenantId', format: 'uuid' })
  @ApiParam({ name: 'featureKey' })
  async disableFeature(
    @CurrentUser() user: AuthTypes.JwtUser,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('featureKey') featureKey: string,
  ): Promise<TenantFeature> {
    return this.multiTenancyService.disableFeature(tenantId, featureKey);
  }

  @Put('tenants/:tenantId/features/:featureKey/config')
  @Roles(...MULTI_TENANCY_ROLES)
  @ApiOperation({ summary: 'Update feature configuration' })
  @ApiParam({ name: 'tenantId', format: 'uuid' })
  @ApiParam({ name: 'featureKey' })
  async updateFeatureConfig(
    @CurrentUser() user: AuthTypes.JwtUser,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('featureKey') featureKey: string,
    @Body() body: { config: Record<string, any> },
  ): Promise<TenantFeature> {
    return this.multiTenancyService.updateFeatureConfig(tenantId, featureKey, body.config);
  }

  @Get('tenants/:tenantId/features/:featureKey/enabled')
  @Roles(...MULTI_TENANCY_READ_ROLES)
  @ApiOperation({ summary: 'Check if feature is enabled' })
  @ApiParam({ name: 'tenantId', format: 'uuid' })
  @ApiParam({ name: 'featureKey' })
  async checkFeatureEnabled(
    @CurrentUser() user: AuthTypes.JwtUser,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('featureKey') featureKey: string,
  ): Promise<{ enabled: boolean }> {
    const enabled = await this.multiTenancyService.isFeatureEnabled(tenantId, featureKey);
    return { enabled };
  }

  // ==================== Domain Endpoints ====================

  @Post('tenants/:tenantId/domains')
  @Roles(...MULTI_TENANCY_ROLES)
  @ApiOperation({ summary: 'Add custom domain' })
  @ApiParam({ name: 'tenantId', format: 'uuid' })
  @ApiResponse({ status: 201, description: 'Domain added', type: TenantDomain })
  async addCustomDomain(
    @CurrentUser() user: AuthTypes.JwtUser,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Body() body: {
      domain: string;
      type?: TenantDomainType;
    },
  ): Promise<TenantDomain> {
    return this.multiTenancyService.addCustomDomain(tenantId, body.domain, body.type);
  }

  @Get('tenants/:tenantId/domains')
  @Roles(...MULTI_TENANCY_READ_ROLES)
  @ApiOperation({ summary: 'List tenant domains' })
  @ApiParam({ name: 'tenantId', format: 'uuid' })
  @ApiQuery({ name: 'status', required: false, isArray: true, enum: TenantDomainStatus })
  @ApiQuery({ name: 'type', required: false, isArray: true, enum: TenantDomainType })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listTenantDomains(
    @CurrentUser() user: AuthTypes.JwtUser,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Query() query: __decoratedTypes0.DomainFilters,
  ): Promise<{ items: TenantDomain[]; total: number }> {
    return this.multiTenancyService.getTenantDomains(tenantId, query);
  }

  @Post('tenants/:tenantId/domains/:domainId/verify')
  @Roles(...MULTI_TENANCY_ROLES)
  @ApiOperation({ summary: 'Verify domain' })
  @ApiParam({ name: 'tenantId', format: 'uuid' })
  @ApiParam({ name: 'domainId', format: 'uuid' })
  async verifyDomain(
    @CurrentUser() user: AuthTypes.JwtUser,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('domainId', ParseUUIDPipe) domainId: string,
  ): Promise<TenantDomain> {
    return this.multiTenancyService.verifyDomain(domainId, tenantId);
  }

  @Delete('tenants/:tenantId/domains/:domainId')
  @Roles(...MULTI_TENANCY_ROLES)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove domain' })
  @ApiParam({ name: 'tenantId', format: 'uuid' })
  @ApiParam({ name: 'domainId', format: 'uuid' })
  async removeDomain(
    @CurrentUser() user: AuthTypes.JwtUser,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('domainId', ParseUUIDPipe) domainId: string,
  ): Promise<void> {
    return this.multiTenancyService.removeDomain(tenantId, domainId);
  }

  // ==================== Usage Endpoints ====================

  @Post('tenants/:tenantId/usage')
  @Roles(...MULTI_TENANCY_ROLES)
  @ApiOperation({ summary: 'Record usage metric' })
  @ApiParam({ name: 'tenantId', format: 'uuid' })
  async recordUsage(
    @CurrentUser() user: AuthTypes.JwtUser,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Body() body: {
      metric_type: TenantUsageMetricType;
      value: number;
      period_start?: Date;
      period_end?: Date;
      period_type?: string;
      breakdown?: Record<string, number>;
      limit_value?: number;
      metadata?: Record<string, any>;
    },
  ): Promise<TenantUsage> {
    return this.multiTenancyService.recordUsage(tenantId, body.metric_type, body.value, body);
  }

  @Get('tenants/:tenantId/usage')
  @Roles(...MULTI_TENANCY_READ_ROLES)
  @ApiOperation({ summary: 'Get tenant usage' })
  @ApiParam({ name: 'tenantId', format: 'uuid' })
  @ApiQuery({ name: 'metric_type', required: false, isArray: true, enum: TenantUsageMetricType })
  @ApiQuery({ name: 'period_start', required: false })
  @ApiQuery({ name: 'period_end', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getTenantUsage(
    @CurrentUser() user: AuthTypes.JwtUser,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Query() query: __decoratedTypes0.UsageFilters,
  ): Promise<{ items: TenantUsage[]; total: number }> {
    return this.multiTenancyService.getTenantUsage(tenantId, query);
  }

  @Get('tenants/:tenantId/usage/summary')
  @Roles(...MULTI_TENANCY_READ_ROLES)
  @ApiOperation({ summary: 'Get tenant usage summary' })
  @ApiParam({ name: 'tenantId', format: 'uuid' })
  async getUsageSummary(
    @CurrentUser() user: AuthTypes.JwtUser,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
  ) {
    return this.multiTenancyService.getUsageSummary(tenantId);
  }

  // ==================== Invitation Endpoints ====================

  @Post('tenants/:tenantId/invitations')
  @Roles(...MULTI_TENANCY_ROLES)
  @ApiOperation({ summary: 'Invite user to tenant' })
  @ApiParam({ name: 'tenantId', format: 'uuid' })
  @ApiResponse({ status: 201, description: 'Invitation sent', type: TenantInvitation })
  async inviteUser(
    @CurrentUser() user: AuthTypes.JwtUser,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Body() body: {
      email: string;
      name?: string;
      role: TenantInvitationRole;
      expires_in_days?: number;
      custom_data?: Record<string, any>;
      metadata?: Record<string, any>;
    },
  ): Promise<TenantInvitation> {
    return this.multiTenancyService.inviteUser(tenantId, {
      ...body,
      invited_by: user.id,
    });
  }

  @Get('tenants/:tenantId/invitations')
  @Roles(...MULTI_TENANCY_READ_ROLES)
  @ApiOperation({ summary: 'List tenant invitations' })
  @ApiParam({ name: 'tenantId', format: 'uuid' })
  @ApiQuery({ name: 'status', required: false, isArray: true, enum: TenantInvitationStatus })
  async listTenantInvitations(
    @CurrentUser() user: AuthTypes.JwtUser,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Query('status') status?: TenantInvitationStatus[],
  ): Promise<TenantInvitation[]> {
    return this.multiTenancyService.getTenantInvitations(tenantId, status);
  }

  @Post('invitations/:token/accept')
  @Roles(...MULTI_TENANCY_ROLES)
  @ApiOperation({ summary: 'Accept invitation' })
  @ApiParam({ name: 'token' })
  async acceptInvitation(
    @CurrentUser() user: AuthTypes.JwtUser,
    @Param('token') token: string,
  ): Promise<TenantInvitation> {
    return this.multiTenancyService.acceptInvitation(token, user.id, user.email);
  }

  @Post('invitations/:token/decline')
  @Roles(...MULTI_TENANCY_ROLES)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Decline invitation' })
  @ApiParam({ name: 'token' })
  async declineInvitation(
    @CurrentUser() user: AuthTypes.JwtUser,
    @Param('token') token: string,
  ): Promise<TenantInvitation> {
    return this.multiTenancyService.declineInvitation(token, user.email);
  }

  @Post('tenants/:tenantId/invitations/:invitationId/revoke')
  @Roles(...MULTI_TENANCY_ROLES)
  @ApiOperation({ summary: 'Revoke invitation' })
  @ApiParam({ name: 'tenantId', format: 'uuid' })
  @ApiParam({ name: 'invitationId', format: 'uuid' })
  async revokeInvitation(
    @CurrentUser() user: AuthTypes.JwtUser,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('invitationId', ParseUUIDPipe) invitationId: string,
    @Body() body: { reason?: string },
  ): Promise<TenantInvitation> {
    return this.multiTenancyService.revokeInvitation(tenantId, invitationId, user.id, body.reason);
  }
}
