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
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { GeoCommerceService } from './geo-commerce.service';
import { CreateGeoListingDto } from './dto/create-geo-listing.dto';
import { GeoListingStatus } from './entities/geo-listing.entity';
import { GeoListingQueryDto } from './dto/geo-listing-query.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { OrganizationScopeGuard } from '../guards/org-scope.guard';

@ApiTags('Geo Commerce')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrganizationScopeGuard, RolesGuard)
@Controller('api/v1/private/geo-commerce')
export class GeoCommerceController {
  constructor(private readonly service: GeoCommerceService) {}

  // ==================== LISTINGS ====================

  @Post('listings')
  @Roles('admin', 'manager', 'procurement_manager', 'sales_manager')
  @ApiOperation({ summary: 'Create a new geo listing' })
  @ApiResponse({ status: 201, description: 'Listing created successfully' })
  async createListing(@Body() dto: CreateGeoListingDto, @Request() req: any) {
    return this.service.createListing(dto, req.user.id);
  }

  @Get('listings')
  @Roles('admin', 'manager', 'procurement_manager', 'sales_manager', 'viewer')
  @ApiOperation({ summary: 'List geo listings with filters' })
  @ApiResponse({ status: 200, description: 'List of listings' })
  async listListings(@Query() query: GeoListingQueryDto, @Request() req: any) {
    return this.service.listListings(query, req.user.organization_id);
  }

  @Get('listings/market-trends')
  @Roles('admin', 'manager', 'procurement_manager', 'sales_manager', 'viewer')
  @ApiOperation({ summary: 'Get market trends and analytics' })
  @ApiResponse({ status: 200, description: 'Market trends data' })
  async getMarketTrends(@Query() query: any) {
    return this.service.getMarketTrends(query);
  }

  @Get('listings/stats')
  @Roles('admin', 'manager', 'procurement_manager', 'sales_manager', 'viewer')
  @ApiOperation({ summary: 'Get organization listing statistics' })
  @ApiResponse({ status: 200, description: 'Organization statistics' })
  async getOrgStats(@Request() req: any) {
    return this.service.getOrganizationStats(req.user.organization_id);
  }

  @Get('listings/:id')
  @Roles('admin', 'manager', 'procurement_manager', 'sales_manager', 'viewer')
  @ApiOperation({ summary: 'Get a single listing by ID' })
  @ApiResponse({ status: 200, description: 'Listing details' })
  async getListing(@Param('id', ParseUUIDPipe) id: string, @Request() req: any) {
    return this.service.getListing(id, req.user.organization_id);
  }

  @Get('listings/reference/:referenceNumber')
  @Roles('admin', 'manager', 'procurement_manager', 'sales_manager', 'viewer')
  @ApiOperation({ summary: 'Get a single listing by reference number' })
  @ApiResponse({ status: 200, description: 'Listing details' })
  async getListingByReference(@Param('referenceNumber') referenceNumber: string) {
    return this.service.getListingByReference(referenceNumber);
  }

  @Put('listings/:id')
  @Roles('admin', 'manager', 'procurement_manager', 'sales_manager')
  @ApiOperation({ summary: 'Update a listing' })
  @ApiResponse({ status: 200, description: 'Listing updated successfully' })
  async updateListing(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: Partial<CreateGeoListingDto>,
    @Request() req: any,
  ) {
    return this.service.updateListing(id, dto, req.user.id, req.user.organization_id);
  }

  @Delete('listings/:id')
  @Roles('admin', 'manager', 'procurement_manager', 'sales_manager')
  @ApiOperation({ summary: 'Delete a listing' })
  @ApiResponse({ status: 204, description: 'Listing deleted successfully' })
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteListing(@Param('id', ParseUUIDPipe) id: string, @Request() req: any) {
    return this.service.deleteListing(id, req.user.organization_id);
  }

  @Post('listings/:id/publish')
  @Roles('admin', 'manager', 'procurement_manager', 'sales_manager')
  @ApiOperation({ summary: 'Publish a listing for verification' })
  @ApiResponse({ status: 200, description: 'Listing submitted for verification' })
  async publishListing(@Param('id', ParseUUIDPipe) id: string, @Request() req: any) {
    return this.service.publishListing(id, req.user.organization_id, req.user.id);
  }

