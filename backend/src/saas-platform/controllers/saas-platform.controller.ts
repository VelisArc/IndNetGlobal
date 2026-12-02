import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { SaaSPlatformService } from '../services/saas-platform.service';
import { CreateSaaSTenantDto, CreateSaaSPlanDto, CreateSaaSSubscriptionDto, RecordUsageDto, CreateSaaSFeatureFlagDto, CreateSaaSWebhookDto, CreateSaaSApiKeyDto, EvaluateFeatureFlagDto, GenerateInvoiceDto } from '../dto/create-saas.dto';
import { CurrentUser } from '../../auth/current-user.decorator';
import { OrganizationContext } from '../../iam/decorators/organization-context.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { User } from '../../iam/entities/user.entity';

@ApiTags('SaaS Platform')
@ApiBearerAuth()
@Controller(['api/v1/saas-platform', 'api/v1/private/saas-platform', 'saas-platform'])
@UseGuards(JwtAuthGuard)
export class SaaSPlatformController {
  constructor(private readonly saasPlatformService: SaaSPlatformService) {}

  // ==================== Tenants ====================

  @Post('tenants')
  @ApiOperation({ summary: 'Create a new SaaS tenant' })
  @ApiResponse({ status: 201, description: 'Tenant created successfully' })
  async createTenant(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: User,
    @Body() createTenantDto: CreateSaaSTenantDto,
  ) {
    return this.saasPlatformService.createTenant(organizationId, user.id, createTenantDto);
  }

