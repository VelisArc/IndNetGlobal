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
import { GeoCommerceService } from './geo-commerce.service';
import { LandListingEntity, LandListingType, LandListingStatus, LandZoneType } from './entities/land-listing.entity';
import { AreaHierarchyEntity, AreaType } from './entities/area-hierarchy.entity';
import { GeoBoundaryEntity, BoundaryType, BoundarySource } from './entities/geo-boundary.entity';
import { ContactRequestEntity, ContactRequestType, ContactRequestStatus, ContactPriority } from './entities/contact-request.entity';
import { GeoSearchLogEntity, GeoSearchType } from './entities/geo-search-log.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../iam/entities/user.entity';

@ApiTags('geo-commerce')
@ApiBearerAuth()
@Controller('api/v1/private/geo-commerce')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class GeoCommerceController {
  constructor(private readonly geoCommerceService: GeoCommerceService) {}

  // ============================================================
  // Land Listings
  // ============================================================

  @Post('land-listings')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin')
  @ApiOperation({ summary: 'Create land listing' })
  @ApiResponse({ status: 201, type: LandListingEntity })
  async createLandListing(
    @CurrentUser() user: User,
    @Body() dto: {
      title: string;
      description?: string;
      listing_type: LandListingType;
      category_id?: string;
      location_lat: number;
      location_lng: number;
      address_line1?: string;
      address_line2?: string;
      city?: string;
      state?: string;
      postal_code?: string;
      country?: string;
      area_sqm: number;
      built_up_area_sqm?: number;
      far?: number;
      zone_type?: LandZoneType;
      zone_code?: string;
      permitted_uses?: string[];
      restrictions?: string[];
      price?: number;
      currency?: string;
      price_negotiable?: boolean;
      lease_rate_per_sqm_month?: number;
      lease_term_months?: number;
      infrastructure?: Record<string, any>;
      utilities?: string[];
      nearby_facilities?: string[];
      distance_to_highway_km?: number;
      distance_to_port_km?: number;
      distance_to_airport_km?: number;
      distance_to_railway_km?: number;
      clear_title?: boolean;
      encumbrance_free?: boolean;
      legal_documents?: string[];
      approvals?: string[];
      images?: string[];
      documents?: string[];
      map_embed_url?: string;
      map_bounds?: Record<string, any>;
      expires_at?: Date;
    },
  ): Promise<LandListingEntity> {
    return this.geoCommerceService.createLandListing({
      organization_id: user.organization_id,
      created_by: user.id,
      ...dto,
    });
  }

  @Get('land-listings')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Search land listings' })
  @ApiResponse({ status: 200, description: 'Paginated land listings' })
  async searchLandListings(
    @CurrentUser() user: User,
    @Query('listing_type') listing_type?: LandListingType,
    @Query('zone_type') zone_type?: LandZoneType,
    @Query('status') status?: LandListingStatus,
    @Query('state') state?: string,
    @Query('city') city?: string,
    @Query('price_min') price_min?: number,
    @Query('price_max') price_max?: number,
    @Query('area_min') area_min?: number,
    @Query('area_max') area_max?: number,
    @Query('lat') lat?: number,
    @Query('lng') lng?: number,
    @Query('radius_km') radius_km?: number,
    @Query('sort_by') sort_by?: 'price_asc' | 'price_desc' | 'area_asc' | 'area_desc' | 'newest' | 'price_per_sqm',
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    return this.geoCommerceService.searchLandListings(user.organization_id, {
      listing_type,
      zone_type,
      status,
      state,
      city,
      price_min,
      price_max,
      area_min,
      area_max,
      location: lat && lng ? { lat, lng, radius_km: radius_km || 50 } : undefined,
      sort_by,
      page: Number(page),
      limit: Number(limit),
    });
  }

  @Get('land-listings/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get land listing details' })
  @ApiResponse({ status: 200, type: LandListingEntity })
  async getLandListing(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ) {
    return this.geoCommerceService.getLandListing(user.organization_id, id);
  }

  @Put('land-listings/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin')
  @ApiOperation({ summary: 'Update land listing' })
  @ApiResponse({ status: 200, type: LandListingEntity })
  async updateLandListing(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: Partial<{
      title: string;
      description: string;
      status: LandListingStatus;
      price: number;
      price_negotiable: boolean;
      is_featured: boolean;
      expires_at: Date;
      images: string[];
      documents: string[];
    }>,
  ) {
    return this.geoCommerceService.updateLandListing(user.organization_id, id, dto);
  }

  @Delete('land-listings/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete land listing' })
  @ApiResponse({ status: 204 })
  async deleteLandListing(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ) {
    return this.geoCommerceService.deleteLandListing(user.organization_id, id);
  }

  @Post('land-listings/:id/publish')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin')
  @ApiOperation({ summary: 'Publish land listing' })
  @ApiResponse({ status: 200, type: LandListingEntity })
  async publishLandListing(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ) {
    return this.geoCommerceService.publishLandListing(user.organization_id, id);
  }

  // ============================================================
  // Contact Requests
  // ============================================================

  @Post('land-listings/:id/contact')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager')
  @ApiOperation({ summary: 'Create contact request for land listing' })
  @ApiResponse({ status: 201, type: ContactRequestEntity })
  async createContactRequest(
    @CurrentUser() user: User,
    @Param('id') landListingId: string,
    @Body() dto: {
      request_type?: ContactRequestType;
      subject: string;
      message: string;
      requirements?: Record<string, any>;
      offered_price?: number;
      offered_currency?: string;
      offer_terms?: Record<string, any>;
      priority?: ContactPriority;
      documents?: string[];
    },
  ) {
    return this.geoCommerceService.createContactRequest(user.organization_id, landListingId, {
      buyer_id: user.id,
      ...dto,
    });
  }

  @Get('land-listings/:id/contacts')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get contact requests for land listing' })
  @ApiResponse({ status: 200, description: 'Paginated contact requests' })
  async getContactRequests(
    @CurrentUser() user: User,
    @Param('id') landListingId: string,
    @Query('status') status?: ContactRequestStatus,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    return this.geoCommerceService.getContactRequests(user.organization_id, landListingId, status, Number(page), Number(limit));
  }

  @Put('contacts/:contactId')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager')
  @ApiOperation({ summary: 'Update contact request' })
  @ApiResponse({ status: 200, type: ContactRequestEntity })
  async updateContactRequest(
    @CurrentUser() user: User,
    @Param('contactId') contactId: string,
    @Body() dto: Partial<{
      status: ContactRequestStatus;
      priority: ContactPriority;
      assigned_agent_id: string;
      negotiation_history: Record<string, any>[];
    }>,
  ) {
    return this.geoCommerceService.updateContactRequest(user.organization_id, contactId, dto);
  }

  // ============================================================
  // Area Hierarchy
  // ============================================================

  @Get('areas')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get area hierarchy' })
  @ApiResponse({ status: 200, description: 'Area hierarchy tree' })
  async getAreaHierarchy(
    @CurrentUser() user: User,
    @Query('parent_id') parent_id?: string,
    @Query('area_type') area_type?: AreaType,
    @Query('level') level?: number,
    @Query('code') code?: string,
    @Query('include_children') include_children = true,
  ) {
    return this.geoCommerceService.getAreaHierarchy({
      parent_id,
      area_type,
      level,
      code,
      include_children,
    });
  }

  @Get('areas/search')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Search areas' })
  @ApiResponse({ status: 200, description: 'Area search results' })
  async searchAreas(
    @CurrentUser() user: User,
    @Query('query') query: string,
    @Query('area_type') area_type?: AreaType,
    @Query('state_code') state_code?: string,
    @Query('limit') limit = 20,
  ) {
    return this.geoCommerceService.searchAreas(query, { area_type, state_code, limit: Number(limit) });
  }

  @Get('areas/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get area details' })
  @ApiResponse({ status: 200, type: AreaHierarchyEntity })
  async getArea(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ) {
    return this.geoCommerceService.getArea(id);
  }

  @Get('areas/:id/children')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get area children' })
  @ApiResponse({ status: 200, description: 'Child areas' })
  async getAreaChildren(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Query('area_type') area_type?: AreaType,
  ) {
    return this.geoCommerceService.getAreaChildren(id, area_type);
  }

  @Get('areas/:id/ancestors')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get area ancestors' })
  @ApiResponse({ status: 200, description: 'Ancestor areas' })
  async getAreaAncestors(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ) {
    return this.geoCommerceService.getAreaAncestors(id);
  }

  // ============================================================
  // Geo Boundaries
  // ============================================================

  @Get('boundaries')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get geo boundaries' })
  @ApiResponse({ status: 200, description: 'Geo boundaries' })
  async getBoundaries(
    @CurrentUser() user: User,
    @Query('area_hierarchy_id') area_hierarchy_id?: string,
    @Query('boundary_type') boundary_type?: BoundaryType,
    @Query('source') source?: BoundarySource,
    @Query('bbox') bbox?: string, // minLng,minLat,maxLng,maxLat
  ) {
    return this.geoCommerceService.getBoundaries({
      area_hierarchy_id,
      boundary_type,
      source,
      bbox: bbox ? bbox.split(',').map(Number) : undefined,
    });
  }

  @Get('boundaries/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get boundary details' })
  @ApiResponse({ status: 200, type: GeoBoundaryEntity })
  async getBoundary(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ) {
    return this.geoCommerceService.getBoundary(id);
  }

  // ============================================================
  // Map Services
  // ============================================================

  @Get('map/tiles/:z/:x/:y')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get map tile' })
  @ApiResponse({ status: 200, description: 'Map tile (MVT/PBF)' })
  async getMapTile(
    @CurrentUser() user: User,
    @Param('z') z: number,
    @Param('x') x: number,
    @Param('y') y: number,
    @Query('layers') layers?: string,
  ) {
    return this.geoCommerceService.getMapTile(z, x, y, layers?.split(','));
  }

  @Get('map/features')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get map features for area' })
  @ApiResponse({ status: 200, description: 'GeoJSON features' })
  async getMapFeatures(
    @CurrentUser() user: User,
    @Query('bbox') bbox: string, // minLng,minLat,maxLng,maxLat
    @Query('layers') layers?: string,
    @Query('zoom') zoom?: number,
  ) {
    return this.geoCommerceService.getMapFeatures(
      bbox.split(',').map(Number),
      layers?.split(','),
      Number(zoom) || 14,
    );
  }

  // ============================================================
  // Geo Search
  // ============================================================

  @Get('search')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Geo search' })
  @ApiResponse({ status: 200, description: 'Geo search results' })
  async geoSearch(
    @CurrentUser() user: User,
    @Query('query') query: string,
    @Query('search_type') search_type: GeoSearchType = GeoSearchType.NEARBY,
    @Query('lat') lat?: number,
    @Query('lng') lng?: number,
    @Query('radius_km') radius_km?: number,
    @Query('bbox') bbox?: string,
    @Query('filters') filters?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    return this.geoCommerceService.geoSearch({
      organization_id: user.organization_id,
      user_id: user.id,
      query,
      search_type,
      location: lat && lng ? { lat, lng } : undefined,
      radius_km,
      bbox: bbox ? bbox.split(',').map(Number) : undefined,
      filters: filters ? JSON.parse(filters) : undefined,
      page: Number(page),
      limit: Number(limit),
    });
  }

  // ============================================================
  // Analytics
  // ============================================================

  @Get('analytics/land-listings')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get land listing analytics' })
  @ApiResponse({ status: 200, description: 'Land listing analytics' })
  async getLandListingAnalytics(
    @CurrentUser() user: User,
    @Query('date_from') date_from?: string,
    @Query('date_to') date_to?: string,
    @Query('state') state?: string,
    @Query('zone_type') zone_type?: LandZoneType,
  ) {
    return this.geoCommerceService.getLandListingAnalytics(user.organization_id, {
      date_from: date_from ? new Date(date_from) : undefined,
      date_to: date_to ? new Date(date_to) : undefined,
      state,
      zone_type,
    });
  }

  @Get('analytics/areas')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get area analytics' })
  @ApiResponse({ status: 200, description: 'Area analytics' })
  async getAreaAnalytics(
    @CurrentUser() user: User,
    @Query('area_type') area_type?: AreaType,
    @Query('state_code') state_code?: string,
  ) {
    return this.geoCommerceService.getAreaAnalytics({ area_type, state_code });
  }
}
