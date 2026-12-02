import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
  HttpCode,
  HttpStatus,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';

import { WhiteLabelPlatformService } from '../services/white-label-platform.service';
import {
  TenantEntity,
  TenantUserEntity,
  TenantThemeEntity,
  TenantEmailTemplateEntity,
  TenantFeatureFlagEntity,
  TenantAnalyticsEntity,
  CustomPageEntity,
  WebhookEntity,
  WebhookDeliveryEntity,
  BillingPlanEntity,
  TenantSubscriptionEntity,
  TenantStatus,
  ThemeMode,
  CustomDomainStatus,
  FeatureFlagScope,
  EmailTemplateType,
  TenantUserStatus,
  WebhookDeliveryStatus,
  SubscriptionStatus,
  BillingInterval,
} from '../entities/white-label.entity';

@ApiTags('White Label Platform')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/white-label')
export class WhiteLabelPlatformController {
  constructor(private readonly service: WhiteLabelPlatformService) {}

  // ==================== TENANT MANAGEMENT ====================

  @Post('tenants')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Create a new tenant' })
  @ApiResponse({ status: 201, type: TenantEntity })
  async createTenant(
    @Body() data: {
      subdomain: string;
      name: string;
      description?: string;
      customDomain?: string;
      logo?: Record<string, any>;
      favicon?: Record<string, any>;
      theme?: Record<string, any>;
      colors?: Record<string, any>;
      fonts?: Record<string, any>;
      emailSettings?: Record<string, any>;
      smtpConfig?: Record<string, any>;
      features?: Record<string, any>;
      featureFlags?: Record<string, any>;
      integrations?: Record<string, any>;
      apiConfig?: Record<string, any>;
      webhookConfig?: Record<string, any>;
      ssoConfig?: Record<string, any>;
      oauthConfig?: Record<string, any>;
      metadata?: Record<string, any>;
      trialDays?: number;
    },
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<TenantEntity> {
    return this.service.createTenant(req.user.organizationId, data, user.id);
  }

  @Get('tenants')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'List tenants' })
  @ApiResponse({ status: 200, type: [TenantEntity] })
  @ApiQuery({ name: 'status', required: false, enum: TenantStatus })
  async getTenants(
    @Query('status') status?: TenantStatus,
    @Request() req?: any,
  ): Promise<TenantEntity[]> {
    return this.service.getTenants(req.user.organizationId, status);
  }

  @Get('tenants/:id')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a tenant by ID' })
  @ApiResponse({ status: 200, type: TenantEntity })
  async getTenant(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req?: any,
  ): Promise<TenantEntity> {
    return this.service.getTenant(id, req.user.organizationId);
  }

  @Put('tenants/:id')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Update a tenant' })
  @ApiResponse({ status: 200, type: TenantEntity })
  async updateTenant(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: Partial<TenantEntity>,
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<TenantEntity> {
    return this.service.updateTenant(id, req.user.organizationId, data, user.id);
  }

  @Delete('tenants/:id')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Delete a tenant' })
  @ApiResponse({ status: 204 })
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteTenant(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<void> {
    return this.service.deleteTenant(req.user.organizationId, id, user.id);
  }

  @Post('tenants/:id/activate')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Activate a tenant' })
  @ApiResponse({ status: 200, type: TenantEntity })
  async activateTenant(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<TenantEntity> {
    return this.service.activateTenant(req.user.organizationId, id, user.id);
  }

  @Post('tenants/:id/suspend')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Suspend a tenant' })
  @ApiResponse({ status: 200, type: TenantEntity })
  async suspendTenant(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<TenantEntity> {
    return this.service.suspendTenant(req.user.organizationId, id, user.id);
  }

  // ==================== CUSTOM DOMAIN ====================

  @Post('tenants/:id/domain/verify')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Verify custom domain' })
  @ApiResponse({ status: 200 })
  async verifyCustomDomain(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req?: any,
  ) {
    return this.service.verifyCustomDomain(id, req.user.organizationId);
  }

  @Get('tenants/:id/domain/instructions')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'Get custom domain setup instructions' })
  @ApiResponse({ status: 200 })
  async getCustomDomainInstructions(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req?: any,
  ) {
    return this.service.getCustomDomainInstructions(id, req.user.organizationId);
  }

  // ==================== THEME MANAGEMENT ====================

  @Post('tenants/:tenantId/themes')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Create a theme' })
  @ApiResponse({ status: 201, type: TenantThemeEntity })
  async createTheme(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Body() data: {
      name: string;
      description?: string;
      config?: Record<string, any>;
      colors?: Record<string, any>;
      fonts?: Record<string, any>;
      components?: Record<string, any>;
      isDefault?: boolean;
    },
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<TenantThemeEntity> {
    return this.service.createTheme(tenantId, req.user.organizationId, data, user.id);
  }

  @Get('tenants/:tenantId/themes')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'List themes' })
  @ApiResponse({ status: 200, type: [TenantThemeEntity] })
  async getThemes(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Request() req?: any,
  ): Promise<TenantThemeEntity[]> {
    return this.service.getThemes(tenantId, req.user.organizationId);
  }

  @Get('tenants/:tenantId/themes/:id')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a theme by ID' })
  @ApiResponse({ status: 200, type: TenantThemeEntity })
  async getTheme(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req?: any,
  ): Promise<TenantThemeEntity> {
    return this.service.getTheme(id, tenantId, req.user.organizationId);
  }

  @Put('tenants/:tenantId/themes/:id')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Update a theme' })
  @ApiResponse({ status: 200, type: TenantThemeEntity })
  async updateTheme(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: Partial<TenantThemeEntity>,
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<TenantThemeEntity> {
    return this.service.updateTheme(id, tenantId, req.user.organizationId, data, user.id);
  }

  @Delete('tenants/:tenantId/themes/:id')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Delete a theme' })
  @ApiResponse({ status: 204 })
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteTheme(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req?: any,
  ): Promise<void> {
    return this.service.deleteTheme(id, tenantId, req.user.organizationId);
  }

  @Get('tenants/:tenantId/themes/active')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'Get active theme' })
  @ApiResponse({ status: 200, type: TenantThemeEntity })
  async getActiveTheme(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Request() req?: any,
  ): Promise<TenantThemeEntity | null> {
    return this.service.getActiveTheme(tenantId);
  }

  // ==================== EMAIL TEMPLATES ====================

  @Post('tenants/:tenantId/email-templates')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Create an email template' })
  @ApiResponse({ status: 201, type: TenantEmailTemplateEntity })
  async createEmailTemplate(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Body() data: {
      name: string;
      type: EmailTemplateType;
      subject: string;
      htmlContent: string;
      textContent?: string;
      variables?: Record<string, any>;
      isDefault?: boolean;
    },
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<TenantEmailTemplateEntity> {
    return this.service.createEmailTemplate(tenantId, req.user.organizationId, data, user.id);
  }

  @Get('tenants/:tenantId/email-templates')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'List email templates' })
  @ApiResponse({ status: 200, type: [TenantEmailTemplateEntity] })
  async getEmailTemplates(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Request() req?: any,
  ): Promise<TenantEmailTemplateEntity[]> {
    return this.service.getEmailTemplates(tenantId, req.user.organizationId);
  }

  @Get('tenants/:tenantId/email-templates/:id')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'Get an email template by ID' })
  @ApiResponse({ status: 200, type: TenantEmailTemplateEntity })
  async getEmailTemplate(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req?: any,
  ): Promise<TenantEmailTemplateEntity> {
    return this.service.getEmailTemplate(id, tenantId, req.user.organizationId);
  }

  @Put('tenants/:tenantId/email-templates/:id')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Update an email template' })
  @ApiResponse({ status: 200, type: TenantEmailTemplateEntity })
  async updateEmailTemplate(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: Partial<TenantEmailTemplateEntity>,
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<TenantEmailTemplateEntity> {
    return this.service.updateEmailTemplate(id, tenantId, req.user.organizationId, data, user.id);
  }

  @Delete('tenants/:tenantId/email-templates/:id')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Delete an email template' })
  @ApiResponse({ status: 204 })
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteEmailTemplate(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req?: any,
  ): Promise<void> {
    return this.service.deleteEmailTemplate(id, tenantId, req.user.organizationId);
  }

  @Post('tenants/:tenantId/email-templates/render')
  @Roles('admin', 'owner', 'manager', 'member')
  @ApiOperation({ summary: 'Render an email template' })
  @ApiResponse({ status: 200 })
  async renderEmailTemplate(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Body() data: { type: EmailTemplateType; variables: Record<string, any> },
    @Request() req?: any,
  ) {
    return this.service.renderEmailTemplate(tenantId, data.type, data.variables);
  }

  // ==================== FEATURE FLAGS ====================

  @Post('tenants/:tenantId/feature-flags')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Create a feature flag' })
  @ApiResponse({ status: 201, type: TenantFeatureFlagEntity })
  async createFeatureFlag(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Body() data: {
      key: string;
      name?: string;
      description?: string;
      scope?: FeatureFlagScope;
      enabled?: boolean;
      targeting?: Record<string, any>;
      variants?: Record<string, any>;
      rolloutPercentage?: number;
    },
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<TenantFeatureFlagEntity> {
    return this.service.createFeatureFlag(tenantId, req.user.organizationId, data, user.id);
  }

  @Get('tenants/:tenantId/feature-flags')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'List feature flags' })
  @ApiResponse({ status: 200, type: [TenantFeatureFlagEntity] })
  async getFeatureFlags(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Request() req?: any,
  ): Promise<TenantFeatureFlagEntity[]> {
    return this.service.getFeatureFlags(tenantId, req.user.organizationId);
  }

  @Get('tenants/:tenantId/feature-flags/:id')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a feature flag by ID' })
  @ApiResponse({ status: 200, type: TenantFeatureFlagEntity })
  async getFeatureFlag(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req?: any,
  ): Promise<TenantFeatureFlagEntity> {
    return this.service.getFeatureFlag(id, tenantId, req.user.organizationId);
  }

  @Put('tenants/:tenantId/feature-flags/:id')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Update a feature flag' })
  @ApiResponse({ status: 200, type: TenantFeatureFlagEntity })
  async updateFeatureFlag(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: Partial<TenantFeatureFlagEntity>,
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<TenantFeatureFlagEntity> {
    return this.service.updateFeatureFlag(id, tenantId, req.user.organizationId, data, user.id);
  }

  @Delete('tenants/:tenantId/feature-flags/:id')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Delete a feature flag' })
  @ApiResponse({ status: 204 })
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteFeatureFlag(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req?: any,
  ): Promise<void> {
    return this.service.deleteFeatureFlag(id, tenantId, req.user.organizationId);
  }

  @Post('tenants/:tenantId/feature-flags/evaluate')
  @Roles('admin', 'owner', 'manager', 'member')
  @ApiOperation({ summary: 'Evaluate a feature flag' })
  @ApiResponse({ status: 200 })
  async evaluateFeatureFlag(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Body() data: {
      key: string;
      userId?: string;
      userEmail?: string;
      userRoles?: string[];
      customAttributes?: Record<string, any>;
    },
    @Request() req?: any,
  ) {
    return this.service.evaluateFeatureFlag(tenantId, data.key, data);
  }

  // ==================== TENANT USERS ====================

  @Post('tenants/:tenantId/users/invite')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Invite a user to tenant' })
  @ApiResponse({ status: 201, type: TenantUserEntity })
  async inviteUser(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Body() data: {
      email: string;
      firstName?: string;
      lastName?: string;
      roles?: string[];
      permissions?: Record<string, any>;
    },
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<TenantUserEntity> {
    return this.service.inviteUser(tenantId, req.user.organizationId, data, user.id);
  }

  @Get('tenants/:tenantId/users')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'List tenant users' })
  @ApiResponse({ status: 200, type: [TenantUserEntity] })
  async getTenantUsers(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Request() req?: any,
  ): Promise<TenantUserEntity[]> {
    return this.service.getTenantUsers(tenantId, req.user.organizationId);
  }

  @Put('tenants/:tenantId/users/:userId')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Update a tenant user' })
  @ApiResponse({ status: 200, type: TenantUserEntity })
  async updateTenantUser(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() data: Partial<TenantUserEntity>,
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<TenantUserEntity> {
    return this.service.updateTenantUser(tenantId, userId, req.user.organizationId, data, user.id);
  }

  @Delete('tenants/:tenantId/users/:userId')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Remove a tenant user' })
  @ApiResponse({ status: 204 })
  @HttpCode(HttpStatus.NO_CONTENT)
  async removeTenantUser(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Request() req?: any,
  ): Promise<void> {
    return this.service.removeTenantUser(tenantId, userId, req.user.organizationId);
  }

  // ==================== CUSTOM PAGES ====================

  @Post('tenants/:tenantId/pages')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Create a custom page' })
  @ApiResponse({ status: 201, type: CustomPageEntity })
  async createCustomPage(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Body() data: {
      name: string;
      slug: string;
      description?: string;
      content: Record<string, any>;
      seo?: Record<string, any>;
    },
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<CustomPageEntity> {
    return this.service.createCustomPage(tenantId, req.user.organizationId, data, user.id);
  }

  @Get('tenants/:tenantId/pages')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'List custom pages' })
  @ApiResponse({ status: 200, type: [CustomPageEntity] })
  async getCustomPages(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Request() req?: any,
  ): Promise<CustomPageEntity[]> {
    return this.service.getCustomPages(tenantId, req.user.organizationId);
  }

  @Get('tenants/:tenantId/pages/:id')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a custom page by ID' })
  @ApiResponse({ status: 200, type: CustomPageEntity })
  async getCustomPage(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req?: any,
  ): Promise<CustomPageEntity> {
    return this.service.getCustomPage(id, tenantId, req.user.organizationId);
  }

  @Get('tenants/:tenantId/pages/slug/:slug')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a custom page by slug' })
  @ApiResponse({ status: 200, type: CustomPageEntity })
  async getCustomPageBySlug(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('slug') slug: string,
    @Request() req?: any,
  ): Promise<CustomPageEntity | null> {
    return this.service.getCustomPageBySlug(slug, tenantId);
  }

  @Put('tenants/:tenantId/pages/:id')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Update a custom page' })
  @ApiResponse({ status: 200, type: CustomPageEntity })
  async updateCustomPage(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: Partial<CustomPageEntity>,
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<CustomPageEntity> {
    return this.service.updateCustomPage(id, tenantId, req.user.organizationId, data, user.id);
  }

  @Post('tenants/:tenantId/pages/:id/publish')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Publish a custom page' })
  @ApiResponse({ status: 200, type: CustomPageEntity })
  async publishCustomPage(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req?: any,
  ): Promise<CustomPageEntity> {
    return this.service.publishCustomPage(id, tenantId, req.user.organizationId);
  }

  @Post('tenants/:tenantId/pages/:id/unpublish')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Unpublish a custom page' })
  @ApiResponse({ status: 200, type: CustomPageEntity })
  async unpublishCustomPage(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req?: any,
  ): Promise<CustomPageEntity> {
    return this.service.unpublishCustomPage(id, tenantId, req.user.organizationId);
  }

  @Delete('tenants/:tenantId/pages/:id')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Delete a custom page' })
  @ApiResponse({ status: 204 })
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteCustomPage(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req?: any,
  ): Promise<void> {
    return this.service.deleteCustomPage(id, tenantId, req.user.organizationId);
  }

  // ==================== WEBHOOKS ====================

  @Post('tenants/:tenantId/webhooks')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Create a webhook' })
  @ApiResponse({ status: 201, type: WebhookEntity })
  async createWebhook(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Body() data: {
      name: string;
      url: string;
      events: string[];
      headers?: Record<string, any>;
      maxRetries?: number;
      secret?: string;
      filter?: Record<string, any>;
    },
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<WebhookEntity> {
    return this.service.createWebhook(tenantId, req.user.organizationId, data, user.id);
  }

  @Get('tenants/:tenantId/webhooks')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'List webhooks' })
  @ApiResponse({ status: 200, type: [WebhookEntity] })
  async getWebhooks(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Request() req?: any,
  ): Promise<WebhookEntity[]> {
    return this.service.getWebhooks(tenantId, req.user.organizationId);
  }

  @Post('tenants/:tenantId/webhooks/trigger')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Trigger webhooks for an event' })
  @ApiResponse({ status: 200 })
  async triggerWebhook(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Body() data: { event: string; payload: Record<string, any> },
    @Request() req?: any,
  ): Promise<void> {
    return this.service.triggerWebhook(tenantId, data.event, data.payload);
  }

  // ==================== ANALYTICS ====================

  @Post('tenants/:tenantId/analytics')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Track analytics' })
  @ApiResponse({ status: 201, type: TenantAnalyticsEntity })
  async trackAnalytics(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Body() data: {
      date: Date;
      pageViews?: number;
      uniqueVisitors?: number;
      sessions?: number;
      avgSessionDuration?: number;
      bounceRate?: number;
      apiRequests?: number;
      apiErrors?: number;
      activeUsers?: number;
      newUsers?: number;
      storageUsedBytes?: number;
      bandwidthUsedBytes?: number;
      topPages?: Record<string, number>;
      topReferrers?: Record<string, number>;
      devices?: Record<string, number>;
      browsers?: Record<string, number>;
      countries?: Record<string, number>;
    },
    @Request() req?: any,
  ): Promise<TenantAnalyticsEntity> {
    return this.service.trackAnalytics(tenantId, data);
  }

  @Get('tenants/:tenantId/analytics')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'Get analytics' })
  @ApiResponse({ status: 200, type: [TenantAnalyticsEntity] })
  @ApiQuery({ name: 'startDate', required: true })
  @ApiQuery({ name: 'endDate', required: true })
  async getAnalytics(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
    @Request() req?: any,
  ): Promise<TenantAnalyticsEntity[]> {
    return this.service.getAnalytics(tenantId, req.user.organizationId, new Date(startDate), new Date(endDate));
  }

  // ==================== BILLING ====================

  @Post('billing-plans')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Create a billing plan' })
  @ApiResponse({ status: 201, type: BillingPlanEntity })
  async createBillingPlan(
    @Body() data: {
      name: string;
      description?: string;
      priceMonthly: number;
      priceYearly: number;
      features?: Record<string, any>;
      limits?: Record<string, any>;
      isPopular?: boolean;
      sortOrder?: number;
    },
    @Request() req?: any,
  ): Promise<BillingPlanEntity> {
    return this.service.createBillingPlan(req.user.organizationId, data);
  }

  @Get('billing-plans')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'List billing plans' })
  @ApiResponse({ status: 200, type: [BillingPlanEntity] })
  async getBillingPlans(
    @Request() req?: any,
  ): Promise<BillingPlanEntity[]> {
    return this.service.getBillingPlans(req.user.organizationId);
  }

  @Post('tenants/:tenantId/subscriptions')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Create a subscription for tenant' })
  @ApiResponse({ status: 201, type: TenantSubscriptionEntity })
  async createSubscription(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Body() data: {
      planId: string;
      billingInterval?: BillingInterval;
      trialDays?: number;
    },
    @Request() req?: any,
  ): Promise<TenantSubscriptionEntity> {
    return this.service.createSubscription(tenantId, req.user.organizationId, data);
  }
}