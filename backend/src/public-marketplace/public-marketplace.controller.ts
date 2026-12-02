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
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { PublicMarketplaceService } from './public-marketplace.service';
import { PublicListingStatus } from './entities/public-product.entity';
import { CreatePublicProductDto } from './dto/create-public-product.dto';
import { PublicProductQueryDto } from './dto/public-product-query.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { OrganizationScopeGuard } from '../guards/org-scope.guard';

@ApiTags('Public Marketplace (Private)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrganizationScopeGuard, RolesGuard)
@Controller('api/v1/private/public-marketplace')
export class PublicMarketplaceController {
  constructor(private readonly service: PublicMarketplaceService) {}

  // ==================== PRODUCTS ====================

  @Post('products')
  @Roles('admin', 'manager', 'sales_manager', 'catalog_manager')
  @ApiOperation({ summary: 'Create a new public product' })
  @ApiResponse({ status: 201, description: 'Product created successfully' })
  async createProduct(@Body() dto: CreatePublicProductDto, @Request() req: any) {
    return this.service.createProduct(dto, req.user.id);
  }

  @Get('products')
  @Roles('admin', 'manager', 'sales_manager', 'catalog_manager', 'viewer')
  @ApiOperation({ summary: 'List public products' })
  @ApiResponse({ status: 200, description: 'List of products' })
  async listProducts(@Query() query: PublicProductQueryDto, @Request() req: any) {
    return this.service.listProducts(query, req.user.organization_id);
  }

  @Get('products/stats')
  @Roles('admin', 'manager', 'sales_manager', 'catalog_manager', 'viewer')
  @ApiOperation({ summary: 'Get product statistics' })
  @ApiResponse({ status: 200, description: 'Product statistics' })
  async getProductStats(@Request() req: any) {
    return this.service.getProductStats(req.user.organization_id);
  }

  @Get('products/:id')
  @Roles('admin', 'manager', 'sales_manager', 'catalog_manager', 'viewer')
  @ApiOperation({ summary: 'Get product details' })
  @ApiResponse({ status: 200, description: 'Product details' })
  async getProduct(@Param('id', ParseUUIDPipe) id: string, @Request() req: any) {
    return this.service.getProduct(id, req.user.organization_id);
  }

  @Get('products/slug/:slug')
  @Roles('admin', 'manager', 'sales_manager', 'catalog_manager', 'viewer')
  @ApiOperation({ summary: 'Get product by slug' })
  @ApiResponse({ status: 200, description: 'Product details' })
  async getProductBySlug(@Param('slug') slug: string) {
    return this.service.getProductBySlug(slug);
  }

  @Put('products/:id')
  @Roles('admin', 'manager', 'sales_manager', 'catalog_manager')
  @ApiOperation({ summary: 'Update a product' })
  @ApiResponse({ status: 200, description: 'Product updated successfully' })
  async updateProduct(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: Partial<CreatePublicProductDto>,
    @Request() req: any,
  ) {
    return this.service.updateProduct(id, dto, req.user.id, req.user.organization_id);
  }

  @Delete('products/:id')
  @Roles('admin', 'manager', 'sales_manager')
  @ApiOperation({ summary: 'Delete a product' })
  @ApiResponse({ status: 204, description: 'Product deleted successfully' })
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteProduct(@Param('id', ParseUUIDPipe) id: string, @Request() req: any) {
    return this.service.deleteProduct(id, req.user.organization_id);
  }

  @Post('products/:id/publish')
  @Roles('admin', 'manager', 'sales_manager', 'catalog_manager')
  @ApiOperation({ summary: 'Submit product for review' })
  @ApiResponse({ status: 200, description: 'Product submitted for review' })
  async publishProduct(@Param('id', ParseUUIDPipe) id: string, @Request() req: any) {
    return this.service.publishProduct(id, req.user.organization_id, req.user.id);
  }

  @Post('products/:id/approve')
  @Roles('admin', 'platform_admin', 'catalog_admin')
  @ApiOperation({ summary: 'Approve a product (platform admin)' })
  @ApiResponse({ status: 200, description: 'Product approved' })
  async approveProduct(@Param('id', ParseUUIDPipe) id: string, @Request() req: any) {
    return this.service.approveProduct(id, req.user.id);
  }

  @Post('products/:id/reject')
  @Roles('admin', 'platform_admin', 'catalog_admin')
  @ApiOperation({ summary: 'Reject a product (platform admin)' })
  @ApiResponse({ status: 200, description: 'Product rejected' })
  async rejectProduct(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { reason: string },
    @Request() req: any,
  ) {
    return this.service.rejectProduct(id, req.user.id, body.reason);
  }

  // ==================== REVIEWS ====================

  @Post('reviews')
  @Roles('admin', 'manager', 'sales_manager', 'customer')
  @ApiOperation({ summary: 'Create a product review' })
  @ApiResponse({ status: 201, description: 'Review created successfully' })
  async createReview(@Body() data: any, @Request() req: any) {
    return this.service.createReview({
      ...data,
      organization_id: req.user.organization_id,
      user_id: req.user.id,
    });
  }

  @Get('reviews')
  @Roles('admin', 'manager', 'sales_manager', 'viewer')
  @ApiOperation({ summary: 'List reviews' })
  @ApiResponse({ status: 200, description: 'List of reviews' })
  async listReviews(@Query() query: any) {
    return this.service.listReviews(query);
  }

  @Get('reviews/:id')
  @Roles('admin', 'manager', 'sales_manager', 'viewer')
  @ApiOperation({ summary: 'Get review details' })
  @ApiResponse({ status: 200, description: 'Review details' })
  async getReview(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.getReview(id);
  }

  @Put('reviews/:id/moderate')
  @Roles('admin', 'platform_admin', 'catalog_admin')
  @ApiOperation({ summary: 'Moderate a review' })
  @ApiResponse({ status: 200, description: 'Review moderated' })
  async moderateReview(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status: string; notes?: string },
    @Request() req: any,
  ) {
    return this.service.moderateReview(id, body.status, req.user.id, body.notes);
  }

  @Post('reviews/:id/response')
  @Roles('admin', 'manager', 'sales_manager')
  @ApiOperation({ summary: 'Add seller response to review' })
  @ApiResponse({ status: 200, description: 'Response added' })
  async addSellerResponse(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: { content: string },
    @Request() req: any,
  ) {
    return this.service.addSellerResponse(id, {
      content: data.content,
      responded_by: req.user.id,
    });
  }

  @Post('reviews/:id/vote')
  @Roles('admin', 'manager', 'sales_manager', 'customer', 'viewer')
  @ApiOperation({ summary: 'Vote on review helpfulness' })
  @ApiResponse({ status: 200, description: 'Vote recorded' })
  async voteReview(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { helpful: boolean },
  ) {
    return this.service.voteReview(id, body.helpful);
  }

  // ==================== CATEGORIES ====================

  @Post('categories')
  @Roles('admin', 'platform_admin', 'catalog_admin')
  @ApiOperation({ summary: 'Create a category' })
  @ApiResponse({ status: 201, description: 'Category created successfully' })
  async createCategory(@Body() data: any) {
    return this.service.createCategory(data);
  }

  @Get('categories')
  @Roles('admin', 'manager', 'sales_manager', 'catalog_manager', 'viewer')
  @ApiOperation({ summary: 'List categories' })
  @ApiResponse({ status: 200, description: 'List of categories' })
  async listCategories(@Query() query: any) {
    return this.service.listCategories(query);
  }

  @Get('categories/tree')
  @Roles('admin', 'manager', 'sales_manager', 'catalog_manager', 'viewer')
  @ApiOperation({ summary: 'Get category tree' })
  @ApiResponse({ status: 200, description: 'Category hierarchy' })
  async getCategoryTree(@Query('root_id') rootId?: string) {
    return this.service.getCategoryTree(rootId);
  }

  @Get('categories/:id')
  @Roles('admin', 'manager', 'sales_manager', 'catalog_manager', 'viewer')
  @ApiOperation({ summary: 'Get category details' })
  @ApiResponse({ status: 200, description: 'Category details' })
  async getCategory(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.getCategory(id);
  }

  @Get('categories/slug/:slug')
  @Roles('admin', 'manager', 'sales_manager', 'catalog_manager', 'viewer')
  @ApiOperation({ summary: 'Get category by slug' })
  @ApiResponse({ status: 200, description: 'Category details' })
  async getCategoryBySlug(@Param('slug') slug: string) {
    return this.service.getCategoryBySlug(slug);
  }

  @Put('categories/:id')
  @Roles('admin', 'platform_admin', 'catalog_admin')
  @ApiOperation({ summary: 'Update a category' })
  @ApiResponse({ status: 200, description: 'Category updated successfully' })
  async updateCategory(@Param('id', ParseUUIDPipe) id: string, @Body() data: any) {
    return this.service.updateCategory(id, data);
  }

  // ==================== INQUIRIES ====================

  @Post('inquiries')
  @Roles('admin', 'manager', 'sales_manager', 'customer')
  @ApiOperation({ summary: 'Create a public inquiry' })
  @ApiResponse({ status: 201, description: 'Inquiry created successfully' })
  async createInquiry(@Body() data: any, @Request() req: any) {
    return this.service.createInquiry({
      ...data,
      organization_id: req.user.organization_id,
      buyer_organization_id: req.user.organization_id,
      created_by: req.user.id,
    });
  }

  @Get('inquiries')
  @Roles('admin', 'manager', 'sales_manager', 'viewer')
  @ApiOperation({ summary: 'List inquiries' })
  @ApiResponse({ status: 200, description: 'List of inquiries' })
  async listInquiries(@Query() query: any, @Request() req: any) {
    return this.service.listInquiries(query, req.user.organization_id);
  }

  @Get('inquiries/stats')
  @Roles('admin', 'manager', 'sales_manager', 'viewer')
  @ApiOperation({ summary: 'Get inquiry statistics' })
  @ApiResponse({ status: 200, description: 'Inquiry statistics' })
  async getInquiryStats(@Request() req: any) {
    return this.service.getInquiryStats(req.user.organization_id);
  }

  @Get('inquiries/:id')
  @Roles('admin', 'manager', 'sales_manager', 'viewer')
  @ApiOperation({ summary: 'Get inquiry details' })
  @ApiResponse({ status: 200, description: 'Inquiry details with messages' })
  async getInquiry(@Param('id', ParseUUIDPipe) id: string, @Request() req: any) {
    return this.service.getInquiry(id, req.user.organization_id);
  }

  @Post('inquiries/:id/respond')
  @Roles('admin', 'manager', 'sales_manager')
  @ApiOperation({ summary: 'Respond to an inquiry' })
  @ApiResponse({ status: 200, description: 'Response sent successfully' })
  async respondToInquiry(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: any,
    @Request() req: any,
  ) {
    return this.service.respondToInquiry(id, {
      ...data,
      responded_by: req.user.id,
    });
  }

  @Post('inquiries/:id/messages')
  @Roles('admin', 'manager', 'sales_manager', 'customer')
  @ApiOperation({ summary: 'Add message to inquiry' })
  @ApiResponse({ status: 201, description: 'Message sent successfully' })
  async addInquiryMessage(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: { content?: string; message_type?: string; metadata?: any },
    @Request() req: any,
  ) {
    return this.service.addInquiryMessage(id, {
      ...data,
      sender_id: req.user.id,
      sender_organization_id: req.user.organization_id,
    });
  }
}

