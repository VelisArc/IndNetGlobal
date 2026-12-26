import {
  BadRequestException,
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Query,
  Body,
  Param,
  Req,
  UseGuards,
  ParseUUIDPipe,
  NotFoundException,
} from '@nestjs/common';
import { GeoService } from './geo.service';
import { normalizeGeoFilters } from './geo-search-filters';
import { GeoLeadWorkflowService } from './geo-lead-workflow.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { Public } from '../auth/decorators/public.decorator';
import {
  parsePagination,
  requireFields,
  requireString,
  requireUuid,
} from '../utils/validation.util';
import { FeatureFlagGuard } from '../platform-flags/feature-flag.guard';
import { RequiresFeatureFlag } from '../platform-flags/feature-flag.decorator';

@Controller('api/v1/geo')
export class GeoController {
  constructor(
    private readonly geoService: GeoService,
    private readonly leadWorkflow: GeoLeadWorkflowService,
  ) {}

  // ============================================================
  // Public Geo Endpoints
  // ============================================================

  @Public()
  @Get('hierarchy')
  async getHierarchy(
    @Query('type') type?: string,
    @Query('parentId') parentId?: string,
  ) {
    return this.geoService.getGeoHierarchy(type, parentId);
  }

  @Public()
  @Get('path/:id')
  async getPath(@Param('id', ParseUUIDPipe) id: string) {
    return this.geoService.getGeoPath(id);
  }

  @Public()
  @Get('entities/:id')
  async getEntity(@Param('id', ParseUUIDPipe) id: string) {
    const entity = await this.geoService.getGeoEntity(id);
    if (!entity) throw new NotFoundException('Geo entity not found');
    return entity;
  }

  @Public()
  @Get('listings')
  async searchListings(@Query() query: any) {
    const paging = parsePagination(query);
    return this.geoService.searchListings({
      ...normalizeGeoFilters({ type: query.type, parentId: query.parentId, search: query.q,
        listingType: query.listingType, purpose: query.purpose, minPrice: query.minPrice,
        maxPrice: query.maxPrice, zoningType: query.zoningType }),
      page: paging.page, limit: paging.limit,
    });
  }

  @Public()
  @Get('listings/:id')
  async getListing(@Param('id', ParseUUIDPipe) id: string) {
    const listing = await this.geoService.getListing(id);
    if (!listing) throw new NotFoundException('Geo listing not found');
    return listing;
  }

  // ============================================================
  // Authenticated Geo Entity CRUD
  // ============================================================

