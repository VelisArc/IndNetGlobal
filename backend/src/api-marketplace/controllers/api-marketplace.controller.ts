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
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { CurrentOrganization } from '../../auth/decorators/current-organization.decorator';

import { ApiMarketplaceService } from '../services/api-marketplace.service';
import {
  ApiProductEntity,
  ApiProductStatus,
  ApiProductVisibility,
  MonetizationModel,
  ApiVersionStatus,
} from '../entities/api-marketplace.entity';
import {
  ApiDeveloperEntity,
  DeveloperStatus,
} from '../entities/api-marketplace.entity';
import {
  ApiApplicationEntity,
  ApplicationStatus,
} from '../entities/api-marketplace.entity';
import {
  ApiKeyEntity,
} from '../entities/api-marketplace.entity';
import {
  ApiSubscriptionEntity,
  SubscriptionStatus,
} from '../entities/api-marketplace.entity';
import {
  ApiMarketplaceCategoryEntity,
} from '../entities/api-marketplace.entity';
import {
  ApiReviewEntity,
} from '../entities/api-marketplace.entity';
import { User } from '../../iam/entities/user.entity';

@ApiTags('API Marketplace')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('api/v1/api-marketplace')
export class ApiMarketplaceController {
  constructor(private readonly apiMarketplaceService: ApiMarketplaceService) {}

  // ==================== PRODUCT ENDPOINTS ====================

  @Post('products')
  @ApiOperation({ summary: 'Create an API product' })
  @ApiResponse({ status: 201, description: 'Product created' })
  async createProduct(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() body: {
      key: string;
      name: string;
      description?: string;
      longDescription?: string;
      visibility?: ApiProductVisibility;
      monetizationModel?: MonetizationModel;
      categories?: string[];
      tags?: string[];
      pricing?: any;
      technicalSpecs?: any;
      sla?: any;
      governance?: any;
      metadata?: Record<string, any>;
    },
  ): Promise<ApiProductEntity> {
    return this.apiMarketplaceService.createProduct(organizationId, user.id, body);
  }

  @Get('products')
  @ApiOperation({ summary: 'List API products' })
  @ApiResponse({ status: 200, description: 'List of products' })
  async getProducts(
    @CurrentOrganization() organizationId: string,
    @Query('status') status?: ApiProductStatus,
    @Query('visibility') visibility?: ApiProductVisibility,
    @Query('search') search?: string,
    @Query('category') category?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ): Promise<{ data: ApiProductEntity[]; total: number }> {
    return this.apiMarketplaceService.getProducts(organizationId, { status, visibility, search, category, page, limit });
  }

  @Get('products/:id')
  @ApiOperation({ summary: 'Get product by ID' })
  @ApiResponse({ status: 200, description: 'Product details' })
  async getProduct(
    @CurrentOrganization() organizationId: string,
    @Param('id') productId: string,
  ): Promise<ApiProductEntity> {
    return this.apiMarketplaceService.getProduct(organizationId, productId);
  }

  @Post('products/:id/publish')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Publish a product' })
  @ApiResponse({ status: 200, description: 'Product published' })
  async publishProduct(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Param('id') productId: string,
    @Body() body: { version: string },
  ): Promise<ApiProductEntity> {
    return this.apiMarketplaceService.publishProduct(organizationId, user.id, productId, body.version);
  }

  @Post('products/:id/versions')
  @ApiOperation({ summary: 'Create a product version' })
  @ApiResponse({ status: 201, description: 'Version created' })
  async createVersion(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Param('id') productId: string,
    @Body() body: {
      version: string;
      changelog: any[];
      specification?: string;
      deprecatedEndpoints?: string[];
      migrationGuide?: string;
      releaseDate?: Date;
      deprecationDate?: Date;
      sunsetDate?: Date;
    },
  ): Promise<any> {
    return this.apiMarketplaceService.createVersion(productId, user.id, body);
  }