// ==================== PUBLIC ENDPOINTS ====================

@ApiTags('Public Marketplace')
@Controller('api/v1/public/marketplace')
export class PublicMarketplacePublicController {
  constructor(private readonly service: PublicMarketplaceService) {}

  @Get('products')
  @ApiOperation({ summary: 'Public product search' })
  @ApiResponse({ status: 200, description: 'Public products' })
  async publicListProducts(@Query() query: PublicProductQueryDto) {
    return this.service.listProducts({
      ...query,
      status: PublicListingStatus.ACTIVE,
      include_draft: false,
    });
  }

  @Get('products/:id')
  @ApiOperation({ summary: 'Get public product details' })
  @ApiResponse({ status: 200, description: 'Public product details' })
  async publicGetProduct(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.getProduct(id);
  }

  @Get('products/slug/:slug')
  @ApiOperation({ summary: 'Get public product by slug' })
  @ApiResponse({ status: 200, description: 'Public product details' })
  async publicGetProductBySlug(@Param('slug') slug: string) {
    return this.service.getProductBySlug(slug);
  }

  @Get('categories')
  @ApiOperation({ summary: 'Public category listing' })
  @ApiResponse({ status: 200, description: 'Public categories' })
  async publicListCategories(@Query() query: any) {
    return this.service.listCategories({ ...query, status: 'active' });
  }