  @Post('listings/:id/verify')
  @Roles('admin', 'platform_admin')
  @ApiOperation({ summary: 'Verify or reject a listing (platform admin only)' })
  @ApiResponse({ status: 200, description: 'Listing verified or rejected' })
  async verifyListing(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { approved: boolean; rejection_reason?: string },
    @Request() req: any,
  ) {
    return this.service.verifyListing(id, req.user.id, body.approved, body.rejection_reason);
  }

  // ==================== IMAGES ====================

  @Post('listings/:id/images')
  @Roles('admin', 'manager', 'procurement_manager', 'sales_manager')
  @ApiOperation({ summary: 'Add images to a listing' })
  @ApiResponse({ status: 201, description: 'Images added successfully' })
  async addImages(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() images: Array<{ url: string; thumbnail_url?: string; caption?: string; image_type?: string; is_primary?: boolean }>,
    @Request() req: any,
  ) {
    return this.service.addImages(id, images, req.user.id);
  }

  @Delete('images/:imageId')
  @Roles('admin', 'manager', 'procurement_manager', 'sales_manager')
  @ApiOperation({ summary: 'Delete a listing image' })
  @ApiResponse({ status: 204, description: 'Image deleted successfully' })
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteImage(@Param('imageId', ParseUUIDPipe) imageId: string, @Request() req: any) {
    return this.service.deleteImage(imageId, req.user.organization_id);
  }

  // ==================== INQUIRIES ====================

  @Post('inquiries')
  @Roles('admin', 'manager', 'procurement_manager', 'sales_manager')
  @ApiOperation({ summary: 'Create a new inquiry' })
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
  @Roles('admin', 'manager', 'procurement_manager', 'sales_manager', 'viewer')
  @ApiOperation({ summary: 'List inquiries' })
  @ApiResponse({ status: 200, description: 'List of inquiries' })
  async listInquiries(@Query() query: any, @Request() req: any) {
    return this.service.listInquiries(query, req.user.organization_id);
  }

  @Get('inquiries/:id')
  @Roles('admin', 'manager', 'procurement_manager', 'sales_manager', 'viewer')
  @ApiOperation({ summary: 'Get inquiry details' })
  @ApiResponse({ status: 200, description: 'Inquiry details with messages' })
  async getInquiry(@Param('id', ParseUUIDPipe) id: string, @Request() req: any) {
    return this.service.getInquiry(id, req.user.organization_id);
  }

