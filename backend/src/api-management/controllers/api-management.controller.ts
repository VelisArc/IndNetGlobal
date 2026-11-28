import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Param,
  Query,
  Body,
  HttpCode,
  HttpStatus,
  ParseUUIDPipe,
  UseGuards,
  BadRequestException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiQuery, ApiParam, ApiBearerAuth } from '@nestjs/swagger';
import { ApiManagementService, ProductFilters, SubscriptionFilters, KeyFilters, UsageFilters } from '../services/api-management.service';
import * as __decoratedTypes0 from '../services/api-management.service';
import { ApiGatewayService, GatewayFilters, PolicyFilters } from '../services/api-gateway.service';
import * as __decoratedTypes1 from '../services/api-gateway.service';
import { ApiSubscriptionService } from '../services/api-subscription.service';
import { ApiAnalyticsService, AnalyticsQuery, CustomReport, RealtimeMetrics, TrendAnalysis, AnomalyDetection } from '../services/api-analytics.service';
import * as __decoratedTypes2 from '../services/api-analytics.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { Role } from '../../iam/enums/role.enum';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import type { JwtUser as ReqUser } from '../../auth/types/auth.types';
import { ApiProduct, ApiProductStatus, ApiProductVisibility, ApiProductType } from '../entities/api-product.entity';
import { ApiSubscription, ApiSubscriptionStatus, ApiSubscriptionPlan } from '../entities/api-subscription.entity';
import { ApiKey, ApiKeyStatus, ApiKeyType } from '../entities/api-key.entity';
import { ApiUsage, ApiUsageStatus } from '../entities/api-usage.entity';
import { ApiDocumentation, ApiDocumentationType, ApiDocumentationStatus } from '../entities/api-documentation.entity';
import { ApiGateway, ApiGatewayStatus, ApiGatewayType } from '../entities/api-gateway.entity';
import { ApiPolicy, ApiPolicyType, ApiPolicyPhase, ApiPolicyScope } from '../entities/api-policy.entity';
import { ApiAnalytics, ApiAnalyticsPeriod, ApiAnalyticsMetricType } from '../entities/api-analytics.entity';

const API_MANAGEMENT_ROLES = [Role.ORG_ADMIN, Role.WORKSPACE_OWNER] as const;
const API_MANAGEMENT_READ_ROLES = [...API_MANAGEMENT_ROLES, Role.VIEWER] as const;