  @Get('categories/tree')
  @ApiOperation({ summary: 'Public category tree' })
  @ApiResponse({ status: 200, description: 'Public category hierarchy' })
  async publicCategoryTree(@Query('root_id') rootId?: string) {
    return this.service.getCategoryTree(rootId);
  }

  @Get('categories/:id')
  @ApiOperation({ summary: 'Get public category details' })
  @ApiResponse({ status: 200, description: 'Public category details' })
  async publicGetCategory(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.getCategory(id);
  }

  @Post('inquiries')
  @ApiOperation({ summary: 'Submit a public inquiry' })
  @ApiResponse({ status: 201, description: 'Inquiry submitted successfully' })
  async publicCreateInquiry(@Body() data: any) {
    // For public inquiries, we need to identify the buyer organization
    // This would typically come from authentication or session
    return this.service.createInquiry({
      ...data,
      organization_id: data.buyer_organization_id,
      buyer_organization_id: data.buyer_organization_id,
      created_by: data.user_id,
    });
  }

  @Post('reviews')
  @ApiOperation({ summary: 'Submit a public review' })
  @ApiResponse({ status: 201, description: 'Review submitted for moderation' })
  async publicCreateReview(@Body() data: any) {
    return this.service.createReview({
      ...data,
      organization_id: data.organization_id,
      user_id: data.user_id,
    });
  }

  @Get('products/:id/reviews')
  @ApiOperation({ summary: 'Get public product reviews' })
  @ApiResponse({ status: 200, description: 'Public reviews' })
  async publicGetReviews(@Param('id', ParseUUIDPipe) id: string, @Query() query: any) {
    return this.service.listReviews({ ...query, product_id: id, status: 'approved' });
  }
}