  @Put('inquiries/:id/status')
  @Roles('admin', 'manager', 'procurement_manager', 'sales_manager')
  @ApiOperation({ summary: 'Update inquiry status' })
  @ApiResponse({ status: 200, description: 'Inquiry status updated' })
  async updateInquiryStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status: string },
    @Request() req: any,
  ) {
    return this.service.updateInquiryStatus(id, body.status, req.user.id, req.user.organization_id);
  }

  @Post('inquiries/:id/messages')
  @Roles('admin', 'manager', 'procurement_manager', 'sales_manager')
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

  // ==================== ZONES ====================

  @Post('zones')
  @Roles('admin', 'platform_admin')
  @ApiOperation({ summary: 'Create a new zone' })
  @ApiResponse({ status: 201, description: 'Zone created successfully' })
  async createZone(@Body() data: any, @Request() req: any) {
    return this.service.createZone(data, req.user.id);
  }

  @Get('zones')
  @Roles('admin', 'manager', 'procurement_manager', 'sales_manager', 'viewer')
  @ApiOperation({ summary: 'List zones' })
  @ApiResponse({ status: 200, description: 'List of zones' })
  async listZones(@Query() query: any) {
    return this.service.listZones(query);
  }

  @Get('zones/tree')
  @Roles('admin', 'manager', 'procurement_manager', 'sales_manager', 'viewer')
  @ApiOperation({ summary: 'Get zone hierarchy tree' })
  @ApiResponse({ status: 200, description: 'Zone tree structure' })
  async getZoneTree(@Query('organization_id') organizationId?: string, @Query('root_id') rootId?: string) {
    return this.service.getZoneTree(organizationId, rootId);
  }

  @Get('zones/:id')
  @Roles('admin', 'manager', 'procurement_manager', 'sales_manager', 'viewer')
  @ApiOperation({ summary: 'Get zone details' })
  @ApiResponse({ status: 200, description: 'Zone details' })
  async getZone(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.getZone(id);
  }

  @Put('zones/:id')
  @Roles('admin', 'platform_admin')
  @ApiOperation({ summary: 'Update a zone' })
  @ApiResponse({ status: 200, description: 'Zone updated successfully' })
  async updateZone(@Param('id', ParseUUIDPipe) id: string, @Body() data: any, @Request() req: any) {
    return this.service.updateZone(id, data, req.user.id);
  }

  // ==================== TRANSACTIONS ====================

  @Post('transactions')
  @Roles('admin', 'manager', 'procurement_manager', 'sales_manager')
  @ApiOperation({ summary: 'Create a new transaction' })
  @ApiResponse({ status: 201, description: 'Transaction created successfully' })
  async createTransaction(@Body() data: any, @Request() req: any) {
    return this.service.createTransaction({
      ...data,
      organization_id: req.user.organization_id,
      buyer_organization_id: req.user.organization_id,
      created_by: req.user.id,
    }, req.user.id);
  }

  @Get('transactions')
  @Roles('admin', 'manager', 'procurement_manager', 'sales_manager', 'viewer')
  @ApiOperation({ summary: 'List transactions' })
  @ApiResponse({ status: 200, description: 'List of transactions' })
  async listTransactions(@Query() query: any, @Request() req: any) {
    return this.service.listTransactions(query, req.user.organization_id);
  }

  @Get('transactions/:id')
  @Roles('admin', 'manager', 'procurement_manager', 'sales_manager', 'viewer')
  @ApiOperation({ summary: 'Get transaction details' })
  @ApiResponse({ status: 200, description: 'Transaction details' })
  async getTransaction(@Param('id', ParseUUIDPipe) id: string, @Request() req: any) {
    return this.service.getTransaction(id, req.user.organization_id);
  }

  @Put('transactions/:id/status')
  @Roles('admin', 'manager', 'procurement_manager', 'sales_manager')
  @ApiOperation({ summary: 'Update transaction status and stage' })
  @ApiResponse({ status: 200, description: 'Transaction updated successfully' })
  async updateTransactionStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status: string; stage: string },
    @Request() req: any,
  ) {
    return this.service.updateTransactionStatus(id, body.status, body.stage, req.user.id, req.user.organization_id);
  }
}

// ==================== PUBLIC ENDPOINTS ====================

@ApiTags('Public Geo Commerce')
@Controller('api/v1/public/geo-commerce')
export class PublicGeoCommerceController {
  constructor(private readonly service: GeoCommerceService) {}

  @Get('listings')
  @ApiOperation({ summary: 'Public listing search' })
  @ApiResponse({ status: 200, description: 'Public listings' })
  async publicListListings(@Query() query: GeoListingQueryDto) {
    // Only show active, verified listings
    return this.service.listListings({
      ...query,
      status: GeoListingStatus.ACTIVE,
      only_verified: true,
    });
  }

  @Get('listings/:id')
  @ApiOperation({ summary: 'Get public listing details' })
  @ApiResponse({ status: 200, description: 'Public listing details' })
  async publicGetListing(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.getListing(id);
  }

  @Get('listings/reference/:referenceNumber')
  @ApiOperation({ summary: 'Get public listing by reference' })
  @ApiResponse({ status: 200, description: 'Public listing details' })
  async publicGetListingByReference(@Param('referenceNumber') referenceNumber: string) {
    return this.service.getListingByReference(referenceNumber);
  }

  @Get('market-trends')
  @ApiOperation({ summary: 'Public market trends' })
  @ApiResponse({ status: 200, description: 'Market trends' })
  async publicMarketTrends(@Query() query: any) {
    return this.service.getMarketTrends(query);
  }

  @Get('zones')
  @ApiOperation({ summary: 'Public zone listing' })
  @ApiResponse({ status: 200, description: 'Public zones' })
  async publicListZones(@Query() query: any) {
    return this.service.listZones({ ...query, is_active: true });
  }

  @Get('zones/tree')
  @ApiOperation({ summary: 'Public zone tree' })
  @ApiResponse({ status: 200, description: 'Public zone hierarchy' })
  async publicZoneTree(@Query('root_id') rootId?: string) {
    return this.service.getZoneTree(undefined, rootId);
  }
}