@ApiTags('api-management')
@ApiBearerAuth()
@Controller('api/v1/private/api-management')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class ApiManagementController {
  constructor(
    private readonly apiManagementService: ApiManagementService,
    private readonly apiGatewayService: ApiGatewayService,
    private readonly apiSubscriptionService: ApiSubscriptionService,
    private readonly apiAnalyticsService: ApiAnalyticsService,
  ) {}

  // ==================== Dashboard ====================

  @Get('dashboard')
  @Roles(...API_MANAGEMENT_READ_ROLES)
  @ApiOperation({ summary: 'Get API management dashboard' })
  async getDashboard(@CurrentUser() user: ReqUser) {
    return this.apiManagementService.getApiManagementDashboard(user.organization_id);
  }

  // ==================== API Product Endpoints ====================

  @Post('products')
  @Roles(...API_MANAGEMENT_ROLES)
  @ApiOperation({ summary: 'Create API product' })
  @ApiResponse({ status: 201, description: 'Product created', type: ApiProduct })
  async createApiProduct(
    @CurrentUser() user: ReqUser,
    @Body() body: {
      name: string;
      display_name?: string;
      description?: string;
      long_description?: string;
      type?: ApiProductType;
      visibility?: ApiProductVisibility;
      base_url?: string;
      servers?: ApiProduct['servers'];
      security_schemes?: ApiProduct['security_schemes'];
      tags?: ApiProduct['tags'];
      contact?: ApiProduct['contact'];
      license?: ApiProduct['license'];
      terms_of_service?: string;
      pricing?: ApiProduct['pricing'];
      rate_limits?: ApiProduct['rate_limits'];
      quotas?: ApiProduct['quotas'];
      features?: string[];
      categories?: string[];
      owner_id?: string;
      team_member_ids?: string[];
      metadata?: Record<string, any>;
    },
  ): Promise<ApiProduct> {
    return this.apiManagementService.createApiProduct(user.organization_id, body);
  }

  @Get('products')
  @Roles(...API_MANAGEMENT_READ_ROLES)
  @ApiOperation({ summary: 'List API products' })
  @ApiQuery({ name: 'status', required: false, isArray: true, enum: ApiProductStatus })
  @ApiQuery({ name: 'visibility', required: false, isArray: true, enum: ApiProductVisibility })
  @ApiQuery({ name: 'type', required: false, isArray: true, enum: ApiProductType })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listApiProducts(
    @CurrentUser() user: ReqUser,
    @Query() query: __decoratedTypes0.ProductFilters,
  ): Promise<{ items: ApiProduct[]; total: number }> {
    return this.apiManagementService.getApiProducts(user.organization_id, query);
  }

  @Get('products/:id')
  @Roles(...API_MANAGEMENT_READ_ROLES)
  @ApiOperation({ summary: 'Get API product by ID' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async getApiProduct(
    @CurrentUser() user: ReqUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ApiProduct | null> {
    return this.apiManagementService.getApiProductById(user.organization_id, id);
  }

  @Get('products/slug/:slug')
  @Roles(...API_MANAGEMENT_READ_ROLES)
  @ApiOperation({ summary: 'Get API product by slug' })
  @ApiParam({ name: 'slug' })
  async getApiProductBySlug(
    @CurrentUser() user: ReqUser,
    @Param('slug') slug: string,
  ): Promise<ApiProduct | null> {
    return this.apiManagementService.getApiProductBySlug(user.organization_id, slug);
  }

  @Put('products/:id')
  @Roles(...API_MANAGEMENT_ROLES)
  @ApiOperation({ summary: 'Update API product' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async updateApiProduct(
    @CurrentUser() user: ReqUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Partial<Pick<ApiProduct,
      'name' | 'display_name' | 'description' | 'long_description' | 'visibility' | 'base_url' |
      'servers' | 'security_schemes' | 'tags' | 'contact' | 'license' | 'terms_of_service' |
      'pricing' | 'rate_limits' | 'quotas' | 'features' | 'categories' | 'owner_id' |
      'team_member_ids' | 'metadata' | 'status'
    >>,
  ): Promise<ApiProduct> {
    return this.apiManagementService.updateApiProduct(user.organization_id, id, body);
  }

  @Delete('products/:id')
  @Roles(...API_MANAGEMENT_ROLES)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete API product' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async deleteApiProduct(
    @CurrentUser() user: ReqUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.apiManagementService.deleteApiProduct(user.organization_id, id);
  }

  @Post('products/:id/publish')
  @Roles(...API_MANAGEMENT_ROLES)
  @ApiOperation({ summary: 'Publish API product' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async publishApiProduct(
    @CurrentUser() user: ReqUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ApiProduct> {
    return this.apiManagementService.publishApiProduct(user.organization_id, id);
  }

  @Post('products/:id/deprecate')
  @Roles(...API_MANAGEMENT_ROLES)
  @ApiOperation({ summary: 'Deprecate API product' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async deprecateApiProduct(
    @CurrentUser() user: ReqUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { message?: string },
  ): Promise<ApiProduct> {
    return this.apiManagementService.deprecateApiProduct(user.organization_id, id, body.message);
  }

  // ==================== Subscription Endpoints ====================

  @Post('subscriptions')
  @Roles(...API_MANAGEMENT_ROLES)
  @ApiOperation({ summary: 'Create API subscription' })
  @ApiResponse({ status: 201, description: 'Subscription created', type: ApiSubscription })
  async createSubscription(
    @CurrentUser() user: ReqUser,
    @Body() body: {
      api_product_id: string;
      subscriber_id: string;
      subscriber_name?: string;
      subscriber_email?: string;
      plan?: ApiSubscriptionPlan;
      trial_days?: number;
      quota_limits?: Record<string, number>;
      custom_rate_limits?: Record<string, { requests: number; window_seconds: number }>;
      allowed_ips?: string[];
      blocked_ips?: string[];
      webhook_config?: ApiSubscription['webhook_config'];
      notification_preferences?: ApiSubscription['notification_preferences'];
      metadata?: Record<string, any>;
    },
  ): Promise<ApiSubscription> {
    return this.apiManagementService.createSubscription(user.organization_id, body);
  }

  @Get('subscriptions')
  @Roles(...API_MANAGEMENT_READ_ROLES)
  @ApiOperation({ summary: 'List API subscriptions' })
  @ApiQuery({ name: 'api_product_id', required: false })
  @ApiQuery({ name: 'status', required: false, isArray: true, enum: ApiSubscriptionStatus })
  @ApiQuery({ name: 'plan', required: false, isArray: true, enum: ApiSubscriptionPlan })
  @ApiQuery({ name: 'subscriber_id', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listSubscriptions(
    @CurrentUser() user: ReqUser,
    @Query() query: __decoratedTypes0.SubscriptionFilters,
  ): Promise<{ items: ApiSubscription[]; total: number }> {
    return this.apiManagementService.getSubscriptions(user.organization_id, query);
  }

  @Get('subscriptions/:id')
  @Roles(...API_MANAGEMENT_READ_ROLES)
  @ApiOperation({ summary: 'Get subscription by ID' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async getSubscription(
    @CurrentUser() user: ReqUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ApiSubscription | null> {
    return this.apiManagementService.getSubscriptionById(user.organization_id, id);
  }

  @Put('subscriptions/:id')
  @Roles(...API_MANAGEMENT_ROLES)
  @ApiOperation({ summary: 'Update subscription' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async updateSubscription(
    @CurrentUser() user: ReqUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Partial<Pick<ApiSubscription,
      'plan' | 'status' | 'quota_limits' | 'custom_rate_limits' | 'allowed_ips' | 'blocked_ips' |
      'webhook_config' | 'notification_preferences' | 'metadata'
    >>,
  ): Promise<ApiSubscription> {
    return this.apiManagementService.updateSubscription(user.organization_id, id, body);
  }

  @Post('subscriptions/:id/cancel')
  @Roles(...API_MANAGEMENT_ROLES)
  @ApiOperation({ summary: 'Cancel subscription' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async cancelSubscription(
    @CurrentUser() user: ReqUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { reason?: string },
  ): Promise<ApiSubscription> {
    return this.apiManagementService.cancelSubscription(user.organization_id, id, body.reason);
  }

  @Post('subscriptions/:id/renew')
  @Roles(...API_MANAGEMENT_ROLES)
  @ApiOperation({ summary: 'Renew subscription' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async renewSubscription(
    @CurrentUser() user: ReqUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ApiSubscription> {
    return this.apiSubscriptionService.renewSubscription(user.organization_id, id);
  }

  @Post('subscriptions/:id/change-plan')
  @Roles(...API_MANAGEMENT_ROLES)
  @ApiOperation({ summary: 'Change subscription plan' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async changePlan(
    @CurrentUser() user: ReqUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { newPlan: ApiSubscriptionPlan; prorate?: boolean },
  ) {
    return this.apiSubscriptionService.changePlan(user.organization_id, id, body.newPlan, body.prorate ?? true);
  }

  @Get('subscriptions/:id/analytics')
  @Roles(...API_MANAGEMENT_READ_ROLES)
  @ApiOperation({ summary: 'Get subscription analytics' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiQuery({ name: 'start', required: true })
  @ApiQuery({ name: 'end', required: true })
  async getSubscriptionAnalytics(
    @CurrentUser() user: ReqUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('start') start: Date,
    @Query('end') end: Date,
  ) {
    return this.apiSubscriptionService.getSubscriptionAnalytics(user.organization_id, id, { start, end });
  }

  @Get('subscriptions/:id/alerts')
  @Roles(...API_MANAGEMENT_READ_ROLES)
  @ApiOperation({ summary: 'Get subscription usage alerts' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async getSubscriptionAlerts(
    @CurrentUser() user: ReqUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.apiSubscriptionService.checkUsageAlerts(user.organization_id, id);
  }

  @Get('subscriptions/:id/recommendations')
  @Roles(...API_MANAGEMENT_READ_ROLES)
  @ApiOperation({ summary: 'Get subscription recommendations' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async getSubscriptionRecommendations(
    @CurrentUser() user: ReqUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.apiSubscriptionService.getSubscriptionRecommendations(user.organization_id, id);
  }

  @Get('subscribers/:subscriberId/subscriptions')
  @Roles(...API_MANAGEMENT_READ_ROLES)
  @ApiOperation({ summary: 'Get subscriptions for a subscriber' })
  @ApiParam({ name: 'subscriberId' })
  async getSubscriberSubscriptions(
    @CurrentUser() user: ReqUser,
    @Param('subscriberId') subscriberId: string,
  ): Promise<ApiSubscription[]> {
    return this.apiSubscriptionService.getSubscriberSubscriptions(user.organization_id, subscriberId);
  }

  // ==================== API Key Endpoints ====================

  @Post('keys')
  @Roles(...API_MANAGEMENT_ROLES)
  @ApiOperation({ summary: 'Generate API key' })
  async generateApiKey(
    @CurrentUser() user: ReqUser,
    @Body() body: {
      api_product_id: string;
      subscription_id?: string;
      name: string;
      type?: ApiKeyType;
      scopes?: string[];
      allowed_ips?: string[];
      allowed_origins?: string[];
      expires_in_days?: number;
      rate_limit_override?: { requests: number; window_seconds: number };
      quota_override?: Record<string, number>;
      metadata?: Record<string, any>;
    },
  ): Promise<{ apiKey: ApiKey; plainKey: string }> {
    return this.apiManagementService.generateApiKey(user.organization_id, body);
  }

  @Get('keys')
  @Roles(...API_MANAGEMENT_READ_ROLES)
  @ApiOperation({ summary: 'List API keys' })
  @ApiQuery({ name: 'api_product_id', required: false })
  @ApiQuery({ name: 'subscription_id', required: false })
  @ApiQuery({ name: 'status', required: false, isArray: true, enum: ApiKeyStatus })
  @ApiQuery({ name: 'type', required: false, isArray: true, enum: ApiKeyType })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listApiKeys(
    @CurrentUser() user: ReqUser,
    @Query() query: __decoratedTypes0.KeyFilters,
  ): Promise<{ items: ApiKey[]; total: number }> {
    return this.apiManagementService.getApiKeys(user.organization_id, query);
  }

  @Get('keys/:id')
  @Roles(...API_MANAGEMENT_READ_ROLES)
  @ApiOperation({ summary: 'Get API key by ID' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async getApiKey(
    @CurrentUser() user: ReqUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ApiKey | null> {
    return this.apiManagementService.getApiKeyById(user.organization_id, id);
  }

  @Post('keys/:id/revoke')
  @Roles(...API_MANAGEMENT_ROLES)
  @ApiOperation({ summary: 'Revoke API key' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async revokeApiKey(
    @CurrentUser() user: ReqUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { reason?: string },
  ): Promise<ApiKey> {
    return this.apiManagementService.revokeApiKey(user.organization_id, id, body.reason);
  }

  @Post('keys/:id/rotate')
  @Roles(...API_MANAGEMENT_ROLES)
  @ApiOperation({ summary: 'Rotate API key' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async rotateApiKey(
    @CurrentUser() user: ReqUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<{ apiKey: ApiKey; plainKey: string }> {
    return this.apiManagementService.rotateApiKey(user.organization_id, id);
  }

  // ==================== Usage Endpoints ====================

  @Get('usage')
  @Roles(...API_MANAGEMENT_READ_ROLES)
  @ApiOperation({ summary: 'List API usage' })
  @ApiQuery({ name: 'api_product_id', required: false })
  @ApiQuery({ name: 'api_subscription_id', required: false })
  @ApiQuery({ name: 'api_key_id', required: false })
  @ApiQuery({ name: 'status', required: false, isArray: true, enum: ApiUsageStatus })
  @ApiQuery({ name: 'method', required: false, isArray: true })
  @ApiQuery({ name: 'path', required: false })
  @ApiQuery({ name: 'timestamp_after', required: false })
  @ApiQuery({ name: 'timestamp_before', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listUsage(
    @CurrentUser() user: ReqUser,
    @Query() query: __decoratedTypes0.UsageFilters,
  ): Promise<{ items: ApiUsage[]; total: number }> {
    return this.apiManagementService.getUsage(user.organization_id, query);
  }

  // ==================== Documentation Endpoints ====================

  @Post('products/:productId/documentation')
  @Roles(...API_MANAGEMENT_ROLES)
  @ApiOperation({ summary: 'Create API documentation' })
  @ApiParam({ name: 'productId', format: 'uuid' })
  @ApiResponse({ status: 201, description: 'Documentation created', type: ApiDocumentation })
  async createDocumentation(
    @CurrentUser() user: ReqUser,
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() body: {
      version: string;
      type?: ApiDocumentationType;
      content: string;
      created_by?: string;
      changelog?: ApiDocumentation['changelog'];
      metadata?: Record<string, any>;
    },
  ): Promise<ApiDocumentation> {
    return this.apiManagementService.createDocumentation(user.organization_id, { ...body, api_product_id: productId });
  }

  @Get('products/:productId/documentation')
  @Roles(...API_MANAGEMENT_READ_ROLES)
  @ApiOperation({ summary: 'Get API documentation' })
  @ApiParam({ name: 'productId', format: 'uuid' })
  @ApiQuery({ name: 'version', required: false })
  async getDocumentation(
    @CurrentUser() user: ReqUser,
    @Param('productId', ParseUUIDPipe) productId: string,
    @Query('version') version?: string,
  ): Promise<ApiDocumentation | null> {
    return this.apiManagementService.getDocumentation(user.organization_id, productId, version);
  }

  @Post('documentation/:id/publish')
  @Roles(...API_MANAGEMENT_ROLES)
  @ApiOperation({ summary: 'Publish documentation' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async publishDocumentation(
    @CurrentUser() user: ReqUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ApiDocumentation> {
    return this.apiManagementService.publishDocumentation(user.organization_id, id);
  }

  // ==================== Gateway Endpoints ====================

  @Post('gateways')
  @Roles(...API_MANAGEMENT_ROLES)
  @ApiOperation({ summary: 'Create API gateway' })
  @ApiResponse({ status: 201, description: 'Gateway created', type: ApiGateway })
  async createGateway(
    @CurrentUser() user: ReqUser,
    @Body() body: {
      name: string;
      description?: string;
      host: string;
      port?: string;
      tls_enabled?: boolean;
      tls_config?: ApiGateway['tls_config'];
      type?: ApiGatewayType;
      cors_config?: ApiGateway['cors_config'];
      rate_limiting?: ApiGateway['rate_limiting'];
      authentication?: ApiGateway['authentication'];
      request_transformations?: ApiGateway['request_transformations'];
      response_transformations?: ApiGateway['response_transformations'];
      routing_rules?: ApiGateway['routing_rules'];
      plugins?: ApiGateway['plugins'];
      observability?: ApiGateway['observability'];
      metadata?: Record<string, any>;
    },
  ): Promise<ApiGateway> {
    return this.apiGatewayService.createGateway(user.organization_id, body);
  }

  @Get('gateways')
  @Roles(...API_MANAGEMENT_READ_ROLES)
  @ApiOperation({ summary: 'List API gateways' })
  @ApiQuery({ name: 'status', required: false, isArray: true, enum: ApiGatewayStatus })
  @ApiQuery({ name: 'type', required: false, isArray: true, enum: ApiGatewayType })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listGateways(
    @CurrentUser() user: ReqUser,
    @Query() query: __decoratedTypes1.GatewayFilters,
  ): Promise<{ items: ApiGateway[]; total: number }> {
    return this.apiGatewayService.getGateways(user.organization_id, query);
  }

  @Get('gateways/:id')
  @Roles(...API_MANAGEMENT_READ_ROLES)
  @ApiOperation({ summary: 'Get gateway by ID' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async getGateway(
    @CurrentUser() user: ReqUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ApiGateway | null> {
    return this.apiGatewayService.getGatewayById(user.organization_id, id);
  }

  @Put('gateways/:id')
  @Roles(...API_MANAGEMENT_ROLES)
  @ApiOperation({ summary: 'Update gateway' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async updateGateway(
    @CurrentUser() user: ReqUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Partial<Pick<ApiGateway,
      'name' | 'description' | 'host' | 'port' | 'tls_enabled' | 'tls_config' |
      'cors_config' | 'rate_limiting' | 'authentication' | 'request_transformations' |
      'response_transformations' | 'routing_rules' | 'plugins' | 'observability' |
      'metadata' | 'status'
    >>,
  ): Promise<ApiGateway> {
    return this.apiGatewayService.updateGateway(user.organization_id, id, body);
  }

  @Delete('gateways/:id')
  @Roles(...API_MANAGEMENT_ROLES)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete gateway' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async deleteGateway(
    @CurrentUser() user: ReqUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.apiGatewayService.deleteGateway(user.organization_id, id);
  }

  @Post('gateways/:id/deploy')
  @Roles(...API_MANAGEMENT_ROLES)
  @ApiOperation({ summary: 'Deploy gateway configuration' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async deployGateway(
    @CurrentUser() user: ReqUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.apiGatewayService.deployGatewayConfiguration(id);
  }

  @Get('gateways/:id/health')
  @Roles(...API_MANAGEMENT_READ_ROLES)
  @ApiOperation({ summary: 'Get gateway health' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async getGatewayHealth(
    @CurrentUser() user: ReqUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.apiGatewayService.healthCheck(id);
  }

  @Get('gateways/:id/metrics')
  @Roles(...API_MANAGEMENT_READ_ROLES)
  @ApiOperation({ summary: 'Get gateway metrics' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async getGatewayMetrics(
    @CurrentUser() user: ReqUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.apiGatewayService.getGatewayMetrics(id);
  }

  // ==================== Policy Endpoints ====================

  @Post('policies')
  @Roles(...API_MANAGEMENT_ROLES)
  @ApiOperation({ summary: 'Create API policy' })
  @ApiResponse({ status: 201, description: 'Policy created', type: ApiPolicy })
  async createPolicy(
    @CurrentUser() user: ReqUser,
    @Body() body: {
      gateway_id?: string;
      name: string;
      description?: string;
      type: ApiPolicyType;
      phase?: ApiPolicyPhase;
      scope?: ApiPolicyScope;
      priority?: number;
      condition?: ApiPolicy['condition'];
      config: Record<string, any>;
      match?: ApiPolicy['match'];
      exclude?: ApiPolicy['exclude'];
      actions?: ApiPolicy['actions'];
      error_handling?: ApiPolicy['error_handling'];
      metadata?: Record<string, any>;
    },
  ): Promise<ApiPolicy> {
    return this.apiGatewayService.createPolicy(user.organization_id, body);
  }

  @Get('policies')
  @Roles(...API_MANAGEMENT_READ_ROLES)
  @ApiOperation({ summary: 'List API policies' })
  @ApiQuery({ name: 'gateway_id', required: false })
  @ApiQuery({ name: 'type', required: false, isArray: true, enum: ApiPolicyType })
  @ApiQuery({ name: 'phase', required: false, isArray: true, enum: ApiPolicyPhase })
  @ApiQuery({ name: 'scope', required: false, isArray: true, enum: ApiPolicyScope })
  @ApiQuery({ name: 'enabled', required: false, type: Boolean })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listPolicies(
    @CurrentUser() user: ReqUser,
    @Query() query: __decoratedTypes1.PolicyFilters,
  ): Promise<{ items: ApiPolicy[]; total: number }> {
    return this.apiGatewayService.getPolicies(user.organization_id, query);
  }

  @Get('policies/:id')
  @Roles(...API_MANAGEMENT_READ_ROLES)
  @ApiOperation({ summary: 'Get policy by ID' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async getPolicy(
    @CurrentUser() user: ReqUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ApiPolicy | null> {
    return this.apiGatewayService.getPolicyById(user.organization_id, id);
  }

  @Put('policies/:id')
  @Roles(...API_MANAGEMENT_ROLES)
  @ApiOperation({ summary: 'Update policy' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async updatePolicy(
    @CurrentUser() user: ReqUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Partial<Pick<ApiPolicy,
      'name' | 'description' | 'type' | 'phase' | 'scope' | 'priority' | 'enabled' |
      'condition' | 'config' | 'match' | 'exclude' | 'actions' | 'error_handling' | 'metadata'
    >>,
  ): Promise<ApiPolicy> {
    return this.apiGatewayService.updatePolicy(user.organization_id, id, body);
  }

  @Delete('policies/:id')
  @Roles(...API_MANAGEMENT_ROLES)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete policy' })
  @ApiParam({ name: 'id', format: 'uuid' })
  async deletePolicy(
    @CurrentUser() user: ReqUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.apiGatewayService.deletePolicy(user.organization_id, id);
  }

  @Post('gateways/:gatewayId/policies/:policyId/attach')
  @Roles(...API_MANAGEMENT_ROLES)
  @ApiOperation({ summary: 'Attach policy to gateway' })
  @ApiParam({ name: 'gatewayId', format: 'uuid' })
  @ApiParam({ name: 'policyId', format: 'uuid' })
  async attachPolicy(
    @CurrentUser() user: ReqUser,
    @Param('gatewayId', ParseUUIDPipe) gatewayId: string,
    @Param('policyId', ParseUUIDPipe) policyId: string,
  ): Promise<ApiPolicy> {
    return this.apiGatewayService.attachPolicyToGateway(gatewayId, policyId);
  }

  @Post('policies/:policyId/detach')
  @Roles(...API_MANAGEMENT_ROLES)
  @ApiOperation({ summary: 'Detach policy from gateway' })
  @ApiParam({ name: 'policyId', format: 'uuid' })
  async detachPolicy(
    @CurrentUser() user: ReqUser,
    @Param('policyId', ParseUUIDPipe) policyId: string,
  ): Promise<ApiPolicy> {
    return this.apiGatewayService.detachPolicyFromGateway(policyId);
  }

  @Put('gateways/:gatewayId/policies/reorder')
  @Roles(...API_MANAGEMENT_ROLES)
  @ApiOperation({ summary: 'Reorder policies' })
  @ApiParam({ name: 'gatewayId', format: 'uuid' })
  async reorderPolicies(
    @CurrentUser() user: ReqUser,
    @Param('gatewayId', ParseUUIDPipe) gatewayId: string,
    @Body() body: { policyIds: string[] },
  ): Promise<void> {
    return this.apiGatewayService.reorderPolicies(gatewayId, body.policyIds);
  }

  // ==================== Analytics Endpoints ====================

  @Get('analytics')
  @Roles(...API_MANAGEMENT_READ_ROLES)
  @ApiOperation({ summary: 'List stored analytics for the organization' })
  @ApiQuery({ name: 'productId', required: false })
  @ApiQuery({ name: 'metricTypes', required: false, description: 'Comma-separated metric type values' })
  @ApiQuery({ name: 'periodType', required: false, enum: ApiAnalyticsPeriod })
  @ApiQuery({ name: 'start', required: false, description: 'Inclusive period start date' })
  @ApiQuery({ name: 'end', required: false, description: 'Inclusive period end date' })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getAnalytics(
    @CurrentUser() user: ReqUser,
    @Query('productId') productId?: string,
    @Query('metricTypes') metricTypes?: string,
    @Query('periodType') periodType?: ApiAnalyticsPeriod,
    @Query('start') start?: string,
    @Query('end') end?: string,
    @Query('limit') limit?: string,
  ): Promise<ApiAnalytics[]> {
    const allowedMetricTypes = new Set(Object.values(ApiAnalyticsMetricType));
    const parsedMetricTypes = metricTypes?.split(',').map((value) => value.trim()).filter(Boolean) || [];
    if (parsedMetricTypes.some((value) => !allowedMetricTypes.has(value as ApiAnalyticsMetricType))) {
      throw new BadRequestException('metricTypes contains an unsupported metric');
    }
    if (periodType && !Object.values(ApiAnalyticsPeriod).includes(periodType)) {
      throw new BadRequestException('periodType is unsupported');
    }
    const parseDate = (value: string | undefined, field: string): Date | undefined => {
      if (!value) return undefined;
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) throw new BadRequestException(`${field} must be a valid date`);
      return date;
    };
    const numericLimit = limit === undefined ? undefined : Number(limit);
    if (numericLimit !== undefined && !Number.isFinite(numericLimit)) {
      throw new BadRequestException('limit must be a number');
    }
    return this.apiAnalyticsService.getAnalytics(user.organization_id, {
      apiProductId: productId,
      metricTypes: parsedMetricTypes as ApiAnalyticsMetricType[],
      periodType,
      periodStart: parseDate(start, 'start'),
      periodEnd: parseDate(end, 'end'),
      limit: numericLimit,
    });
  }

  @Post('analytics/calculate')
  @Roles(...API_MANAGEMENT_ROLES)
  @ApiOperation({ summary: 'Calculate analytics metrics' })
  async calculateMetrics(
    @CurrentUser() user: ReqUser,
    @Body() body: { periodType?: ApiAnalyticsPeriod },
  ): Promise<void> {
    return this.apiAnalyticsService.calculateMetrics(user.organization_id, body.periodType || ApiAnalyticsPeriod.HOUR);
  }

  @Get('analytics/realtime')
  @Roles(...API_MANAGEMENT_READ_ROLES)
  @ApiOperation({ summary: 'Get real-time metrics' })
  @ApiQuery({ name: 'productId', required: false })
  async getRealtimeMetrics(
    @CurrentUser() user: ReqUser,
    @Query('productId') productId?: string,
  ): Promise<RealtimeMetrics> {
    return this.apiAnalyticsService.getRealtimeMetrics(user.organization_id, productId);
  }

  @Get('analytics/trend')
  @Roles(...API_MANAGEMENT_READ_ROLES)
  @ApiOperation({ summary: 'Analyze metric trend' })
  @ApiQuery({ name: 'metricType', required: true, enum: ApiAnalyticsMetricType })
  @ApiQuery({ name: 'start', required: true })
  @ApiQuery({ name: 'end', required: true })
  @ApiQuery({ name: 'productId', required: false })
  async analyzeTrend(
    @CurrentUser() user: ReqUser,
    @Query('metricType') metricType: ApiAnalyticsMetricType,
    @Query('start') start: Date,
    @Query('end') end: Date,
    @Query('productId') productId?: string,
  ): Promise<TrendAnalysis> {
    return this.apiAnalyticsService.analyzeTrend(user.organization_id, metricType, { start, end }, productId);
  }

  @Get('analytics/anomalies')
  @Roles(...API_MANAGEMENT_READ_ROLES)
  @ApiOperation({ summary: 'Detect anomalies' })
  @ApiQuery({ name: 'metricType', required: true, enum: ApiAnalyticsMetricType })
  @ApiQuery({ name: 'start', required: true })
  @ApiQuery({ name: 'end', required: true })
  @ApiQuery({ name: 'productId', required: false })
  @ApiQuery({ name: 'method', required: false, enum: ['statistical', 'threshold'] })
  async detectAnomalies(
    @CurrentUser() user: ReqUser,
    @Query('metricType') metricType: ApiAnalyticsMetricType,
    @Query('start') start: Date,
    @Query('end') end: Date,
    @Query('productId') productId?: string,
    @Query('method') method?: 'statistical' | 'threshold',
  ): Promise<AnomalyDetection> {
    return this.apiAnalyticsService.detectAnomalies(user.organization_id, metricType, { start, end }, productId, method || 'statistical');
  }

  @Post('analytics/reports')
  @Roles(...API_MANAGEMENT_ROLES)
  @ApiOperation({ summary: 'Generate custom report' })
  async generateReport(
    @CurrentUser() user: ReqUser,
    @Body() body: __decoratedTypes2.CustomReport,
  ): Promise<{ content: string; filename: string; mimeType: string }> {
    return this.apiAnalyticsService.generateCustomReport(user.organization_id, body);
  }

  @Get('analytics/top-metrics')
  @Roles(...API_MANAGEMENT_READ_ROLES)
  @ApiOperation({ summary: 'Get top metrics' })
  @ApiQuery({ name: 'start', required: true })
  @ApiQuery({ name: 'end', required: true })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getTopMetrics(
    @CurrentUser() user: ReqUser,
    @Query('start') start: Date,
    @Query('end') end: Date,
    @Query('limit') limit?: number,
  ) {
    return this.apiAnalyticsService.getTopMetrics(user.organization_id, { start, end }, limit || 10);
  }
}