  @Get('tenants')
  @ApiOperation({ summary: 'List SaaS tenants' })
  @ApiResponse({ status: 200, description: 'List of tenants' })
  async findTenants(
    @OrganizationContext() organizationId: string,
    @Query('status') status?: string,
    @Query('tier') tier?: string,
    @Query('search') search?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.saasPlatformService.findTenants(organizationId, {
      status: status as any,
      tier: tier as any,
      search,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('tenants/:tenantId')
  @ApiOperation({ summary: 'Get tenant by ID' })
  @ApiResponse({ status: 200, description: 'Tenant details' })
  async findTenantById(
    @Param('tenantId') tenantId: string,
  ) {
    return this.saasPlatformService.findTenantById(tenantId);
  }

  @Get('tenants/by-domain/:domain')
  @ApiOperation({ summary: 'Get tenant by domain' })
  @ApiResponse({ status: 200, description: 'Tenant details' })
  async findTenantByDomain(
    @Param('domain') domain: string,
  ) {
    return this.saasPlatformService.findTenantByDomain(domain);
  }

  @Get('tenants/by-subdomain/:subdomain')
  @ApiOperation({ summary: 'Get tenant by subdomain' })
  @ApiResponse({ status: 200, description: 'Tenant details' })
  async findTenantBySubdomain(
    @Param('subdomain') subdomain: string,
  ) {
    return this.saasPlatformService.findTenantBySubdomain(subdomain);
  }

  @Put('tenants/:tenantId')
  @ApiOperation({ summary: 'Update tenant' })
  @ApiResponse({ status: 200, description: 'Tenant updated successfully' })
  async updateTenant(
    @Param('tenantId') tenantId: string,
    @Body() updateData: Partial<any>,
  ) {
    return this.saasPlatformService.updateTenant(tenantId, updateData);
  }

  @Put('tenants/:tenantId/status')
  @ApiOperation({ summary: 'Update tenant status' })
  @ApiResponse({ status: 200, description: 'Tenant status updated successfully' })
  async updateTenantStatus(
    @Param('tenantId') tenantId: string,
    @Body() body: { status: string; reason?: string },
  ) {
    return this.saasPlatformService.updateTenantStatus(tenantId, body.status as any, body.reason);
  }

  @Put('tenants/:tenantId/upgrade')
  @ApiOperation({ summary: 'Upgrade tenant tier' })
  @ApiResponse({ status: 200, description: 'Tenant upgraded successfully' })
  async upgradeTenant(
    @Param('tenantId') tenantId: string,
    @Body() body: { tier: string; customConfig?: Record<string, any> },
  ) {
    return this.saasPlatformService.upgradeTenant(tenantId, body.tier as any, body.customConfig);
  }

  @Post('tenants/:tenantId/check-limit')
  @ApiOperation({ summary: 'Check tenant limit' })
  @ApiResponse({ status: 200, description: 'Limit check result' })
  async checkLimit(
    @Param('tenantId') tenantId: string,
    @Body() body: { limitKey: string; currentUsage: number },
  ) {
    return this.saasPlatformService.checkLimit(tenantId, body.limitKey, body.currentUsage);
  }

  // ==================== Plans ====================

  @Post('plans')
  @ApiOperation({ summary: 'Create a new plan' })
  @ApiResponse({ status: 201, description: 'Plan created successfully' })
  async createPlan(
    @Body() createPlanDto: CreateSaaSPlanDto,
  ) {
    return this.saasPlatformService.createPlan(createPlanDto);
  }

  @Get('plans')
  @ApiOperation({ summary: 'List plans' })
  @ApiResponse({ status: 200, description: 'List of plans' })
  async findPlans(
    @Query('tier') tier?: string,
    @Query('isActive') isActive?: boolean,
  ) {
    return this.saasPlatformService.findPlans({ tier: tier as any, isActive });
  }

  @Get('plans/:planId')
  @ApiOperation({ summary: 'Get plan by ID' })
  @ApiResponse({ status: 200, description: 'Plan details' })
  async findPlanById(
    @Param('planId') planId: string,
  ) {
    return this.saasPlatformService.findPlanById(planId);
  }

  @Put('plans/:planId')
  @ApiOperation({ summary: 'Update plan' })
  @ApiResponse({ status: 200, description: 'Plan updated successfully' })
  async updatePlan(
    @Param('planId') planId: string,
    @Body() updateData: Partial<any>,
  ) {
    return this.saasPlatformService.updatePlan(planId, updateData);
  }

  // ==================== Subscriptions ====================

  @Post('tenants/:tenantId/subscriptions')
  @ApiOperation({ summary: 'Create a new subscription' })
  @ApiResponse({ status: 201, description: 'Subscription created successfully' })
  async createSubscription(
    @Param('tenantId') tenantId: string,
    @Body() createSubscriptionDto: CreateSaaSSubscriptionDto,
  ) {
    return this.saasPlatformService.createSubscription(tenantId, createSubscriptionDto);
  }

  @Get('tenants/:tenantId/subscriptions')
  @ApiOperation({ summary: 'List subscriptions for a tenant' })
  @ApiResponse({ status: 200, description: 'List of subscriptions' })
  async findSubscriptions(
    @Param('tenantId') tenantId: string,
    @Query('status') status?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.saasPlatformService.findSubscriptions(tenantId, {
      status: status as any,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('tenants/:tenantId/subscriptions/active')
  @ApiOperation({ summary: 'Get active subscription for a tenant' })
  @ApiResponse({ status: 200, description: 'Active subscription' })
  async findActiveSubscription(
    @Param('tenantId') tenantId: string,
  ) {
    return this.saasPlatformService.findActiveSubscription(tenantId);
  }

  @Post('subscriptions/:subscriptionId/cancel')
  @ApiOperation({ summary: 'Cancel subscription' })
  @ApiResponse({ status: 200, description: 'Subscription cancelled successfully' })
  async cancelSubscription(
    @Param('subscriptionId') subscriptionId: string,
    @Body() body: { cancelAtPeriodEnd?: boolean; reason?: string },
  ) {
    return this.saasPlatformService.cancelSubscription(
      subscriptionId,
      body.cancelAtPeriodEnd ?? true,
      body.reason,
    );
  }

  @Post('subscriptions/:subscriptionId/renew')
  @ApiOperation({ summary: 'Renew subscription' })
  @ApiResponse({ status: 200, description: 'Subscription renewed successfully' })
  async renewSubscription(
    @Param('subscriptionId') subscriptionId: string,
  ) {
    return this.saasPlatformService.renewSubscription(subscriptionId);
  }

  // ==================== Usage Tracking ====================

  @Post('tenants/:tenantId/usage')
  @ApiOperation({ summary: 'Record usage' })
  @ApiResponse({ status: 201, description: 'Usage recorded successfully' })
  async recordUsage(
    @Param('tenantId') tenantId: string,
    @Body() recordUsageDto: RecordUsageDto,
  ) {
    return this.saasPlatformService.recordUsage(tenantId, recordUsageDto);
  }

  @Get('tenants/:tenantId/usage/:metric')
  @ApiOperation({ summary: 'Get usage for a metric' })
  @ApiResponse({ status: 200, description: 'Usage records' })
  async getUsage(
    @Param('tenantId') tenantId: string,
    @Param('metric') metric: string,
    @Query('periodStart') periodStart: string,
    @Query('periodEnd') periodEnd: string,
  ) {
    return this.saasPlatformService.getUsage(
      tenantId,
      metric,
      new Date(periodStart),
      new Date(periodEnd),
    );
  }

  @Get('tenants/:tenantId/usage/:metric/aggregated')
  @ApiOperation({ summary: 'Get aggregated usage for a metric' })
  @ApiResponse({ status: 200, description: 'Aggregated usage' })
  async getAggregatedUsage(
    @Param('tenantId') tenantId: string,
    @Param('metric') metric: string,
    @Query('periodStart') periodStart: string,
    @Query('periodEnd') periodEnd: string,
  ) {
    return this.saasPlatformService.getAggregatedUsage(
      tenantId,
      metric,
      new Date(periodStart),
      new Date(periodEnd),
    );
  }

  @Post('tenants/:tenantId/usage/check-and-record')
  @ApiOperation({ summary: 'Check limit and record usage' })
  @ApiResponse({ status: 200, description: 'Check and record result' })
  async checkAndRecordUsage(
    @Param('tenantId') tenantId: string,
    @Body() body: { metric: string; quantity: number; dimensions?: Record<string, any> },
  ) {
    return this.saasPlatformService.checkAndRecordUsage(
      tenantId,
      body.metric,
      body.quantity,
      body.dimensions,
    );
  }

  // ==================== Feature Flags ====================

  @Post('tenants/:tenantId/feature-flags')
  @ApiOperation({ summary: 'Create a feature flag' })
  @ApiResponse({ status: 201, description: 'Feature flag created successfully' })
  async createFeatureFlag(
    @Param('tenantId') tenantId: string,
    @Body() createFeatureFlagDto: CreateSaaSFeatureFlagDto,
  ) {
    return this.saasPlatformService.createFeatureFlag(tenantId, createFeatureFlagDto);
  }

  @Get('tenants/:tenantId/feature-flags')
  @ApiOperation({ summary: 'List feature flags for a tenant' })
  @ApiResponse({ status: 200, description: 'List of feature flags' })
  async findFeatureFlags(
    @Param('tenantId') tenantId: string,
  ) {
    return this.saasPlatformService.findFeatureFlags(tenantId);
  }

  @Get('tenants/:tenantId/feature-flags/:flagKey')
  @ApiOperation({ summary: 'Get feature flag by key' })
  @ApiResponse({ status: 200, description: 'Feature flag details' })
  async getFeatureFlag(
    @Param('tenantId') tenantId: string,
    @Param('flagKey') flagKey: string,
  ) {
    return this.saasPlatformService.getFeatureFlag(tenantId, flagKey);
  }

  @Post('tenants/:tenantId/feature-flags/:flagKey/evaluate')
  @ApiOperation({ summary: 'Evaluate feature flag' })
  @ApiResponse({ status: 200, description: 'Evaluation result' })
  async evaluateFeatureFlag(
    @Param('tenantId') tenantId: string,
    @Param('flagKey') flagKey: string,
    @Body() evaluateDto: EvaluateFeatureFlagDto,
  ) {
    return this.saasPlatformService.evaluateFeatureFlag(tenantId, flagKey, evaluateDto.context);
  }

  @Put('tenants/:tenantId/feature-flags/:flagKey')
  @ApiOperation({ summary: 'Update feature flag' })
  @ApiResponse({ status: 200, description: 'Feature flag updated successfully' })
  async updateFeatureFlag(
    @Param('tenantId') tenantId: string,
    @Param('flagKey') flagKey: string,
    @Body() updateData: Partial<any>,
  ) {
    return this.saasPlatformService.updateFeatureFlag(tenantId, flagKey, updateData);
  }

  // ==================== Webhooks ====================

  @Post('webhooks')
  @ApiOperation({ summary: 'Create a webhook' })
  @ApiResponse({ status: 201, description: 'Webhook created successfully' })
  async createWebhook(
    @OrganizationContext() organizationId: string,
    @Body() createWebhookDto: CreateSaaSWebhookDto,
  ) {
    return this.saasPlatformService.createWebhook(organizationId, createWebhookDto);
  }

  @Get('webhooks')
  @ApiOperation({ summary: 'List webhooks' })
  @ApiResponse({ status: 200, description: 'List of webhooks' })
  async findWebhooks(
    @OrganizationContext() organizationId: string,
  ) {
    return this.saasPlatformService.findWebhooks(organizationId);
  }

  @Post('webhooks/:webhookId/deliver')
  @ApiOperation({ summary: 'Deliver webhook' })
  @ApiResponse({ status: 201, description: 'Webhook delivery created' })
  async deliverWebhook(
    @Param('webhookId') webhookId: string,
    @Body() body: { event: string; payload: Record<string, any> },
  ) {
    return this.saasPlatformService.deliverWebhook(webhookId, body.event, body.payload);
  }

  @Post('webhook-deliveries/:deliveryId/retry')
  @ApiOperation({ summary: 'Retry webhook delivery' })
  @ApiResponse({ status: 200, description: 'Delivery retried' })
  async retryWebhookDelivery(
    @Param('deliveryId') deliveryId: string,
  ) {
    return this.saasPlatformService.retryWebhookDelivery(deliveryId);
  }

  // ==================== API Keys ====================

  @Post('tenants/:tenantId/api-keys')
  @ApiOperation({ summary: 'Create an API key' })
  @ApiResponse({ status: 201, description: 'API key created successfully' })
  async createApiKey(
    @Param('tenantId') tenantId: string,
    @Body() createApiKeyDto: CreateSaaSApiKeyDto,
  ) {
    return this.saasPlatformService.createApiKey(tenantId, createApiKeyDto);
  }

  @Get('tenants/:tenantId/api-keys')
  @ApiOperation({ summary: 'List API keys for a tenant' })
  @ApiResponse({ status: 200, description: 'List of API keys' })
  async findApiKeys(
    @Param('tenantId') tenantId: string,
  ) {
    return this.saasPlatformService.findApiKeys(tenantId);
  }

  @Delete('tenants/:tenantId/api-keys/:apiKeyId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Revoke API key' })
  @ApiResponse({ status: 204, description: 'API key revoked successfully' })
  async revokeApiKey(
    @Param('tenantId') tenantId: string,
    @Param('apiKeyId') apiKeyId: string,
  ) {
    return this.saasPlatformService.revokeApiKey(tenantId, apiKeyId);
  }

  // ==================== Invoices ====================

  @Post('tenants/:tenantId/invoices/generate')
  @ApiOperation({ summary: 'Generate invoice' })
  @ApiResponse({ status: 201, description: 'Invoice generated successfully' })
  async generateInvoice(
    @Param('tenantId') tenantId: string,
    @Body() generateInvoiceDto: GenerateInvoiceDto,
  ) {
    return this.saasPlatformService.generateInvoice(
      tenantId,
      generateInvoiceDto.subscriptionId,
      generateInvoiceDto.periodStart,
      generateInvoiceDto.periodEnd,
    );
  }

  @Get('tenants/:tenantId/invoices')
  @ApiOperation({ summary: 'List invoices for a tenant' })
  @ApiResponse({ status: 200, description: 'List of invoices' })
  async findInvoices(
    @Param('tenantId') tenantId: string,
    @Query('status') status?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.saasPlatformService.findInvoices(tenantId, {
      status,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }
}