  @Post('entities')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.SUPER_ADMIN, Role.PLATFORM_ADMIN, Role.PLATFORM_OPERATIONS)
  async createEntity(@Body() body: any) {
    return this.geoService.createGeoEntity(body);
  }

  @Put('entities/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.SUPER_ADMIN, Role.PLATFORM_ADMIN, Role.PLATFORM_OPERATIONS)
  async updateEntity(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.geoService.updateGeoEntity(id, body);
  }

  @Delete('entities/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.SUPER_ADMIN, Role.PLATFORM_ADMIN, Role.PLATFORM_OPERATIONS)
  async deleteEntity(@Param('id', ParseUUIDPipe) id: string) {
    await this.geoService.deleteGeoEntity(id);
    return { message: 'Geo entity deleted successfully' };
  }

  // ============================================================
  // Authenticated Listing CRUD
  // ============================================================

  @Get('my/listings')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.OWNER, Role.WORKSPACE_OWNER, Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER,
    Role.PLATFORM_ADMIN, Role.SUPER_ADMIN)
  async myListings(@Req() req: any, @Query() query: any) {
    const { page, limit } = parsePagination(query);
    return this.geoService.myListings(req.user.organization_id, page, limit);
  }

  @Get('my/members')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.OWNER, Role.WORKSPACE_OWNER, Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER,
    Role.PLATFORM_ADMIN, Role.SUPER_ADMIN)
  async myMembers(@Req() req: any) {
    return this.geoService.workspaceMembers(req.user.organization_id);
  }

  @Post('listings')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(
    Role.OWNER,
    Role.WORKSPACE_OWNER,
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.PLATFORM_ADMIN,
    Role.SUPER_ADMIN,
  )
  async createListing(@Body() body: any, @Req() req: any) {
    return this.geoService.createListing(
      { ...body, organization_id: req.user.organization_id },
      req.user.id,
      req.user.organization_id,
    );
  }

  @Put('listings/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(
    Role.OWNER,
    Role.WORKSPACE_OWNER,
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.PLATFORM_ADMIN,
    Role.SUPER_ADMIN,
  )
  async updateListing(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.geoService.updateListing(
      id,
      body,
      req.user.id,
      req.user.organization_id,
      req.user.role,
    );
  }

  @Delete('listings/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(
    Role.OWNER,
    Role.WORKSPACE_OWNER,
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.PLATFORM_ADMIN,
    Role.SUPER_ADMIN,
  )
  async deleteListing(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    await this.geoService.deleteListing(
      id,
      req.user.id,
      req.user.organization_id,
      req.user.role,
    );
    return { message: 'Listing deleted successfully' };
  }

  // ============================================================
  // Leads
  // ============================================================

  @Public()
  @Post('listings/:id/leads')
  async submitLead(
    @Param('id', ParseUUIDPipe) listingId: string,
    @Body() body: any,
  ) {
    const lead = await this.geoService.submitLead({ ...body, geo_listing_id: listingId });
    return { id: lead.id, status: lead.status, created_at: lead.created_at };
  }

  @Get('listings/:id/leads')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(
    Role.OWNER,
    Role.WORKSPACE_OWNER,
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.PLATFORM_ADMIN,
    Role.SUPER_ADMIN,
  )
  async getLeads(
    @Param('id', ParseUUIDPipe) listingId: string,
    @Req() req: any,
  ) {
    return this.geoService.getListingLeads(
      listingId,
      req.user.organization_id,
      req.user.role,
    );
  }

  // ============================================================
  // Radius Search
  // ============================================================

  @Public()
  @Post('listings/radius')
  @UseGuards(FeatureFlagGuard)
  @RequiresFeatureFlag('geo_route_optimization')
  async radiusSearch(
    @Body()
    body: {
      center_lat: number;
      center_lng: number;
      radius_km: number;
      type?: string;
      listing_type?: string;
    },
  ) {
    return { results: await this.geoService.radiusSearch(body) };
  }

  // ============================================================
  // Geocoding
  // ============================================================

  @Public()
  @Get('geocode')
  async geocode(@Query('address') address: string) {
    return this.geoService.geocode(address);
  }

  @Public()
  @Get('reverse-geocode')
  async reverseGeocode(@Query('lat') lat: string, @Query('lng') lng: string) {
    return this.geoService.reverseGeocode(parseFloat(lat), parseFloat(lng));
  }

  // ============================================================
  // Lead Workflow
  // ============================================================

  @Get('my/leads')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.OWNER, Role.WORKSPACE_OWNER, Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER,
    Role.PLATFORM_ADMIN, Role.SUPER_ADMIN)
  async leadInbox(@Req() req: any, @Query() query: any) {
    const { page, limit } = parsePagination(query);
    return this.leadWorkflow.inbox(req.user.organization_id, req.user.id, {
      page, limit, status: query.status, mine: query.mine === 'true', due: query.due === 'true',
    });
  }

  @Get('leads/:id/workflow')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.OWNER, Role.WORKSPACE_OWNER, Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER,
    Role.PLATFORM_ADMIN, Role.SUPER_ADMIN)
  async leadWorkflowDetail(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    return this.leadWorkflow.detail(req.user.organization_id, id);
  }

  @Put('leads/:id/workflow')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.OWNER, Role.WORKSPACE_OWNER, Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER,
    Role.PLATFORM_ADMIN, Role.SUPER_ADMIN)
  async updateLeadWorkflow(
    @Param('id', ParseUUIDPipe) id: string, @Body() body: any, @Req() req: any,
  ) {
    return this.leadWorkflow.update(req.user.organization_id, req.user.id, id, body);
  }

  @Post('leads/:id/qualify')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(
    Role.OWNER,
    Role.WORKSPACE_OWNER,
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.PLATFORM_ADMIN,
    Role.SUPER_ADMIN,
  )
  async qualifyLead(
    @Param('id', ParseUUIDPipe) id: string,
    @Body()
    body: {
      score: number;
      status: 'qualified' | 'unqualified' | 'follow_up';
      notes?: string;
    },
    @Req() req: any,
  ) {
    return this.geoService.qualifyLead(
      id,
      body,
      req.user.id,
      req.user.organization_id,
      req.user.role,
    );
  }

  @Post('leads/:id/assign')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(
    Role.OWNER,
    Role.WORKSPACE_OWNER,
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.PLATFORM_ADMIN,
    Role.SUPER_ADMIN,
  )
  async assignLead(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { assignee_user_id: string },
    @Req() req: any,
  ) {
    requireFields(body, ['assignee_user_id']);
    requireUuid(body.assignee_user_id, 'assignee_user_id');
    return this.geoService.assignLead(
      id,
      body.assignee_user_id,
      req.user.id,
      req.user.organization_id,
      req.user.role,
    );
  }

  @Get('leads/by-status/:status')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(
    Role.OWNER,
    Role.WORKSPACE_OWNER,
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.PLATFORM_ADMIN,
    Role.SUPER_ADMIN,
  )
  async leadsByStatus(@Req() req: any, @Param('status') status: string) {
    return this.geoService.getLeadsByStatus(req.user.organization_id, status);
  }

  // ============================================================
  // Saved Searches
  // ============================================================

  @Post('saved-searches')
  @UseGuards(JwtAuthGuard)
  async saveSearch(
    @Body() body: { name: string; filters: any },
    @Req() req: any,
  ) {
    requireFields(body, ['name', 'filters']);
    if (
      !body.filters ||
      typeof body.filters !== 'object' ||
      Array.isArray(body.filters)
    ) {
      throw new BadRequestException('filters must be an object');
    }
    return this.geoService.saveSearch(
      req.user.id,
      requireString(body.name, 'name', { min: 1, max: 200 }),
      body.filters,
    );
  }

  @Get('saved-searches')
  @UseGuards(JwtAuthGuard)
  async listSavedSearches(@Req() req: any) {
    return this.geoService.listSavedSearches(req.user.id);
  }

  @Put('saved-searches/:id')
  @UseGuards(JwtAuthGuard)
  async updateSavedSearch(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    if (!body || typeof body !== 'object' || Array.isArray(body) ||
        !['name', 'filters', 'alert_enabled'].some((key) => body[key] !== undefined))
      throw new BadRequestException('Provide name, filters or alert_enabled');
    return this.geoService.updateSavedSearch(req.user.id, id, {
      name: body.name, filters: body.filters, alert_enabled: body.alert_enabled,
    });
  }

  @Post('saved-searches/:id/retry')
  @UseGuards(JwtAuthGuard)
  async retrySavedSearchAlert(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.geoService.retrySavedSearchAlert(req.user.id, id);
  }

  @Delete('saved-searches/:id')
  @UseGuards(JwtAuthGuard)
  async deleteSavedSearch(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const deleted = await this.geoService.deleteSavedSearch(req.user.id, id);
    if (!deleted) throw new NotFoundException('Saved search not found');
    return { deleted: true, id };
  }

  // ============================================================
  // Verification
  // ============================================================

  @Post('listings/:id/verify')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.PLATFORM_ADMIN)
  async verifyListing(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { verified: boolean; notes?: string },
    @Req() req: any,
  ) {
    return this.geoService.verifyListing(id, req.user.id, body, {
      organizationId: req.user.organization_id,
      role: req.user.role,
    });
  }
}
