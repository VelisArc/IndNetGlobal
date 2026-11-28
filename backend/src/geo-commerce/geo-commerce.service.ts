import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource, In, TreeRepository } from 'typeorm';
import { LandListingEntity, LandListingType, LandListingStatus, LandZoneType } from './entities/land-listing.entity';
import { AreaHierarchyEntity, AreaType } from './entities/area-hierarchy.entity';
import { GeoBoundaryEntity, BoundaryType, BoundarySource } from './entities/geo-boundary.entity';
import { ContactRequestEntity, ContactRequestType, ContactRequestStatus, ContactPriority } from './entities/contact-request.entity';
import { GeoSearchLogEntity, GeoSearchType } from './entities/geo-search-log.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { Category } from '../catalog/entities/category.entity';
import { GeoJsonFeatureCollection, MapService } from './services/map.service';
import { GeoSearchService } from './services/geo-search.service';
import { GeoAnalyticsService } from './services/geo-analytics.service';
import { AuditService } from '../audit/audit.service';
import { NotificationService } from '../notifications/services/notification.service';

@Injectable()
export class GeoCommerceService {
  private readonly logger = new Logger(GeoCommerceService.name);

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    @InjectRepository(LandListingEntity)
    private readonly landListingRepo: Repository<LandListingEntity>,
    @InjectRepository(AreaHierarchyEntity)
    private readonly areaRepo: TreeRepository<AreaHierarchyEntity>,
    @InjectRepository(GeoBoundaryEntity)
    private readonly boundaryRepo: Repository<GeoBoundaryEntity>,
    @InjectRepository(ContactRequestEntity)
    private readonly contactRepo: Repository<ContactRequestEntity>,
    @InjectRepository(GeoSearchLogEntity)
    private readonly searchLogRepo: Repository<GeoSearchLogEntity>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Category)
    private readonly categoryRepo: Repository<Category>,
    private readonly mapService: MapService,
    private readonly geoSearchService: GeoSearchService,
    private readonly analytics: GeoAnalyticsService,
    private readonly auditService: AuditService,
    private readonly notificationService: NotificationService,
  ) {}

  // ============================================================
  // Land Listings
  // ============================================================

  async createLandListing(dto: {
    organization_id: string;
    created_by: string;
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
  }): Promise<LandListingEntity> {
    // Calculate price per sqm if price and area provided
    let price_per_sqm = dto.price && dto.area_sqm ? dto.price / dto.area_sqm : undefined;

    const listing = this.landListingRepo.create({
      ...dto,
      price_per_sqm,
      country: dto.country || 'India',
      status: LandListingStatus.DRAFT,
    });

    const saved = await this.landListingRepo.save(listing);

    await this.auditService.log({
      organization_id: dto.organization_id,
      actor_id: dto.created_by,
      action: 'land_listing.create',
      resource_type: 'land_listing',
      resource_id: saved.id,
      metadata: { title: saved.title, listing_type: saved.listing_type, area_sqm: saved.area_sqm },
    });

    return saved;
  }

  async searchLandListings(
    organizationId: string,
    params: {
      listing_type?: LandListingType;
      zone_type?: LandZoneType;
      status?: LandListingStatus;
      state?: string;
      city?: string;
      price_min?: number;
      price_max?: number;
      area_min?: number;
      area_max?: number;
      location?: { lat: number; lng: number; radius_km: number };
      sort_by?: 'price_asc' | 'price_desc' | 'area_asc' | 'area_desc' | 'newest' | 'price_per_sqm';
      page: number;
      limit: number;
    },
  ): Promise<{ items: LandListingEntity[]; total: number }> {
    const query = this.landListingRepo
      .createQueryBuilder('ll')
      .where('ll.organization_id = :orgId', { orgId: organizationId });

    if (params.listing_type) query.andWhere('ll.listing_type = :listing_type', { listing_type: params.listing_type });
    if (params.zone_type) query.andWhere('ll.zone_type = :zone_type', { zone_type: params.zone_type });
    if (params.status) query.andWhere('ll.status = :status', { status: params.status });
    if (params.state) query.andWhere('ll.state ILIKE :state', { state: `%${params.state}%` });
    if (params.city) query.andWhere('ll.city ILIKE :city', { city: `%${params.city}%` });
    if (params.price_min !== undefined) query.andWhere('ll.price >= :price_min', { price_min: params.price_min });
    if (params.price_max !== undefined) query.andWhere('ll.price <= :price_max', { price_max: params.price_max });
    if (params.area_min !== undefined) query.andWhere('ll.area_sqm >= :area_min', { area_min: params.area_min });
    if (params.area_max !== undefined) query.andWhere('ll.area_sqm <= :area_max', { area_max: params.area_max });

    // Location-based search
    if (params.location) {
      const { lat, lng, radius_km } = params.location;
      query.andWhere(
        `(6371 * acos(cos(radians(:lat)) * cos(radians(ll.location_lat)) * cos(radians(ll.location_lng) - radians(:lng)) + sin(radians(:lat)) * sin(radians(ll.location_lat)))) <= :radius`,
        { lat, lng, radius: radius_km },
      );
    }

    // Sorting
    const sortMap = {
      price_asc: 'll.price ASC NULLS LAST',
      price_desc: 'll.price DESC NULLS FIRST',
      area_asc: 'll.area_sqm ASC',
      area_desc: 'll.area_sqm DESC',
      newest: 'll.created_at DESC',
      price_per_sqm: 'll.price_per_sqm ASC NULLS LAST',
    };
    query.orderBy(sortMap[params.sort_by || 'newest']);

    const [items, total] = await query
      .skip((params.page - 1) * params.limit)
      .take(params.limit)
      .getManyAndCount();

    return { items, total };
  }

  async getLandListing(organizationId: string, id: string): Promise<LandListingEntity> {
    const listing = await this.landListingRepo.findOne({
      where: { id, organization_id: organizationId },
      relations: ['category', 'creator', 'organization'],
    });
    if (!listing) throw new NotFoundException('Land listing not found');

    // Increment view count
    await this.landListingRepo.update(id, { views: listing.views + 1 });

    return listing;
  }

  async updateLandListing(
    organizationId: string,
    id: string,
    dto: Partial<{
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
  ): Promise<LandListingEntity> {
    const listing = await this.getLandListing(organizationId, id);

    const allowedFields: Array<keyof LandListingEntity> = [
      'title',
      'description',
      'status',
      'price',
      'price_negotiable',
      'is_featured',
      'expires_at',
      'images',
      'documents',
    ];

    for (const key of allowedFields) {
      if (dto[key] !== undefined) (listing as any)[key] = dto[key];
    }

    if (dto.price !== undefined && listing.area_sqm) {
      listing.price_per_sqm = dto.price / listing.area_sqm;
    }

    const saved = await this.landListingRepo.save(listing);

    await this.auditService.log({
      organization_id: organizationId,
      action: 'land_listing.update',
      resource_type: 'land_listing',
      resource_id: id,
      metadata: dto,
    });

    return saved;
  }

  async deleteLandListing(organizationId: string, id: string): Promise<void> {
    const listing = await this.getLandListing(organizationId, id);
    await this.landListingRepo.remove(listing);

    await this.auditService.log({
      organization_id: organizationId,
      action: 'land_listing.delete',
      resource_type: 'land_listing',
      resource_id: id,
    });
  }

  async publishLandListing(organizationId: string, id: string): Promise<LandListingEntity> {
    const listing = await this.getLandListing(organizationId, id);

    if (listing.status !== LandListingStatus.DRAFT) {
      throw new BadRequestException('Only draft listings can be published');
    }

    listing.status = LandListingStatus.ACTIVE;
    listing.published_at = new Date();

    const saved = await this.landListingRepo.save(listing);

    await this.auditService.log({
      organization_id: organizationId,
      action: 'land_listing.publish',
      resource_type: 'land_listing',
      resource_id: id,
    });

    return saved;
  }

  // ============================================================
  // Contact Requests
  // ============================================================

  async createContactRequest(
    organizationId: string,
    landListingId: string,
    dto: {
      buyer_id: string;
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
  ): Promise<ContactRequestEntity> {
    const listing = await this.landListingRepo.findOne({ where: { id: landListingId } });
    if (!listing) throw new NotFoundException('Land listing not found');

    const contact = this.contactRepo.create({
      ...dto,
      land_listing_id: landListingId,
      organization_id: organizationId,
      seller_id: listing.created_by,
      request_type: dto.request_type || ContactRequestType.INQUIRY,
      priority: dto.priority || ContactPriority.MEDIUM,
      status: ContactRequestStatus.PENDING,
    });

    const saved = await this.contactRepo.save(contact);

    // Notify seller
    await this.notificationService.sendNotification({
      organization_id: organizationId,
      user_ids: [listing.created_by],
      type: 'land_listing_inquiry',
      title: `New inquiry for ${listing.title}`,
      message: `You have a new ${dto.request_type || 'inquiry'} for your land listing`,
      priority: 'high',
      channels: ['email', 'in_app'],
      metadata: { contact_request_id: saved.id, land_listing_id: landListingId },
    });

    // Increment inquiry count
    await this.landListingRepo.update(landListingId, { inquiries: listing.inquiries + 1 });

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: dto.buyer_id,
      action: 'contact_request.create',
      resource_type: 'contact_request',
      resource_id: saved.id,
      metadata: { land_listing_id: landListingId, request_type: dto.request_type },
    });

    return saved;
  }

  async getContactRequests(
    organizationId: string,
    landListingId: string,
    status?: ContactRequestStatus,
    page = 1,
    limit = 20,
  ): Promise<{ items: ContactRequestEntity[]; total: number }> {
    const where: any = { land_listing_id: landListingId, organization_id: organizationId };
    if (status) where.status = status;

    const [items, total] = await this.contactRepo.findAndCount({
      where,
      order: { created_at: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
      relations: ['buyer', 'seller', 'assigned_agent'],
    });

    return { items, total };
  }

  async updateContactRequest(
    organizationId: string,
    contactId: string,
    dto: Partial<{
      status: ContactRequestStatus;
      priority: ContactPriority;
      assigned_agent_id: string;
      negotiation_history: Record<string, any>[];
    }>,
  ): Promise<ContactRequestEntity> {
    const contact = await this.contactRepo.findOne({
      where: { id: contactId, organization_id: organizationId },
    });
    if (!contact) throw new NotFoundException('Contact request not found');

    const allowedFields: Array<keyof ContactRequestEntity> = [
      'status',
      'priority',
      'assigned_agent_id',
      'negotiation_history',
    ];

    for (const key of allowedFields) {
      if (dto[key] !== undefined) (contact as any)[key] = dto[key];
    }

    if (dto.status && dto.status !== contact.status) {
      if (dto.status === ContactRequestStatus.CONTACTED) contact.contacted_at = new Date();
      if (dto.status === ContactRequestStatus.CLOSED) contact.closed_at = new Date();
    }

    const saved = await this.contactRepo.save(contact);

    await this.auditService.log({
      organization_id: organizationId,
      action: 'contact_request.update',
      resource_type: 'contact_request',
      resource_id: contactId,
      metadata: dto,
    });

    return saved;
  }

  // ============================================================
  // Area Hierarchy
  // ============================================================

  async getAreaHierarchy(params: {
    parent_id?: string;
    area_type?: AreaType;
    level?: number;
    code?: string;
    include_children: boolean;
  }): Promise<AreaHierarchyEntity[]> {
    if (params.parent_id) {
      const parent = await this.areaRepo.findOne({ where: { id: params.parent_id } });
      if (!parent) throw new NotFoundException('Parent area not found');

      if (params.include_children) {
        return this.areaRepo.findDescendants(parent);
      }
      return this.areaRepo.find({ where: { parent_id: params.parent_id }, order: { sort_order: 'ASC', name: 'ASC' } });
    }

    if (params.code) {
      const area = await this.areaRepo.findOne({ where: { code: params.code } });
      if (!area) throw new NotFoundException('Area not found');
      if (params.include_children) {
        return this.areaRepo.findDescendants(area);
      }
      return [area];
    }

    // Get root areas
    const roots = await this.areaRepo.find({
      where: { parent_id: null, is_active: true },
      order: { sort_order: 'ASC', name: 'ASC' },
    });

    if (params.include_children) {
      const allDescendants: AreaHierarchyEntity[] = [];
      for (const root of roots) {
        const descendants = await this.areaRepo.findDescendants(root);
        allDescendants.push(...descendants);
      }
      return allDescendants;
    }

    return roots;
  }

  async searchAreas(
    query: string,
    params: { area_type?: AreaType; state_code?: string; limit: number },
  ): Promise<AreaHierarchyEntity[]> {
    const qb = this.areaRepo
      .createQueryBuilder('a')
      .where('(a.name ILIKE :query OR a.name_local ILIKE :query OR a.code ILIKE :query)', { query: `%${query}%` })
      .andWhere('a.is_active = :active', { active: true });

    if (params.area_type) qb.andWhere('a.area_type = :area_type', { area_type: params.area_type });
    if (params.state_code) qb.andWhere('a.state_code = :state_code', { state_code: params.state_code });

    return qb.orderBy('a.level', 'ASC').addOrderBy('a.sort_order', 'ASC').limit(params.limit).getMany();
  }

  async getArea(id: string): Promise<AreaHierarchyEntity> {
    const area = await this.areaRepo.findOne({ where: { id } });
    if (!area) throw new NotFoundException('Area not found');
    return area;
  }

  async getAreaChildren(id: string, areaType?: AreaType): Promise<AreaHierarchyEntity[]> {
    const area = await this.getArea(id);
    const children = await this.areaRepo.find({
      where: { parent_id: id, is_active: true, ...(areaType ? { area_type: areaType } : {}) },
      order: { sort_order: 'ASC', name: 'ASC' },
    });
    return children;
  }

  async getAreaAncestors(id: string): Promise<AreaHierarchyEntity[]> {
    const area = await this.getArea(id);
    return this.areaRepo.findAncestors(area);
  }

  // ============================================================
  // Geo Boundaries
  // ============================================================

  async getBoundaries(params: {
    area_hierarchy_id?: string;
    boundary_type?: BoundaryType;
    source?: BoundarySource;
    bbox?: number[]; // [minLng, minLat, maxLng, maxLat]
  }): Promise<GeoBoundaryEntity[]> {
    const qb = this.boundaryRepo.createQueryBuilder('b').where('b.is_valid = :valid', { valid: true });

    if (params.area_hierarchy_id) qb.andWhere('b.area_hierarchy_id = :id', { id: params.area_hierarchy_id });
    if (params.boundary_type) qb.andWhere('b.boundary_type = :type', { type: params.boundary_type });
    if (params.source) qb.andWhere('b.source = :source', { source: params.source });

    if (params.bbox) {
      const [minLng, minLat, maxLng, maxLat] = params.bbox;
      qb.andWhere(
        `b.bbox @> ST_MakeEnvelope(${minLng}, ${minLat}, ${maxLng}, ${maxLat}, 4326)`,
      );
    }

    return qb.limit(100).getMany();
  }

  async getBoundary(id: string): Promise<GeoBoundaryEntity> {
    const boundary = await this.boundaryRepo.findOne({ where: { id } });
    if (!boundary) throw new NotFoundException('Boundary not found');
    return boundary;
  }

  // ============================================================
  // Map Services (delegates to MapService)
  // ============================================================

  async getMapTile(z: number, x: number, y: number, layers?: string[]): Promise<Buffer> {
    return this.mapService.getTile(z, x, y, layers);
  }

  async getMapFeatures(
    bbox: number[],
    layers?: string[],
    zoom = 14,
  ): Promise<GeoJsonFeatureCollection> {
    return this.mapService.getFeatures(bbox, layers, zoom);
  }

  // ============================================================
  // Geo Search (delegates to GeoSearchService)
  // ============================================================

  async geoSearch(params: {
    organization_id: string;
    user_id: string;
    query: string;
    search_type: GeoSearchType;
    location?: { lat: number; lng: number };
    radius_km?: number;
    bbox?: number[];
    filters?: Record<string, any>;
    page: number;
    limit: number;
  }): Promise<{ items: any[]; total: number }> {
    // Log search
    const startTime = Date.now();
    const searchLog = this.searchLogRepo.create({
      organization_id: params.organization_id,
      user_id: params.user_id,
      query: params.query,
      search_type: params.search_type,
      location: params.location,
      filters: params.filters || {},
      page_number: params.page,
      page_size: params.limit,
    });
    await this.searchLogRepo.save(searchLog);

    const results = await this.geoSearchService.search(params);

    // Update search log with results
    await this.searchLogRepo.update(searchLog.id, {
      results_count: results.total,
      duration_ms: Date.now() - startTime,
    });

    return results;
  }

  // ============================================================
  // Analytics
  // ============================================================

  async getLandListingAnalytics(
    organizationId: string,
    params: { date_from?: Date; date_to?: Date; state?: string; zone_type?: LandZoneType },
  ): Promise<any> {
    return this.analytics.getLandListingAnalytics(organizationId, params);
  }

  async getAreaAnalytics(params: { area_type?: AreaType; state_code?: string }): Promise<any> {
    return this.analytics.getAreaAnalytics(params);
  }
}
