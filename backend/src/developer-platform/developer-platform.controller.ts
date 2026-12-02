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
  Request,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { UserRole } from '../iam/entities/user.entity';

import { DeveloperPlatformService } from './developer-platform.service';
import {
  ApiProduct,
  ApiProductStatus,
  ApiSubscription,
  ApiSubscriptionStatus,
  ApiKey,
  ApiUsageLog,
  ApiDocumentation,
  DeveloperApplication,
  SandboxEnvironment,
  WebhookEndpoint,
  ApiAnalytics,
} from './entities';

@ApiTags('Developer Platform')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/developer-platform')
export class DeveloperPlatformController {
  constructor(private readonly dpService: DeveloperPlatformService) {}

  // ==================== API PRODUCT ENDPOINTS ====================

  @Post('api-products')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Create an API product' })
  @ApiResponse({ status: 201, type: ApiProduct })
  async createApiProduct(
    @Request() req: any,
    @Body()
    data: {
      name: string;
      description?: string;
      version?: string;
      visibility?: 'private' | 'public' | 'partner';
      apis: Array<{
        path: string;
        method: string;
        summary: string;
        description?: string;
        parameters?: Record<string, any>;
        responses?: Record<string, any>;
        security?: string[];
        tags?: string[];
      }>;
      authentication?: Record<string, any>;
      rateLimits?: Record<string, any>;
      quotas?: Record<string, any>;
      termsOfService?: Record<string, any>;
      metadata?: Record<string, any>;
    },
  ): Promise<ApiProduct> {
    return this.dpService.createApiProduct(req.user.organization_id, req.user.sub, data);
  }

