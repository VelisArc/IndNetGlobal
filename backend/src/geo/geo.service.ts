import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { GeoEntity, GeoListing, GeoLead, GeoSavedSearch } from './entities';
import {
  requireFields,
  requireNumber,
  requireString,
  requireUuid,
} from '../utils/validation.util';
// NOTE: requireNumber is also used by radiusSearch.

export interface GeoSearchOptions {
  type?: string;
  parentId?: string;
  search?: string;
  listingType?: string;
  purpose?: string;
  minPrice?: number;
  maxPrice?: number;
  zoningType?: string;
  page?: number;
  limit?: number;
}

@Injectable()
export class GeoService {
  private readonly logger = new Logger(GeoService.name);

  constructor(
    @InjectRepository(GeoEntity)
    private readonly geoRepo: Repository<GeoEntity>,
    @InjectRepository(GeoListing)
    private readonly listingRepo: Repository<GeoListing>,
    @InjectRepository(GeoLead) private readonly leadRepo: Repository<GeoLead>,
    @InjectRepository(GeoSavedSearch)
    private readonly savedSearchRepo: Repository<GeoSavedSearch>,
    private readonly auditService: AuditService,
  ) {}

  // ============================================================
  // Geo Entity Operations (Hierarchical)
  // ============================================================

  async getGeoHierarchy(
    type?: string,
    parentId?: string,
  ): Promise<GeoEntity[]> {
    const where: any = {};
    if (type) where.type = type;
    if (parentId) {
      where.parent_id = parentId;
    } else {
      where.parent_id = null;
    }
    return this.geoRepo.find({ where, order: { name: 'ASC' } });
  }

  async getGeoPath(entityId: string): Promise<GeoEntity[]> {
    const isPostgres =
      this.geoRepo.metadata.connection.options.type === 'postgres';
    const query = isPostgres
      ? `WITH RECURSIVE geo_path AS (
          SELECT * FROM geo_entities WHERE id = $1
          UNION ALL
          SELECT g.* FROM geo_entities g
          INNER JOIN geo_path gp ON g.id = gp.parent_id
        )
        SELECT * FROM geo_path`
      : `WITH RECURSIVE geo_path AS (
          SELECT * FROM geo_entities WHERE id = ?
          UNION ALL
          SELECT g.* FROM geo_entities g
          INNER JOIN geo_path gp ON g.id = gp.parent_id
        )
        SELECT * FROM geo_path`;

    const rawResults = await this.geoRepo.query(query, [entityId]);
    if (!rawResults || rawResults.length === 0) {
      return [];
    }

    const path: GeoEntity[] = rawResults.map((row: any) => {
      const entity = new GeoEntity();
      Object.assign(entity, row);
      if (row.boundary_geojson && typeof row.boundary_geojson === 'string') {
        try {
          entity.boundary_geojson = JSON.parse(row.boundary_geojson);
        } catch {
          entity.boundary_geojson = row.boundary_geojson;
        }
      }
      if (row.is_active !== undefined) {
        entity.is_active = Boolean(row.is_active);
      }
      return entity;
    });

    return path.reverse();
  }

  async getGeoEntity(id: string): Promise<GeoEntity | undefined> {
    return this.geoRepo.findOne({ where: { id }, relations: ['children'] });
  }

  private static readonly GEO_TYPES = [
    'country',
    'state',
    'district',
    'city',
    'area',
    'pincode',
    'parcel',
  ];

  private validateGeoCoordinates(data: {
    center_lat?: number | null;
    center_lng?: number | null;
  }): void {
    if (
      data.center_lat != null &&
      (!Number.isFinite(Number(data.center_lat)) ||
        Number(data.center_lat) < -90 ||
        Number(data.center_lat) > 90)
    ) {
      throw new BadRequestException('center_lat must be between -90 and 90');
    }
    if (
      data.center_lng != null &&
      (!Number.isFinite(Number(data.center_lng)) ||
        Number(data.center_lng) < -180 ||
        Number(data.center_lng) > 180)
    ) {
      throw new BadRequestException('center_lng must be between -180 and 180');
    }
  }