  // ==================== DEVELOPER ENDPOINTS ====================

  @Post('developers')
  @ApiOperation({ summary: 'Register a developer' })
  @ApiResponse({ status: 201, description: 'Developer registered' })
  async registerDeveloper(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() body: {
      email: string;
      firstName?: string;
      lastName?: string;
      companyName?: string;
      website?: string;
      bio?: string;
    },
  ): Promise<ApiDeveloperEntity> {
    return this.apiMarketplaceService.registerDeveloper(organizationId, user.id, body);
  }

  @Post('developers/:id/approve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Approve a developer' })
  @ApiResponse({ status: 200, description: 'Developer approved' })
  async approveDeveloper(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Param('id') developerId: string,
  ): Promise<ApiDeveloperEntity> {
    return this.apiMarketplaceService.approveDeveloper(organizationId, user.id, developerId);
  }

  // ==================== APPLICATION ENDPOINTS ====================

  @Post('applications')
  @ApiOperation({ summary: 'Create an application' })
  @ApiResponse({ status: 201, description: 'Application created' })
  async createApplication(
    @CurrentOrganization() organizationId: string,
    @Body() body: {
      developerId: string;
      productId: string;
      name: string;
      description?: string;
      useCase?: string;
      intendedUse?: any;
    },
  ): Promise<ApiApplicationEntity> {
    return this.apiMarketplaceService.createApplication(organizationId, body.developerId, body);
  }

  @Post('applications/:id/review')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Review an application' })
  @ApiResponse({ status: 200, description: 'Application reviewed' })
  async reviewApplication(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Param('id') applicationId: string,
    @Body() body: {
      decision: 'approved' | 'rejected' | 'request_changes';
      notes: string;
      conditions?: string[];
    },
  ): Promise<ApiApplicationEntity> {
    return this.apiMarketplaceService.reviewApplication(organizationId, user.id, applicationId, body);
  }

  // ==================== API KEY ENDPOINTS ====================

  @Post('keys')
  @ApiOperation({ summary: 'Generate an API key' })
  @ApiResponse({ status: 201, description: 'API key generated' })
  async generateApiKey(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() body: {
      developerId: string;
      name: string;
      applicationId?: string;
      scopes?: string[];
      rateLimits?: any;
      allowedIps?: string[];
      allowedReferrers?: string[];
      expiresAt?: Date;
    },
  ): Promise<{ key: string; keyEntity: ApiKeyEntity }> {
    return this.apiMarketplaceService.generateApiKey(organizationId, body.developerId, body);
  }

  @Post('keys/:id/revoke')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revoke an API key' })
  @ApiResponse({ status: 200, description: 'API key revoked' })
  async revokeApiKey(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Param('id') keyId: string,
    @Body() body: { reason?: string },
  ): Promise<ApiKeyEntity> {
    return this.apiMarketplaceService.revokeApiKey(organizationId, user.id, keyId, body.reason);
  }

  // ==================== CATEGORY & REVIEW ENDPOINTS ====================

  @Post('categories')
  @ApiOperation({ summary: 'Create a marketplace category' })
  @ApiResponse({ status: 201, description: 'Category created' })
  async createCategory(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() body: {
      key: string;
      name: string;
      description?: string;
      parentId?: string;
      iconUrl?: string;
    },
  ): Promise<ApiMarketplaceCategoryEntity> {
    return this.apiMarketplaceService.createCategory(organizationId, user.id, body);
  }

  @Post('reviews')
  @ApiOperation({ summary: 'Create a product review' })
  @ApiResponse({ status: 201, description: 'Review created' })
  async createReview(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() body: {
      productId: string;
      rating: number;
      title?: string;
      content?: string;
      pros?: string[];
      cons?: string[];
    },
  ): Promise<ApiReviewEntity> {
    return this.apiMarketplaceService.createReview(organizationId, user.id, body);
  }
}