  @Get('api-products')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER, UserRole.VIEWER)
  @ApiOperation({ summary: 'List API products' })
  @ApiResponse({ status: 200, description: 'Paginated API products' })
  @ApiQuery({ name: 'status', enum: ApiProductStatus, required: false })
  @ApiQuery({ name: 'visibility', required: false })
  @ApiQuery({ name: 'limit', type: Number, required: false })
  @ApiQuery({ name: 'offset', type: Number, required: false })
  async getApiProducts(
    @Request() req: any,
    @Query() query: {
      status?: ApiProductStatus;
      visibility?: string;
      limit?: number;
      offset?: number;
    },
  ): Promise<{ data: ApiProduct[]; total: number }> {
    return this.dpService.getApiProducts(req.user.organization_id, query);
  }

  @Get('api-products/:id')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER, UserRole.VIEWER)
  @ApiOperation({ summary: 'Get API product by ID' })
  @ApiResponse({ status: 200, type: ApiProduct })
  async getApiProduct(@Request() req: any, @Param('id') id: string): Promise<ApiProduct> {
    return this.dpService.getApiProductById(req.user.organization_id, id);
  }

  @Post('api-products/:id/publish')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN)
  @ApiOperation({ summary: 'Publish API product' })
  @ApiResponse({ status: 200, type: ApiProduct })
  async publishApiProduct(@Request() req: any, @Param('id') id: string): Promise<ApiProduct> {
    return this.dpService.publishApiProduct(req.user.organization_id, id, req.user.sub);
  }

  @Post('api-products/:id/deprecate')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN)
  @ApiOperation({ summary: 'Deprecate API product' })
  @ApiResponse({ status: 200, type: ApiProduct })
  async deprecateApiProduct(@Request() req: any, @Param('id') id: string): Promise<ApiProduct> {
    return this.dpService.deprecateApiProduct(req.user.organization_id, id, req.user.sub);
  }

  // ==================== SUBSCRIPTION ENDPOINTS ====================

  @Post('subscriptions')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER, UserRole.VIEWER)
  @ApiOperation({ summary: 'Subscribe to an API product' })
  @ApiResponse({ status: 201, type: ApiSubscription })
  async subscribeToApiProduct(
    @Request() req: any,
    @Body() data: { apiProductId: string; scopes?: string[] },
  ): Promise<ApiSubscription> {
    return this.dpService.subscribeToApiProduct(req.user.organization_id, req.user.sub, data);
  }

  @Put('subscriptions/:id/approve')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN)
  @ApiOperation({ summary: 'Approve or reject subscription' })
  @ApiResponse({ status: 200, type: ApiSubscription })
  async approveSubscription(
    @Request() req: any,
    @Param('id') id: string,
    @Body() data: { approved: boolean; scopes?: string[]; reason?: string },
  ): Promise<ApiSubscription> {
    return this.dpService.approveSubscription(req.user.organization_id, id, req.user.sub, data);
  }

  @Get('subscriptions')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER, UserRole.VIEWER)
  @ApiOperation({ summary: 'List subscriptions' })
  @ApiResponse({ status: 200, description: 'Paginated subscriptions' })
  @ApiQuery({ name: 'status', enum: ApiSubscriptionStatus, required: false })
  @ApiQuery({ name: 'apiProductId', required: false })
  @ApiQuery({ name: 'subscriberId', required: false })
  @ApiQuery({ name: 'limit', type: Number, required: false })
  @ApiQuery({ name: 'offset', type: Number, required: false })
  async getSubscriptions(
    @Request() req: any,
    @Query() query: {
      status?: ApiSubscriptionStatus;
      apiProductId?: string;
      subscriberId?: string;
      limit?: number;
      offset?: number;
    },
  ): Promise<{ data: ApiSubscription[]; total: number }> {
    return this.dpService.getSubscriptions(req.user.organization_id, query);
  }

  // ==================== API KEY ENDPOINTS ====================

  @Post('subscriptions/:subscriptionId/keys')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Create API key for subscription' })
  @ApiResponse({ status: 201, type: ApiKey })
  async createApiKey(
    @Request() req: any,
    @Param('subscriptionId') subscriptionId: string,
    @Body() data: { name: string; scopes?: string[]; rateLimits?: Record<string, any>; expiresAt?: string },
  ): Promise<ApiKey & { key?: string }> {
    return this.dpService.createApiKey(req.user.organization_id, subscriptionId, req.user.sub, {
      ...data,
      expiresAt: data.expiresAt ? new Date(data.expiresAt) : undefined,
    });
  }

  @Delete('keys/:id')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Revoke API key' })
  @ApiResponse({ status: 200, type: ApiKey })
  async revokeApiKey(
    @Request() req: any,
    @Param('id') id: string,
    @Body() data: { reason?: string },
  ): Promise<ApiKey> {
    return this.dpService.revokeApiKey(req.user.organization_id, id, req.user.sub, data.reason);
  }

  @Get('subscriptions/:subscriptionId/keys')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER, UserRole.VIEWER)
  @ApiOperation({ summary: 'List API keys for subscription' })
  @ApiResponse({ status: 200, type: [ApiKey] })
  async getApiKeys(
    @Request() req: any,
    @Param('subscriptionId') subscriptionId: string,
  ): Promise<ApiKey[]> {
    return this.dpService.getApiKeys(req.user.organization_id, subscriptionId);
  }

  // ==================== USAGE LOGS ====================

  @Get('usage-logs')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER, UserRole.VIEWER)
  @ApiOperation({ summary: 'Get API usage logs' })
  @ApiResponse({ status: 200, description: 'Paginated usage logs' })
  @ApiQuery({ name: 'apiKeyId', required: false })
  @ApiQuery({ name: 'apiProductId', required: false })
  @ApiQuery({ name: 'fromDate', required: false })
  @ApiQuery({ name: 'toDate', required: false })
  @ApiQuery({ name: 'limit', type: Number, required: false })
  @ApiQuery({ name: 'offset', type: Number, required: false })
  async getUsageLogs(
    @Request() req: any,
    @Query() query: {
      apiKeyId?: string;
      apiProductId?: string;
      fromDate?: string;
      toDate?: string;
      limit?: number;
      offset?: number;
    },
  ): Promise<{ data: ApiUsageLog[]; total: number }> {
    return this.dpService.getUsageLogs(req.user.organization_id, {
      ...query,
      fromDate: query.fromDate ? new Date(query.fromDate) : undefined,
      toDate: query.toDate ? new Date(query.toDate) : undefined,
    });
  }

  // ==================== DOCUMENTATION ====================

  @Post('api-products/:productId/documentation')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Create API documentation' })
  @ApiResponse({ status: 201, type: ApiDocumentation })
  async createDocumentation(
    @Request() req: any,
    @Param('productId') productId: string,
    @Body()
    data: {
      type: ApiDocumentation['type'];
      title: string;
      content?: string;
      filePath?: string;
      version?: number;
      isPublished?: boolean;
    },
  ): Promise<ApiDocumentation> {
    return this.dpService.createDocumentation(req.user.organization_id, productId, req.user.sub, data);
  }

  @Get('api-products/:productId/documentation')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER, UserRole.VIEWER)
  @ApiOperation({ summary: 'Get API documentation' })
  @ApiResponse({ status: 200, type: [ApiDocumentation] })
  async getDocumentation(@Param('productId') productId: string): Promise<ApiDocumentation[]> {
    return this.dpService.getDocumentation(productId);
  }

  // ==================== DEVELOPER APPLICATIONS ====================

  @Post('applications')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER, UserRole.VIEWER)
  @ApiOperation({ summary: 'Create developer application' })
  @ApiResponse({ status: 201, type: DeveloperApplication })
  async createApplication(
    @Request() req: any,
    @Body()
    data: {
      name: string;
      description?: string;
      website?: string;
      logoUrl?: string;
      redirectUris?: string[];
      scopes?: string[];
    },
  ): Promise<DeveloperApplication & { client_credentials?: { client_id: string; client_secret: string } }> {
    return this.dpService.createDeveloperApplication(req.user.organization_id, req.user.sub, data);
  }

  @Get('applications')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER, UserRole.VIEWER)
  @ApiOperation({ summary: 'List developer applications' })
  @ApiResponse({ status: 200, type: [DeveloperApplication] })
  async getApplications(@Request() req: any): Promise<DeveloperApplication[]> {
    return this.dpService.getDeveloperApplications(req.user.organization_id, req.user.sub);
  }

  // ==================== SANDBOX ENVIRONMENTS ====================

  @Post('sandboxes')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER, UserRole.VIEWER)
  @ApiOperation({ summary: 'Create sandbox environment' })
  @ApiResponse({ status: 201, type: SandboxEnvironment })
  async createSandbox(
    @Request() req: any,
    @Body()
    data: {
      name: string;
      description?: string;
      config?: Record<string, any>;
      expiresAt?: string;
    },
  ): Promise<SandboxEnvironment> {
    return this.dpService.createSandboxEnvironment(req.user.organization_id, req.user.sub, {
      ...data,
      expiresAt: data.expiresAt ? new Date(data.expiresAt) : undefined,
    });
  }

  @Get('sandboxes')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER, UserRole.VIEWER)
  @ApiOperation({ summary: 'List sandbox environments' })
  @ApiResponse({ status: 200, type: [SandboxEnvironment] })
  async getSandboxes(@Request() req: any): Promise<SandboxEnvironment[]> {
    return this.dpService.getSandboxEnvironments(req.user.organization_id, req.user.sub);
  }

  // ==================== WEBHOOKS ====================

  @Post('webhooks')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Create webhook endpoint' })
  @ApiResponse({ status: 201, type: WebhookEndpoint })
  async createWebhook(
    @Request() req: any,
    @Body()
    data: {
      subscriberId?: string;
      url: string;
      events: string[];
      headers?: Record<string, string>;
      secret?: string;
      filter?: Record<string, any>;
    },
  ): Promise<WebhookEndpoint> {
    return this.dpService.createWebhookEndpoint(req.user.organization_id, data);
  }

  @Post('webhooks/trigger')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Trigger webhook event' })
  async triggerWebhook(
    @Request() req: any,
    @Body() data: { eventType: string; payload: Record<string, any>; filters?: Record<string, any> },
  ): Promise<void> {
    return this.dpService.triggerWebhook(req.user.organization_id, data.eventType, data.payload, data.filters);
  }

  // ==================== ANALYTICS ====================

  @Get('analytics')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER, UserRole.VIEWER)
  @ApiOperation({ summary: 'Get API analytics' })
  @ApiResponse({ status: 200, type: [ApiAnalytics] })
  @ApiQuery({ name: 'apiProductId', required: false })
  @ApiQuery({ name: 'fromDate', required: false })
  @ApiQuery({ name: 'toDate', required: false })
  async getAnalytics(
    @Request() req: any,
    @Query() query: { apiProductId?: string; fromDate?: string; toDate?: string },
  ): Promise<ApiAnalytics[]> {
    return this.dpService.getAnalytics(req.user.organization_id, {
      ...query,
      fromDate: query.fromDate ? new Date(query.fromDate) : undefined,
      toDate: query.toDate ? new Date(query.toDate) : undefined,
    });
  }
}