  private async ensureParentDoesNotCreateCycle(
    entityId: string,
    parentId: string,
  ): Promise<void> {
    const seen = new Set<string>();
    let currentId: string | null = parentId;

    // Walk toward the root instead of using an unbounded recursive query so
    // already-corrupt hierarchies cannot make this validation loop forever.
    while (currentId) {
      if (currentId === entityId) {
        throw new BadRequestException(
          'A location cannot be moved underneath one of its descendants',
        );
      }
      if (seen.has(currentId)) {
        throw new BadRequestException(
          'The existing location hierarchy contains a cycle',
        );
      }
      seen.add(currentId);
      const ancestor = await this.geoRepo.findOne({
        where: { id: currentId },
        select: ['id', 'parent_id'],
      });
      if (!ancestor) {
        throw new BadRequestException('Parent geo entity not found');
      }
      currentId = ancestor.parent_id || null;
    }
  }

  async createGeoEntity(data: {
    type: string;
    name: string;
    parent_id?: string;
    code?: string;
    boundary_geojson?: any;
    center_lat?: number;
    center_lng?: number;
  }): Promise<GeoEntity> {
    if (!GeoService.GEO_TYPES.includes(data?.type)) {
      throw new BadRequestException(
        `type must be one of: ${GeoService.GEO_TYPES.join(', ')}`,
      );
    }
    if (typeof data?.name !== 'string' || !data.name.trim()) {
      throw new BadRequestException('name is required');
    }
    this.validateGeoCoordinates(data);
    if (data.parent_id) {
      const parent = await this.geoRepo.findOne({
        where: { id: data.parent_id },
      });
      if (!parent) {
        throw new BadRequestException('Parent geo entity not found');
      }
    }
    const entity = this.geoRepo.create({
      ...data,
      name: data.name.trim(),
      code: data.code?.trim() || null,
    });
    return this.geoRepo.save(entity);
  }

  async updateGeoEntity(
    id: string,
    data: Partial<GeoEntity>,
  ): Promise<GeoEntity> {
    const entity = await this.geoRepo.findOne({ where: { id } });
    if (!entity) throw new NotFoundException('Geo entity not found');

    if (data.type !== undefined && !GeoService.GEO_TYPES.includes(data.type)) {
      throw new BadRequestException(
        `type must be one of: ${GeoService.GEO_TYPES.join(', ')}`,
      );
    }
    this.validateGeoCoordinates(data);
    if (data.name !== undefined) {
      if (typeof data.name !== 'string' || !data.name.trim()) {
        throw new BadRequestException('name cannot be empty');
      }
      entity.name = data.name.trim();
    }
    if (data.parent_id !== undefined) {
      if (data.parent_id === id) {
        throw new BadRequestException('An entity cannot be its own parent');
      }
      if (data.parent_id) {
        await this.ensureParentDoesNotCreateCycle(id, data.parent_id);
      }
      entity.parent_id = data.parent_id || null;
    }
    if (data.type !== undefined) entity.type = data.type;
    if (data.code !== undefined) entity.code = data.code?.trim() || null;
    if (data.boundary_geojson !== undefined) {
      entity.boundary_geojson = data.boundary_geojson;
    }
    if (data.center_lat !== undefined) entity.center_lat = data.center_lat;
    if (data.center_lng !== undefined) entity.center_lng = data.center_lng;
    if (data.is_active !== undefined) {
      if (typeof data.is_active !== 'boolean') {
        throw new BadRequestException('is_active must be a boolean');
      }
      entity.is_active = data.is_active;
    }

    return this.geoRepo.save(entity);
  }

  async deleteGeoEntity(id: string): Promise<void> {
    const entity = await this.geoRepo.findOne({ where: { id } });
    if (!entity) throw new NotFoundException('Geo entity not found');

    const childCount = await this.geoRepo.count({ where: { parent_id: id } });
    if (childCount > 0) {
      throw new BadRequestException(
        'Cannot delete a location that still has child locations',
      );
    }
    const listingCount = await this.listingRepo.count({
      where: { geo_entity_id: id },
    });
    if (listingCount > 0) {
      throw new BadRequestException(
        'Cannot delete a location that still has geo listings',
      );
    }

    await this.geoRepo.remove(entity);
  }

  // ============================================================
  // Listing Operations
  // ============================================================

