import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Param,
  Body,
  Query,
  HttpCode,
  HttpStatus,
  UseGuards,
  Req,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { ApiProductService } from '../services/api-product.service';
import {
  CreateApiProductDto,
  UpdateApiProductDto,
  CreateApiVersionDto,
  CreateSubscriptionDto,
  CreateApiKeyDto,
  CreateDocumentationDto,
  CreateReviewDto,
  CreateChangelogDto,
} from '../dto/api-product.dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../auth/guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../iam/entities/user.entity';

@ApiTags('Developer Platform - API Products')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/developer-platform/api-products')
export class ApiProductController {
  constructor(private readonly apiProductService: ApiProductService) {}

  // ============================================================
  // API Product CRUD
  // ============================================================

  @Post()
  @Roles('owner', 'admin', 'developer')
  @ApiOperation({ summary: 'Create a new API product' })
  @ApiResponse({ status: 201, description: 'API product created' })
  @ApiResponse({ status: 409, description: 'API product with this name already exists' })
  async createApiProduct(
    @Body() dto: CreateApiProductDto,
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.apiProductService.createApiProduct(dto, user.id, req.organizationId);
  }

  @Get()
  @Roles('owner', 'admin', 'developer', 'viewer')
  @ApiOperation({ summary: 'List API products with filters' })
  @ApiQuery({ name: 'status', required: false, enum: ['draft', 'pending_review', 'published', 'deprecated', 'retired', 'rejected'] })
  @ApiQuery({ name: 'visibility', required: false, enum: ['private', 'organization', 'partner', 'public'] })
  @ApiQuery({ name: 'category', required: false })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'sortBy', required: false })
  @ApiQuery({ name: 'sortOrder', required: false, enum: ['ASC', 'DESC'] })
  async listApiProducts(
    @Query('status') status: string | undefined = undefined,
    @Query('visibility') visibility: string | undefined = undefined,
    @Query('category') category: string | undefined = undefined,
    @Query('search') search: string | undefined = undefined,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
    @Query('sortBy') sortBy = 'created_at',
    @Query('sortOrder') sortOrder: 'ASC' | 'DESC' = 'DESC',
    @Req() req: any,
  ) {
    return this.apiProductService.listApiProducts({
      organizationId: req.organizationId,
      status: status as any,
      visibility: visibility as any,
      category,
      search,
      page: Number(page),
      limit: Number(limit),
      sortBy,
      sortOrder,
    });
  }

  @Get('public')
  @ApiOperation({ summary: 'List public API products (no auth required)' })
  @ApiQuery({ name: 'category', required: false })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listPublicApiProducts(
    @Query('category') category: string | undefined = undefined,
    @Query('search') search: string | undefined = undefined,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    // This would query across all organizations for public APIs
    // For now, return empty - would need a separate public query
    return { items: [], total: 0 };
  }

  @Get(':id')
  @Roles('owner', 'admin', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get API product by ID' })
  @ApiResponse({ status: 200, description: 'API product found' })
  @ApiResponse({ status: 404, description: 'API product not found' })
  async getApiProduct(
    @Param('id') id: string,
    @Req() req: any,
  ) {
    return this.apiProductService.getApiProduct(req.organizationId, id, true);
  }

  @Get('slug/:slug')
  @Roles('owner', 'admin', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get API product by slug' })
  async getApiProductBySlug(
    @Param('slug') slug: string,
    @Req() req: any,
  ) {
    return this.apiProductService.getApiProductBySlug(req.organizationId, slug);
  }

  @Put(':id')
  @Roles('owner', 'admin', 'developer')
  @ApiOperation({ summary: 'Update API product' })
  async updateApiProduct(
    @Param('id') id: string,
    @Body() dto: UpdateApiProductDto,
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.apiProductService.updateApiProduct(req.organizationId, id, dto, user.id);
  }

  @Delete(':id')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete API product' })
  async deleteApiProduct(
    @Param('id') id: string,
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.apiProductService.deleteApiProduct(req.organizationId, id, user.id);
  }

  @Post(':id/publish')
  @Roles('owner', 'admin', 'developer')
  @ApiOperation({ summary: 'Publish API product' })
  async publishApiProduct(
    @Param('id') id: string,
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.apiProductService.publishApiProduct(req.organizationId, id, user.id);
  }

  @Post(':id/deprecate')
  @Roles('owner', 'admin', 'developer')
  @ApiOperation({ summary: 'Deprecate API product' })
  async deprecateApiProduct(
    @Param('id') id: string,
    @Body() dto: { deprecation_notice: string; migration_guide_url?: string },
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.apiProductService.deprecateApiProduct(req.organizationId, id, dto, user.id);
  }

  // ============================================================
  // API Version Management
  // ============================================================

  @Post(':id/versions')
  @Roles('owner', 'admin', 'developer')
  @ApiOperation({ summary: 'Create a new API version' })
  async createApiVersion(
    @Param('id') id: string,
    @Body() dto: CreateApiVersionDto,
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.apiProductService.createApiVersion(dto, user.id, req.organizationId, id);
  }

  @Get(':id/versions')
  @Roles('owner', 'admin', 'developer', 'viewer')
  @ApiOperation({ summary: 'List API versions' })
  async listApiVersions(
    @Param('id') id: string,
    @Req() req: any,
  ) {
    return this.apiProductService.listApiVersions(req.organizationId, id);
  }

  @Get(':id/versions/:versionId')
  @Roles('owner', 'admin', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get API version' })
  async getApiVersion(
    @Param('id') id: string,
    @Param('versionId') versionId: string,
    @Req() req: any,
  ) {
    return this.apiProductService.getApiVersion(req.organizationId, id, versionId);
  }

  // ============================================================
  // Subscription Management
  // ============================================================

  @Post('subscriptions')
  @Roles('owner', 'admin', 'developer')
  @ApiOperation({ summary: 'Subscribe to an API product' })
  async createSubscription(
    @Body() dto: CreateSubscriptionDto,
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.apiProductService.createSubscription(dto, user.id, req.organizationId);
  }

  @Get('subscriptions')
  @Roles('owner', 'admin', 'developer', 'viewer')
  @ApiOperation({ summary: 'List subscriptions' })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listSubscriptions(
    @Query('status') status: string | undefined = undefined,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
    @Req() req: any,
  ) {
    return this.apiProductService.listSubscriptions(req.organizationId, status, Number(page), Number(limit));
  }

  @Get('subscriptions/:id')
  @Roles('owner', 'admin', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get subscription details' })
  async getSubscription(
    @Param('id') id: string,
    @Req() req: any,
  ) {
    return this.apiProductService.getSubscription(req.organizationId, id);
  }

  @Put('subscriptions/:id/status')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Update subscription status' })
  async updateSubscriptionStatus(
    @Param('id') id: string,
    @Body() dto: { status: string },
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.apiProductService.updateSubscriptionStatus(req.organizationId, id, dto.status, user.id);
  }

  // ============================================================
  // API Key Management
  // ============================================================

  @Post('keys')
  @Roles('owner', 'admin', 'developer')
  @ApiOperation({ summary: 'Generate a new API key' })
  async generateApiKey(
    @Body() dto: CreateApiKeyDto,
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.apiProductService.generateApiKey(dto, user.id, req.organizationId);
  }

  @Get('keys')
  @Roles('owner', 'admin', 'developer', 'viewer')
  @ApiOperation({ summary: 'List API keys' })
  @ApiQuery({ name: 'apiProductId', required: false })
  @ApiQuery({ name: 'status', required: false })
  async listApiKeys(
    @Query('apiProductId') apiProductId: string | undefined = undefined,
    @Query('status') status: string | undefined = undefined,
    @Req() req: any,
  ) {
    return this.apiProductService.listApiKeys(req.organizationId, apiProductId, status);
  }

  @Delete('keys/:id')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Revoke an API key' })
  async revokeApiKey(
    @Param('id') id: string,
    @Body() dto: { reason?: string },
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.apiProductService.revokeApiKey(req.organizationId, id, user.id, dto.reason);
  }

  @Post('keys/:id/rotate')
  @Roles('owner', 'admin', 'developer')
  @ApiOperation({ summary: 'Rotate an API key' })
  async rotateApiKey(
    @Param('id') id: string,
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.apiProductService.rotateApiKey(req.organizationId, id, user.id);
  }

  // ============================================================
  // Documentation Management
  // ============================================================

  @Post('documentation')
  @Roles('owner', 'admin', 'developer', 'technical_writer')
  @ApiOperation({ summary: 'Create documentation' })
  async createDocumentation(
    @Body() dto: CreateDocumentationDto,
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.apiProductService.createDocumentation(dto, user.id, req.organizationId);
  }

  @Get(':id/documentation')
  @Roles('owner', 'admin', 'developer', 'viewer', 'technical_writer')
  @ApiOperation({ summary: 'List documentation for an API product' })
  @ApiQuery({ name: 'type', required: false })
  async listDocumentation(
    @Param('id') id: string,
    @Query('type') type: string | undefined = undefined,
    @Req() req: any,
  ) {
    return this.apiProductService.listDocumentation(req.organizationId, id, type);
  }

  @Put('documentation/:id')
  @Roles('owner', 'admin', 'developer', 'technical_writer')
  @ApiOperation({ summary: 'Update documentation' })
  async updateDocumentation(
    @Param('id') id: string,
    @Body() dto: Partial<CreateDocumentationDto>,
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.apiProductService.updateDocumentation(req.organizationId, id, dto, user.id);
  }

  @Delete('documentation/:id')
  @Roles('owner', 'admin', 'developer', 'technical_writer')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete documentation' })
  async deleteDocumentation(
    @Param('id') id: string,
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.apiProductService.deleteDocumentation(req.organizationId, id, user.id);
  }

  // ============================================================
  // Reviews & Ratings
  // ============================================================

  @Post('reviews')
  @Roles('owner', 'admin', 'developer', 'viewer')
  @ApiOperation({ summary: 'Create a review' })
  async createReview(
    @Body() dto: CreateReviewDto,
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.apiProductService.createReview(dto, user.id, req.organizationId);
  }

  @Get(':id/reviews')
  @Roles('owner', 'admin', 'developer', 'viewer')
  @ApiOperation({ summary: 'List reviews for an API product' })
  @ApiQuery({ name: 'status', required: false })
  async listReviews(
    @Param('id') id: string,
    @Query('status') status: string | undefined = undefined,
    @Req() req: any,
  ) {
    return this.apiProductService.listReviews(req.organizationId, id, status);
  }

  @Put('reviews/:reviewId/moderate')
  @Roles('owner', 'admin', 'moderator')
  @ApiOperation({ summary: 'Moderate a review' })
  async moderateReview(
    @Param('reviewId') reviewId: string,
    @Body() dto: { status: 'approved' | 'rejected' | 'flagged'; notes?: string },
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    // Need to get organizationId from review
    return this.apiProductService.moderateReview(
      req.organizationId,
      reviewId,
      dto.status,
      user.id,
      dto.notes,
    );
  }

  // ============================================================
  // Changelog
  // ============================================================

  @Post('changelog')
  @Roles('owner', 'admin', 'developer')
  @ApiOperation({ summary: 'Create changelog entry' })
  async createChangelog(
    @Body() dto: CreateChangelogDto,
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.apiProductService.createChangelog(dto, user.id, req.organizationId);
  }

  @Get(':id/changelog')
  @Roles('owner', 'admin', 'developer', 'viewer')
  @ApiOperation({ summary: 'List changelog for an API product' })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listChangelog(
    @Param('id') id: string,
    @Query('limit') limit = 50,
    @Req() req: any,
  ) {
    return this.apiProductService.listChangelog(req.organizationId, id, Number(limit));
  }

  // ============================================================
  // Analytics & Metrics
  // ============================================================

  @Get(':id/analytics')
  @Roles('owner', 'admin', 'developer', 'analyst')
  @ApiOperation({ summary: 'Get API product analytics' })
  @ApiQuery({ name: 'days', required: false, type: Number })
  async getAnalytics(
    @Param('id') id: string,
    @Query('days') days = 30,
    @Req() req: any,
  ) {
    return this.apiProductService.getApiProductAnalytics(req.organizationId, id, Number(days));
  }

  @Get('subscriptions/:id/usage')
  @Roles('owner', 'admin', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get subscription usage analytics' })
  @ApiQuery({ name: 'days', required: false, type: Number })
  async getSubscriptionUsage(
    @Param('id') id: string,
    @Query('days') days = 30,
    @Req() req: any,
  ) {
    return this.apiProductService.getSubscriptionUsage(req.organizationId, id, Number(days));
  }

  // ============================================================
  // SDK Generation
  // ============================================================

  @Post(':id/sdks/:language')
  @Roles('owner', 'admin', 'developer')
  @ApiOperation({ summary: 'Generate SDK for an API product' })
  async generateSdk(
    @Param('id') id: string,
    @Param('language') language: string,
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    const allowedLanguages = ['typescript', 'python', 'go', 'java', 'csharp', 'ruby', 'php'];
    if (!allowedLanguages.includes(language)) {
      return { error: 'Unsupported language' };
    }
    return this.apiProductService.generateSdk(req.organizationId, id, language as any, user.id);
  }
}