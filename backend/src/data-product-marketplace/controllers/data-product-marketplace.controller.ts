import {
  Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { DataProductMarketplaceService } from '../services/data-product-marketplace.service';
import {
  AddReviewDto,
  CreateDataProductDto,
  ListDataProductsDto,
  RecordQualityMetricDto,
  RecordUsageDto,
  RequestSubscriptionDto,
  UpdateDataProductDto,
  UpdateSubscriptionDto,
} from '../dto';
import { DataSubscriptionStatus } from '../entities/data-subscription.entity';
import { AuthGuard } from '../../guards/auth.guard';
import { PermissionsGuard } from '../../guards/permissions.guard';
import { RequirePermissions } from '../../guards/permissions.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../iam/entities/user.entity';

@ApiTags('Data Product Marketplace')
@ApiBearerAuth()
@Controller('api/v1/private/data-product-marketplace')
@UseGuards(AuthGuard, PermissionsGuard)
export class DataProductMarketplaceController {
  constructor(private readonly service: DataProductMarketplaceService) {}

  @Post('products')
  @RequirePermissions('data_product:write')
  @ApiOperation({ summary: 'Create a data product' })
  create(@CurrentUser() user: User, @Body() dto: CreateDataProductDto) {
    return this.service.createProduct(user.organization_id, dto, user.id);
  }

  @Get('products')
  @RequirePermissions('data_product:read')
  list(@CurrentUser() user: User, @Query() query: ListDataProductsDto) {
    return this.service.listProducts(user.organization_id, query);
  }

  @Get('catalog')
  @RequirePermissions('data_product:read')
  catalog(@CurrentUser() user: User) {
    return this.service.catalog(user.organization_id);
  }

  @Get('top-products')
  @RequirePermissions('data_product:read')
  topProducts(@CurrentUser() user: User, @Query('limit') limit?: number) {
    return this.service.topProducts(user.organization_id, limit ? Number(limit) : 10);
  }

  @Get('products/:id')
  @RequirePermissions('data_product:read')
  getOne(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getProduct(user.organization_id, id);
  }

  @Patch('products/:id')
  @RequirePermissions('data_product:write')
  update(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateDataProductDto) {
    return this.service.updateProduct(user.organization_id, id, dto);
  }

  @Delete('products/:id')
  @RequirePermissions('data_product:delete')
  archive(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.archiveProduct(user.organization_id, id);
  }

  @Post('products/:id/publish')
  @RequirePermissions('data_product:approve')
  publish(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.publishProduct(user.organization_id, id);
  }

  @Post('products/:id/deprecate')
  @RequirePermissions('data_product:approve')
  deprecate(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.deprecateProduct(user.organization_id, id);
  }

  @Post('products/:id/usage')
  @RequirePermissions('data_product:write')
  recordUsage(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RecordUsageDto) {
    return this.service.recordUsage(user.organization_id, id, dto);
  }

  @Post('products/:id/subscriptions')
  @RequirePermissions('data_product:read')
  requestSubscription(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RequestSubscriptionDto) {
    return this.service.requestSubscription(user.organization_id, id, dto);
  }

  @Get('subscriptions')
  @RequirePermissions('data_product:read')
  listSubscriptions(@CurrentUser() user: User, @Query('productId') productId?: string) {
    return this.service.listSubscriptions(user.organization_id, productId);
  }

  @Patch('subscriptions/:subscriptionId')
  @RequirePermissions('data_product:approve')
  updateSubscription(@CurrentUser() user: User, @Param('subscriptionId', ParseUUIDPipe) subscriptionId: string, @Body() dto: UpdateSubscriptionDto) {
    return this.service.updateSubscription(user.organization_id, subscriptionId, dto, user.id);
  }

  @Post('subscriptions/expire')
  @RequirePermissions('data_product:approve')
  expire(@CurrentUser() user: User) {
    return this.service.expireSubscriptions(user.organization_id);
  }

  @Post('products/:id/quality-metrics')
  @RequirePermissions('data_product:write')
  recordMetric(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RecordQualityMetricDto) {
    return this.service.recordMetric(user.organization_id, id, dto);
  }

  @Get('products/:id/quality-metrics')
  @RequirePermissions('data_product:read')
  listMetrics(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.listMetrics(user.organization_id, id);
  }

  @Get('products/:id/quality-score')
  @RequirePermissions('data_product:read')
  qualityScore(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.qualityScore(user.organization_id, id);
  }

  @Post('products/:id/reviews')
  @RequirePermissions('data_product:read')
  addReview(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AddReviewDto) {
    return this.service.addReview(user.organization_id, id, dto);
  }

  @Get('products/:id/reviews')
  @RequirePermissions('data_product:read')
  listReviews(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.listReviews(user.organization_id, id);
  }

  @Get('summary')
  @RequirePermissions('data_product:read')
  summary(@CurrentUser() user: User) {
    return this.service.summary(user.organization_id);
  }
}