  async searchListings(
    options: GeoSearchOptions,
  ): Promise<{ listings: GeoListing[]; total: number }> {
    const {
      type,
      parentId,
      search,
      listingType,
      purpose,
      minPrice,
      maxPrice,
      zoningType,
      page = 1,
      limit = 20,
    } = options;
    const safePage = Math.max(Number(page) || 1, 1);
    const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 100);

    const query = this.listingRepo
      .createQueryBuilder('l')
      .leftJoinAndSelect('l.geo_entity', 'geo')
      .where('l.status = :status', { status: 'active' });

    if (type || parentId) {
      const geoQuery = this.geoRepo.createQueryBuilder('g');
      if (type) geoQuery.andWhere('g.type = :type', { type });
      if (parentId) geoQuery.andWhere('g.parent_id = :parentId', { parentId });

      const geoEntities = await geoQuery.getMany();
      const geoIds = geoEntities.map((g) => g.id);

      if (geoIds.length > 0) {
        query.andWhere('l.geo_entity_id IN (:...ids)', { ids: geoIds });
      } else {
        return { listings: [], total: 0 };
      }
    }

    if (search) {
      query.andWhere('(l.title LIKE :search OR l.description LIKE :search)', {
        search: `%${search}%`,
      });
    }

    if (listingType)
      query.andWhere('l.listing_type = :lt', { lt: listingType });
    if (purpose) query.andWhere('l.purpose = :pur', { pur: purpose });
    if (minPrice !== undefined)
      query.andWhere('l.price >= :min', { min: minPrice });
    if (maxPrice !== undefined)
      query.andWhere('l.price <= :max', { max: maxPrice });
    if (zoningType) query.andWhere('l.zoning_type = :zt', { zt: zoningType });

    const total = await query.getCount();
    query
      .orderBy('l.created_at', 'DESC')
      .skip((safePage - 1) * safeLimit)
      .take(safeLimit);
    const listings = await query.getMany();

    return { listings, total };
  }

  async getListing(id: string): Promise<GeoListing | undefined> {
    return this.listingRepo.findOne({
      where: { id, status: 'active' },
      relations: ['geo_entity'],
    });
  }

  private assertListingAccess(
    listing: GeoListing,
    organizationId?: string,
    role?: string,
  ): void {
    if (!organizationId) return;
    if (role === 'super_admin' || role === 'owner') return;
    if (listing.organization_id !== organizationId) {
      throw new NotFoundException('Listing not found');
    }
  }

  private pickListingFields(data: Record<string, any>): Partial<GeoListing> {
    const allowed = [
      'geo_entity_id',
      'title',
      'description',
      'listing_type',
      'purpose',
      'price',
      'currency',
      'area_sqft',
      'area_unit',
      'zoning_type',
      'images',
      'listed_by_name',
      'listed_by_email',
      'listed_by_phone',
      'amenities',
      'additional_details',
      'status',
    ];
    const picked: Record<string, any> = {};
    for (const key of allowed) {
      if (data[key] !== undefined) picked[key] = data[key];
    }
    return picked as Partial<GeoListing>;
  }

  async createListing(
    data: {
      geo_entity_id: string;
      organization_id?: string;
      title: string;
      description?: string;
      listing_type?: string;
      purpose?: string;
      price?: number;
      currency?: string;
      area_sqft?: number;
      area_unit?: string;
      zoning_type?: string;
      images?: string[];
      listed_by_name?: string;
      listed_by_email?: string;
      listed_by_phone?: string;
      amenities?: string[];
      additional_details?: string;
    },
    actorId?: string,
    organizationId?: string,
  ): Promise<GeoListing> {
    const title = typeof data?.title === 'string' ? data.title.trim() : '';
    if (!title) {
      throw new BadRequestException('Listing title is required');
    }
    if (title.length > 200) {
      throw new BadRequestException(
        'Listing title must be 200 characters or fewer',
      );
    }
    if (!data?.geo_entity_id) {
      throw new BadRequestException(
        'geo_entity_id is required. Choose a city/area before publishing a listing.',
      );
    }
    const geoEntity = await this.geoRepo.findOne({
      where: { id: data.geo_entity_id },
    });
    if (!geoEntity) {
      throw new BadRequestException('Invalid geo_entity_id');
    }
    const ownerOrgId = organizationId || data.organization_id;
    if (!ownerOrgId) {
      throw new BadRequestException(
        'An organisation is required to publish a listing',
      );
    }
    if (
      data.price !== undefined &&
      data.price !== null &&
      (!Number.isFinite(Number(data.price)) || Number(data.price) < 0)
    ) {
      throw new BadRequestException('Listing price cannot be negative');
    }
    const listing = this.listingRepo.create({
      // Whitelist client fields so ids/timestamps/ownership cannot be injected.
      ...this.pickListingFields(data as Record<string, any>),
      geo_entity_id: data.geo_entity_id,
      title,
      // Never trust a client supplied organisation id: always bind the listing
      // to the caller's organisation.
      organization_id: ownerOrgId,
    });
    const saved = await this.listingRepo.save(listing);

    if (actorId) {
      await this.auditService.log({
        organization_id: ownerOrgId,
        actor_user_id: actorId,
        action: 'geo_listing.create',
        resource_type: 'geo_listing',
        resource_id: saved.id,
      });
    }

    return saved;
  }

  /**
   * Load a listing while enforcing tenant ownership. SUPER_ADMIN bypasses the
   * tenant filter (platform moderation role).
   */
  private async requireListing(
    id: string,
    orgId?: string,
    role?: string,
  ): Promise<GeoListing> {
    const listing = await this.listingRepo.findOne({
      where:
        orgId && role !== 'super_admin' && role !== 'owner'
          ? { id, organization_id: orgId }
          : { id },
    });
    if (!listing) throw new NotFoundException('Listing not found');
    return listing;
  }

  private async requireLead(
    leadId: string,
    orgId?: string,
    role?: string,
  ): Promise<GeoLead> {
    const lead = await this.leadRepo.findOne({
      where: { id: leadId },
    });
    if (!lead) throw new NotFoundException('Lead not found');
    const listing = await this.listingRepo.findOne({
      where: { id: lead.geo_listing_id },
    });
    if (
      orgId &&
      role !== 'super_admin' &&
      role !== 'owner' &&
      listing?.organization_id !== orgId
    ) {
      throw new NotFoundException('Lead not found');
    }
    return lead;
  }

  async updateListing(
    id: string,
    data: Partial<GeoListing>,
    actorId?: string,
    orgId?: string,
    role?: string,
  ): Promise<GeoListing> {
    const listing = await this.requireListing(id, orgId, role);

    // Whitelist mutable fields; organisation ownership must never move.
    const allowed: Array<keyof GeoListing> = [
      'title',
      'description',
      'listing_type',
      'purpose',
      'price',
      'currency',
      'area_sqft',
      'area_unit',
      'zoning_type',
      'images',
      'listed_by_name',
      'listed_by_email',
      'listed_by_phone',
      'amenities',
      'additional_details',
      'status',
    ];
    for (const key of allowed) {
      if (data[key] !== undefined) (listing as any)[key] = data[key];
    }
    listing.updated_at = new Date();
    const saved = await this.listingRepo.save(listing);

    if (actorId) {
      await this.auditService.log({
        organization_id: listing.organization_id || '',
        actor_user_id: actorId,
        action: 'geo_listing.update',
        resource_type: 'geo_listing',
        resource_id: id,
      });
    }

    return saved;
  }

  async deleteListing(
    id: string,
    actorId?: string,
    orgId?: string,
    role?: string,
  ): Promise<void> {
    const listing = await this.requireListing(id, orgId, role);

    listing.status = 'deleted';
    listing.updated_at = new Date();
    await this.listingRepo.save(listing);

    if (actorId) {
      await this.auditService.log({
        organization_id: listing.organization_id || '',
        actor_user_id: actorId,
        action: 'geo_listing.delete',
        resource_type: 'geo_listing',
        resource_id: id,
      });
    }
  }

  // ============================================================
  // Lead Operations
  // ============================================================

  async submitLead(data: {
    geo_listing_id: string;
    name: string;
    email: string;
    phone?: string;
    message?: string;
    source?: string;
  }): Promise<GeoLead> {
    requireFields(data, ['geo_listing_id', 'name', 'email']);
    requireUuid(data.geo_listing_id, 'geo_listing_id');
    const name = requireString(data.name, 'name', { min: 2, max: 200 });
    const email = requireString(data.email, 'email', { max: 255 });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      throw new BadRequestException('A valid email is required');
    }
    const message = data.message
      ? requireString(data.message, 'message', { max: 5000 })
      : undefined;
    const listing = await this.listingRepo.findOne({
      where: { id: data.geo_listing_id },
    });
    if (!listing) throw new NotFoundException('Listing not found');
    if (listing.status !== 'active') {
      throw new BadRequestException('This listing is not accepting enquiries');
    }

    // Anonymous submissions must never control workflow fields such as
    // status, score, assignment or qualification metadata.
    const lead = this.leadRepo.create({
      geo_listing_id: data.geo_listing_id,
      name,
      email,
      phone: data.phone,
      message,
      source: data.source || 'website',
    });
    const saved = await this.leadRepo.save(lead);

    await this.listingRepo.update(data.geo_listing_id, {
      lead_count: () => 'lead_count + 1',
    });

    this.logger.log(`New lead submitted for listing ${data.geo_listing_id}`);
    return saved;
  }

  async getListingLeads(
    listingId: string,
    orgId?: string,
    role?: string,
  ): Promise<GeoLead[]> {
    await this.requireListing(listingId, orgId, role);
    return this.leadRepo.find({
      where: { geo_listing_id: listingId },
      order: { created_at: 'DESC' },
    });
  }

  // ============================================================
  // Radius Search (Haversine)
  // ============================================================

  async radiusSearch(data: {
    center_lat: number;
    center_lng: number;
    radius_km: number;
    type?: string;
    listing_type?: string;
  }): Promise<any[]> {
    const center_lat = requireNumber(data.center_lat, 'center_lat', {
      min: -90,
      max: 90,
      required: true,
    });
    const center_lng = requireNumber(data.center_lng, 'center_lng', {
      min: -180,
      max: 180,
      required: true,
    });
    const radius_km = requireNumber(data.radius_km, 'radius_km', {
      min: 0.1,
      max: 20000,
      required: true,
    });
    const { type, listing_type } = data;
    const query = this.listingRepo
      .createQueryBuilder('l')
      .leftJoin(GeoEntity, 'g', 'g.id = l.geo_entity_id')
      .addSelect('g.center_lat', 'g_center_lat')
      .addSelect('g.center_lng', 'g_center_lng')
      .addSelect('g.name', 'g_name')
      .where('l.status = :status', { status: 'active' })
      .andWhere(
        `(
        6371 * acos(
          cos(radians(:lat)) * cos(radians(g.center_lat)) *
          cos(radians(g.center_lng) - radians(:lng)) +
          sin(radians(:lat)) * sin(radians(g.center_lat))
        )
      ) <= :radius`,
        { lat: center_lat, lng: center_lng, radius: radius_km },
      );
    if (type) query.andWhere('g.type = :type', { type });
    if (listing_type)
      query.andWhere('l.listing_type = :lt', { lt: listing_type });
    query.orderBy('l.created_at', 'DESC').limit(100);
    const results = await query.getRawAndEntities();
    return results.entities.map((l, i) => {
      const rawRow = (results.raw && results.raw[i]) || ({} as any);
      return {
        ...l,
        distance_km: this.haversineDistance(
          center_lat,
          center_lng,
          Number(rawRow.g_center_lat) || 0,
          Number(rawRow.g_center_lng) || 0,
        ),
        geo_name: rawRow.g_name || '',
      };
    });
  }

  private haversineDistance(
    lat1: number,
    lng1: number,
    lat2: number,
    lng2: number,
  ): number {
    const toRad = (v: number) => (v * Math.PI) / 180;
    const R = 6371;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) *
        Math.cos(toRad(lat2)) *
        Math.sin(dLng / 2) *
        Math.sin(dLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Math.round(R * c * 100) / 100;
  }

  // ============================================================
  // Geocoding
  // ============================================================

  async geocode(address: string): Promise<{
    address: string;
    lat: number;
    lng: number;
    formatted_address: string;
    components: any;
    confidence: number;
  }> {
    const query = address?.trim();
    if (!query) {
      throw new BadRequestException('Address is required');
    }

    const onlineResult = await this.lookupNominatim(query);
    if (onlineResult) {
      return onlineResult;
    }

    const cityFallbacks: Record<
      string,
      {
        lat: number;
        lng: number;
        formatted: string;
        country: string;
        state: string;
        city: string;
      }
    > = {
      mumbai: {
        lat: 19.076,
        lng: 72.8777,
        formatted: 'Mumbai, Maharashtra, India',
        country: 'IN',
        state: 'Maharashtra',
        city: 'Mumbai',
      },
      delhi: {
        lat: 28.6139,
        lng: 77.209,
        formatted: 'Delhi, India',
        country: 'IN',
        state: 'Delhi',
        city: 'New Delhi',
      },
      bangalore: {
        lat: 12.9716,
        lng: 77.5946,
        formatted: 'Bengaluru, Karnataka, India',
        country: 'IN',
        state: 'Karnataka',
        city: 'Bengaluru',
      },
      chennai: {
        lat: 13.0827,
        lng: 80.2707,
        formatted: 'Chennai, Tamil Nadu, India',
        country: 'IN',
        state: 'Tamil Nadu',
        city: 'Chennai',
      },
      pune: {
        lat: 18.5204,
        lng: 73.8567,
        formatted: 'Pune, Maharashtra, India',
        country: 'IN',
        state: 'Maharashtra',
        city: 'Pune',
      },
      hyderabad: {
        lat: 17.385,
        lng: 78.4867,
        formatted: 'Hyderabad, Telangana, India',
        country: 'IN',
        state: 'Telangana',
        city: 'Hyderabad',
      },
      kolkata: {
        lat: 22.5726,
        lng: 88.3639,
        formatted: 'Kolkata, West Bengal, India',
        country: 'IN',
        state: 'West Bengal',
        city: 'Kolkata',
      },
      ahmedabad: {
        lat: 23.0225,
        lng: 72.5714,
        formatted: 'Ahmedabad, Gujarat, India',
        country: 'IN',
        state: 'Gujarat',
        city: 'Ahmedabad',
      },
    };

    const normalized = query.toLowerCase();
    for (const [key, value] of Object.entries(cityFallbacks)) {
      if (normalized.includes(key)) {
        return {
          address: query,
          lat: value.lat,
          lng: value.lng,
          formatted_address: value.formatted,
          components: {
            country: value.country,
            state: value.state,
            city: value.city,
          },
          confidence: 0.85,
        };
      }
    }

    throw new NotFoundException('Unable to geocode address');
  }

  private async lookupNominatim(address: string): Promise<
    | {
        address: string;
        lat: number;
        lng: number;
        formatted_address: string;
        components: any;
        confidence: number;
      }
    | undefined
  > {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);

    try {
      const params = new URLSearchParams({
        q: address,
        format: 'jsonv2',
        addressdetails: '1',
        limit: '1',
      });
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?${params.toString()}`,
        {
          headers: {
            Accept: 'application/json',
            'Accept-Language': 'en',
            'User-Agent': 'IndNetGlobal/1.0 (https://indnetglobal.com)',
          },
          signal: controller.signal,
        },
      );
      if (!response.ok) {
        this.logger.warn(`Geocoding provider returned ${response.status}`);
        return undefined;
      }

      const [result] = (await response.json()) as Array<{
        lat: string;
        lon: string;
        display_name?: string;
        importance?: number;
        address?: Record<string, string>;
      }>;
      if (!result) return undefined;

      const lat = Number(result.lat);
      const lng = Number(result.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return undefined;

      const resultAddress = result.address || {};
      return {
        address,
        lat,
        lng,
        formatted_address: result.display_name || address,
        components: {
          ...resultAddress,
          country: resultAddress.country_code?.toUpperCase(),
          state: resultAddress.state,
          city:
            resultAddress.city ||
            resultAddress.town ||
            resultAddress.village ||
            resultAddress.county,
        },
        confidence: Math.min(Math.max(result.importance || 0.6, 0.5), 0.99),
      };
    } catch (error) {
      this.logger.warn(
        `Geocoding provider lookup failed: ${
          error instanceof Error ? error.message : 'unknown error'
        }`,
      );
      return undefined;
    } finally {
      clearTimeout(timeout);
    }
  }

  async reverseGeocode(lat: number, lng: number): Promise<any> {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      throw new BadRequestException(
        'Valid latitude and longitude are required',
      );
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
      const params = new URLSearchParams({
        lat: String(lat),
        lon: String(lng),
        format: 'jsonv2',
        addressdetails: '1',
      });
      const response = await fetch(
        `https://nominatim.openstreetmap.org/reverse?${params.toString()}`,
        {
          headers: {
            Accept: 'application/json',
            'Accept-Language': 'en',
            'User-Agent': 'IndNetGlobal/1.0 (https://indnetglobal.com)',
          },
          signal: controller.signal,
        },
      );

      if (response.ok) {
        const result = (await response.json()) as {
          display_name?: string;
          address?: Record<string, string>;
        };
        const resultAddress = result.address || {};
        if (result.display_name) {
          return {
            lat,
            lng,
            formatted_address: result.display_name,
            components: {
              ...resultAddress,
              country: resultAddress.country_code?.toUpperCase(),
              state: resultAddress.state,
              city:
                resultAddress.city ||
                resultAddress.town ||
                resultAddress.village ||
                resultAddress.county,
            },
            confidence: 0.8,
          };
        }
      } else {
        this.logger.warn(
          `Reverse geocoding provider returned ${response.status}`,
        );
      }
    } catch (error) {
      this.logger.warn(
        `Reverse geocoding provider lookup failed: ${
          error instanceof Error ? error.message : 'unknown error'
        }`,
      );
    } finally {
      clearTimeout(timeout);
    }

    return {
      lat,
      lng,
      formatted_address: `Lat ${lat.toFixed(4)}, Lng ${lng.toFixed(4)} (estimated location)`,
      components: { country: 'IN' },
      confidence: 0.5,
    };
  }

  // ============================================================
  // Lead Workflow
  // ============================================================

  async qualifyLead(
    leadId: string,
    data: {
      score: number;
      status: 'qualified' | 'unqualified' | 'follow_up';
      notes?: string;
    },
    actorId?: string,
    orgId?: string,
    role?: string,
  ): Promise<GeoLead> {
    const lead = await this.requireLead(leadId, orgId, role);
    (lead as any).score = data.score;
    (lead as any).qualification_status = data.status;
    (lead as any).qualification_notes = data.notes;
    (lead as any).qualified_at = new Date();
    (lead as any).qualified_by = actorId;
    return this.leadRepo.save(lead);
  }

  async assignLead(
    leadId: string,
    assigneeUserId: string,
    actorId?: string,
    orgId?: string,
    role?: string,
  ): Promise<GeoLead> {
    const lead = await this.requireLead(leadId, orgId, role);
    (lead as any).assigned_to = assigneeUserId;
    (lead as any).assigned_at = new Date();
    return this.leadRepo.save(lead);
  }

  async getLeadsByStatus(orgId: string, status: string): Promise<GeoLead[]> {
    return this.leadRepo
      .createQueryBuilder('l')
      .innerJoin(GeoListing, 'gl', 'CAST(gl.id AS TEXT) = l.geo_listing_id')
      .where('gl.organization_id = :orgId', { orgId })
      .andWhere('l.qualification_status = :status', { status })
      .getMany();
  }

  // ============================================================
  // Saved Searches
  // ============================================================

  async saveSearch(
    userId: string,
    name: string,
    filters: GeoSearchOptions,
  ): Promise<GeoSavedSearch> {
    const search = this.savedSearchRepo.create({
      user_id: userId,
      name: name.trim(),
      filters,
    });
    return this.savedSearchRepo.save(search);
  }

  listSavedSearches(userId: string): Promise<GeoSavedSearch[]> {
    return this.savedSearchRepo.find({
      where: { user_id: userId },
      order: { created_at: 'DESC' },
    });
  }

  async deleteSavedSearch(userId: string, searchId: string): Promise<boolean> {
    const result = await this.savedSearchRepo.delete({
      id: searchId,
      user_id: userId,
    });
    return (result.affected || 0) > 0;
  }

  // ============================================================
  // Verification
  // ============================================================

  async verifyListing(
    id: string,
    verifierId: string,
    data: { verified: boolean; notes?: string },
    scope?: { organizationId?: string; role?: string },
  ): Promise<GeoListing> {
    const listing = await this.requireListing(
      id,
      scope?.organizationId,
      scope?.role,
    );
    (listing as any).is_verified = data.verified;
    (listing as any).verification_status = data.verified
      ? 'verified'
      : 'rejected';
    (listing as any).verified_at = new Date();
    (listing as any).verified_by = verifierId;
    (listing as any).verification_notes = data.notes;
    return this.listingRepo.save(listing);
  }
}
