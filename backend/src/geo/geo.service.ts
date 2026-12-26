import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, IsNull, Not, Repository } from 'typeorm';
import { normalizeGeoFilters } from './geo-search-filters';
import { AuditService } from '../audit/audit.service';
import { User } from '../iam/entities/user.entity';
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
    const where: any = { is_active: true };
    if (type) where.type = type;
    if (parentId) {
      where.parent_id = parentId;
    } else {
      where.parent_id = IsNull();
    }
    return this.geoRepo.find({ where, order: { name: 'ASC' } });
  }

  async getGeoPath(entityId: string): Promise<GeoEntity[]> {
    const isPostgres =
      this.geoRepo.metadata.connection.options.type === 'postgres';
    const query = isPostgres
      ? `WITH RECURSIVE geo_path AS (
          SELECT * FROM geo_entities WHERE id = $1 AND is_active = true
          UNION
          SELECT g.* FROM geo_entities g
          INNER JOIN geo_path gp ON g.id = gp.parent_id WHERE g.is_active = true
        )
        SELECT * FROM geo_path`
      : `WITH RECURSIVE geo_path AS (
          SELECT * FROM geo_entities WHERE id = ? AND is_active = true
          UNION
          SELECT g.* FROM geo_entities g
          INNER JOIN geo_path gp ON g.id = gp.parent_id WHERE g.is_active = true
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
    return this.geoRepo
      .createQueryBuilder('g')
      .leftJoinAndSelect(
        'g.children',
        'children',
        'children.is_active = :active',
        { active: true },
      )
      .where('g.id = :id AND g.is_active = :active', { id, active: true })
      .getOne();
  }

  async myListings(orgId: string, page = 1, limit = 25) {
    if (!orgId) throw new BadRequestException('Workspace required');
    const safePage = Math.min(Math.max(Math.trunc(page) || 1, 1), 100000);
    const safeLimit = Math.min(Math.max(Math.trunc(limit) || 25, 1), 100);
    const [listings, total] = await this.listingRepo.findAndCount({
      where: { organization_id: orgId, status: Not('deleted') },
      relations: ['geo_entity'],
      order: { created_at: 'DESC', id: 'DESC' },
      skip: (safePage - 1) * safeLimit,
      take: safeLimit,
    });
    return {
      listings,
      total,
      page: safePage,
      totalPages: Math.ceil(total / safeLimit),
    };
  }

  async workspaceMembers(orgId: string) {
    if (!orgId) throw new BadRequestException('Workspace required');
    return this.listingRepo.manager.getRepository(User).find({
      where: { organization_id: orgId, status: 'active' },
      select: ['id', 'first_name', 'last_name'],
      order: { first_name: 'ASC', id: 'ASC' },
    });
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
    manager?: EntityManager,
    changed?: { since: Date; until: Date },
  ) {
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
    const safePage = Math.min(
      Math.max(Math.trunc(Number(page)) || 1, 1),
      100000,
    );
    const safeLimit = Math.min(
      Math.max(Math.trunc(Number(limit)) || 20, 1),
      100,
    );
    if (
      (minPrice !== undefined &&
        (!Number.isFinite(minPrice) || minPrice < 0)) ||
      (maxPrice !== undefined &&
        (!Number.isFinite(maxPrice) || maxPrice < 0)) ||
      (minPrice !== undefined && maxPrice !== undefined && maxPrice < minPrice)
    ) {
      throw new BadRequestException(
        'Price range must contain finite non-negative values in ascending order',
      );
    }

    const listingRepo = manager
      ? manager.getRepository(GeoListing)
      : this.listingRepo;
    const geoRepo = manager ? manager.getRepository(GeoEntity) : this.geoRepo;
    const query = listingRepo
      .createQueryBuilder('l')
      .leftJoinAndSelect('l.geo_entity', 'geo')
      .where('l.status = :status AND geo.is_active = :active', {
        status: 'active',
        active: true,
      });

    if (type || parentId) {
      const geoQuery = geoRepo
        .createQueryBuilder('g')
        .where('g.is_active = :active', { active: true });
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
      const term = String(search).trim().toLowerCase().replace(/[!%_]/g, '!$&');
      query.andWhere("(LOWER(l.title) LIKE :search ESCAPE '!' OR LOWER(l.description) LIKE :search ESCAPE '!' OR LOWER(geo.name) LIKE :search ESCAPE '!')", {
        search: `%${term}%`,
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

    if (changed)
      query.andWhere(
        'l.updated_at > :since AND l.updated_at <= :until',
        changed,
      );
    const total = await query.getCount();
    query
      .orderBy('l.created_at', 'DESC')
      .addOrderBy('l.id', 'DESC')
      .skip((safePage - 1) * safeLimit)
      .take(safeLimit);
    const listings = await query.getMany();

    return {
      listings: listings.map((listing) => this.publicListing(listing)),
      total,
    };
  }

  private publicListing(listing: GeoListing) {
    const {
      id,
      geo_entity_id,
      geo_entity,
      title,
      description,
      listing_type,
      purpose,
      price,
      currency,
      area_sqft,
      area_unit,
      zoning_type,
      images,
      listed_by_name,
      listed_by_email,
      listed_by_phone,
      is_verified,
      amenities,
      additional_details,
      status,
      created_at,
      updated_at,
    } = listing;
    return {
      id,
      geo_entity_id,
      geo_entity,
      title,
      description,
      listing_type,
      purpose,
      price,
      currency,
      area_sqft,
      area_unit,
      zoning_type,
      images,
      listed_by_name,
      listed_by_email,
      listed_by_phone,
      is_verified,
      amenities,
      additional_details,
      status,
      created_at,
      updated_at,
    };
  }

  async getListing(id: string) {
    const listing = await this.listingRepo
      .createQueryBuilder('l')
      .leftJoinAndSelect('l.geo_entity', 'geo')
      .where('l.id = :id AND l.status = :status AND geo.is_active = :active', {
        id,
        status: 'active',
        active: true,
      })
      .getOne();
    return listing ? this.publicListing(listing) : undefined;
  }

  private assertListingAccess(
    listing: GeoListing,
    organizationId?: string,
    role?: string,
  ): void {
    if (!organizationId) throw new BadRequestException('Workspace required');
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

  private validateListingFields(data: Partial<GeoListing>) {
    if (data.title !== undefined) {
      data.title = requireString(data.title, 'title', { min: 1, max: 200 });
    }
    if (
      data.status !== undefined &&
      !['draft', 'active', 'paused', 'archived'].includes(data.status)
    ) {
      throw new BadRequestException('Invalid listing status');
    }
    if (
      data.price != null &&
      (!Number.isFinite(Number(data.price)) || Number(data.price) < 0)
    ) {
      throw new BadRequestException(
        'Listing price must be a finite non-negative number',
      );
    }
    if (data.currency && !/^[A-Z]{3}$/.test(data.currency)) {
      throw new BadRequestException(
        'Currency must be a three-letter uppercase code',
      );
    }
    for (const [key, max] of [
      ['description', 5000],
      ['listed_by_name', 50],
      ['listed_by_email', 255],
      ['listed_by_phone', 30],
    ] as const) {
      if (
        data[key] != null &&
        (typeof data[key] !== 'string' || data[key].length > max)
      ) {
        throw new BadRequestException(`${key} exceeds the supported length`);
      }
    }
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
    if (!geoEntity || !geoEntity.is_active) {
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
    const fields = this.pickListingFields(data as Record<string, any>);
    this.validateListingFields(fields);
    const listing = this.listingRepo.create({
      // Whitelist client fields so ids/timestamps/ownership cannot be injected.
      ...fields,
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
    if (!orgId) throw new BadRequestException('Workspace required');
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
    if (!orgId) throw new BadRequestException('Workspace required');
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
    if (listing.status === 'deleted') throw new NotFoundException('Listing not found');
    this.validateListingFields(data);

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
    client_request_id?: string;
    name: string;
    email: string;
    phone?: string;
    message?: string;
    source?: string;
  }): Promise<GeoLead> {
    requireFields(data, ['geo_listing_id', 'name', 'email']);
    requireUuid(data.geo_listing_id, 'geo_listing_id');
    if (data.client_request_id)
      requireUuid(data.client_request_id, 'client_request_id');
    const name = requireString(data.name, 'name', { min: 2, max: 200 });
    const email = requireString(data.email, 'email', { max: 255 });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      throw new BadRequestException('A valid email is required');
    }
    const message = data.message
      ? requireString(data.message, 'message', { max: 5000 })
      : undefined;
    const phone = data.phone
      ? requireString(data.phone, 'phone', { max: 30 })
      : undefined;
    const source = data.source
      ? requireString(data.source, 'source', { max: 100 })
      : 'website';
    const saved = await this.listingRepo.manager.transaction(
      async (manager) => {
        const listings = manager.getRepository(GeoListing);
        const listing = await listings.findOne({
          where: { id: data.geo_listing_id },
          ...(manager.connection.options.type === 'postgres'
            ? { lock: { mode: 'pessimistic_write' as const } }
            : {}),
        });
        if (!listing) throw new NotFoundException('Listing not found');
        if (listing.status !== 'active') {
          throw new BadRequestException(
            'This listing is not accepting enquiries',
          );
        }
        const leads = manager.getRepository(GeoLead);
        if (data.client_request_id) {
          const existing = await leads.findOne({
            where: {
              geo_listing_id: listing.id,
              client_request_id: data.client_request_id,
            },
          });
          if (existing) {
            if (
              existing.name !== name ||
              existing.email !== email ||
              (existing.phone || '') !== (phone || '') ||
              (existing.message || '') !== (message || '') ||
              existing.source !== source
            ) {
              throw new ConflictException(
                'This enquiry request ID was already used with different details',
              );
            }
            return existing;
          }
        }
        const lead = await leads.save(
          leads.create({
            geo_listing_id: listing.id,
            client_request_id: data.client_request_id || null,
            name,
            email,
            phone,
            message,
            source,
          }),
        );
        await listings.update(listing.id, {
          lead_count: () => 'lead_count + 1',
        });
        return lead;
      },
    );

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
    const isPostgres = this.listingRepo.manager.connection.options.type === 'postgres';
    let results: { entities: GeoListing[]; raw: any[] };
    if (isPostgres) {
      const cosine = `cos(radians(:lat)) * cos(radians(g.center_lat)) *
        cos(radians(g.center_lng) - radians(:lng)) +
        sin(radians(:lat)) * sin(radians(g.center_lat))`;
      const distance = `6371 * acos(CASE WHEN (${cosine}) > 1 THEN 1
        WHEN (${cosine}) < -1 THEN -1 ELSE (${cosine}) END)`;
      const query = this.listingRepo
        .createQueryBuilder('l')
        .leftJoin(GeoEntity, 'g', 'g.id = l.geo_entity_id')
        .addSelect('g.center_lat', 'g_center_lat')
        .addSelect('g.center_lng', 'g_center_lng')
        .addSelect('g.name', 'g_name')
        .addSelect(distance, 'distance_km')
        .where('l.status = :status AND g.is_active = :active', {
          status: 'active',
          active: true,
        })
        .andWhere('g.center_lat IS NOT NULL AND g.center_lng IS NOT NULL')
        .andWhere(`${distance} <= :radius`, {
          lat: center_lat,
          lng: center_lng,
          radius: radius_km,
        });
      if (type) query.andWhere('g.type = :type', { type });
      if (listing_type)
        query.andWhere('l.listing_type = :lt', { lt: listing_type });
      query.orderBy('distance_km', 'ASC').addOrderBy('l.id', 'ASC').limit(100);
      results = await query.getRawAndEntities();
    } else {
      const latDelta = radius_km / 111.045;
      const cosLat = Math.max(0.01, Math.abs(Math.cos((center_lat * Math.PI) / 180)));
      const lngDelta = Math.min(180, radius_km / (111.045 * cosLat));
      const query = this.listingRepo
        .createQueryBuilder('l')
        .leftJoin(GeoEntity, 'g', 'g.id = l.geo_entity_id')
        .addSelect('g.center_lat', 'g_center_lat')
        .addSelect('g.center_lng', 'g_center_lng')
        .addSelect('g.name', 'g_name')
        .where('l.status = :status AND g.is_active = :active', {
          status: 'active',
          active: true,
        })
        .andWhere('g.center_lat IS NOT NULL AND g.center_lng IS NOT NULL');
      if (center_lat - latDelta > -90 && center_lat + latDelta < 90) {
        query.andWhere('g.center_lat BETWEEN :minLat AND :maxLat', {
          minLat: center_lat - latDelta,
          maxLat: center_lat + latDelta,
        });
      }
      if (lngDelta < 180 && center_lng - lngDelta > -180 && center_lng + lngDelta < 180) {
        query.andWhere('g.center_lng BETWEEN :minLng AND :maxLng', {
          minLng: center_lng - lngDelta,
          maxLng: center_lng + lngDelta,
        });
      }
      if (type) query.andWhere('g.type = :type', { type });
      if (listing_type)
        query.andWhere('l.listing_type = :lt', { lt: listing_type });
      const fetched = await query.getRawAndEntities();
      const scored = fetched.entities
        .map((entity, idx) => {
          const rawRow = (fetched.raw && fetched.raw[idx]) || ({} as any);
          const dist = this.haversineDistance(
            center_lat,
            center_lng,
            Number(rawRow.g_center_lat) || 0,
            Number(rawRow.g_center_lng) || 0,
          );
          return { entity, rawRow, dist };
        })
        .filter((row) => row.dist <= radius_km)
        .sort((a, b) => a.dist - b.dist || String(a.entity.id).localeCompare(String(b.entity.id)))
        .slice(0, 100);
      return scored.map(({ entity, rawRow, dist }) => ({
        ...this.publicListing(entity),
        distance_km: dist,
        geo_name: rawRow.g_name || '',
      }));
    }
    return results.entities.map((l, i) => {
      const rawRow = (results.raw && results.raw[i]) || ({} as any);
      return {
        ...this.publicListing(l),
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
    const bounded = Math.min(1, Math.max(0, a));
    const c = 2 * Math.atan2(Math.sqrt(bounded), Math.sqrt(1 - bounded));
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
            'User-Agent': 'IndNetGlobal/1.0 (https://indnet.in)',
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
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      throw new BadRequestException(
        'Valid latitude (-90 to 90) and longitude (-180 to 180) are required',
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
            'User-Agent': 'IndNetGlobal/1.0 (https://indnet.in)',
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
      components: {},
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
    if (
      !Number.isInteger(data.score) ||
      data.score < 0 ||
      data.score > 100 ||
      !['qualified', 'unqualified', 'follow_up'].includes(data.status)
    ) {
      throw new BadRequestException(
        'Provide a valid qualification status and score from 0 to 100',
      );
    }
    const notes = data.notes
      ? requireString(data.notes, 'notes', { max: 2000 })
      : undefined;
    return this.updateLead(
      lead,
      {
        score: data.score,
        qualification_status: data.status,
        qualification_notes: notes,
        qualified_at: new Date(),
        qualified_by: actorId,
      },
      actorId,
      orgId,
      'geo_lead.qualify',
    );
  }

  async assignLead(
    leadId: string,
    assigneeUserId: string,
    actorId?: string,
    orgId?: string,
    role?: string,
  ): Promise<GeoLead> {
    const lead = await this.requireLead(leadId, orgId, role);
    requireUuid(assigneeUserId, 'assignee_user_id');
    const listing = await this.listingRepo.findOne({
      where: { id: lead.geo_listing_id },
    });
    const assignee =
      listing &&
      (await this.listingRepo.manager.getRepository(User).findOne({
        where: {
          id: assigneeUserId,
          organization_id: listing.organization_id,
          status: 'active',
        },
      }));
    if (!assignee)
      throw new BadRequestException(
        'Assignee must be an active member of the listing workspace',
      );
    return this.updateLead(
      lead,
      {
        assigned_to: assigneeUserId,
        assigned_at: new Date(),
      },
      actorId,
      orgId,
      'geo_lead.assign',
    );
  }

  private async updateLead(
    lead: GeoLead,
    fields: Partial<GeoLead>,
    actorId: string | undefined,
    orgId: string | undefined,
    action: string,
  ): Promise<GeoLead> {
    return this.leadRepo.manager.transaction(async (manager) => {
      const listing = await manager.getRepository(GeoListing).findOne({
        where: { id: lead.geo_listing_id },
      });
      if (!listing) throw new NotFoundException('Lead not found');
      const repo = manager.getRepository(GeoLead);
      await repo.update(lead.id, fields);
      if (actorId)
        await this.auditService.log(
          {
            organization_id: listing.organization_id || orgId,
            actor_user_id: actorId,
            action,
            resource_type: 'geo_lead',
            resource_id: lead.id,
            metadata: { listing_id: listing.id, ...fields },
          },
          manager,
        );
      const updated = await repo.findOneBy({ id: lead.id });
      if (!updated) throw new NotFoundException('Lead not found');
      return updated;
    });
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
      filters: { ...normalizeGeoFilters(filters) },
      alert_enabled: false,
      last_checked_at: null,
    });
    return this.savedSearchRepo.save(search);
  }

  async updateSavedSearch(userId: string, id: string, input: { name?: string; filters?: GeoSearchOptions; alert_enabled?: boolean }) {
    return this.savedSearchRepo.manager.transaction(async (manager) => {
      const repo = manager.getRepository(GeoSavedSearch);
      const qb = repo.createQueryBuilder('s').where('s.id = :id AND s.user_id = :userId', { id, userId });
      if (manager.connection.options.type === 'postgres') qb.setLock('pessimistic_write');
      const search = await qb.getOne();
      if (!search) throw new NotFoundException('Saved search not found');
      if (input.name !== undefined) search.name = requireString(input.name, 'name', { min: 1, max: 200, required: true })!;
      if (input.filters !== undefined) {
        search.filters = { ...normalizeGeoFilters(input.filters) };
        search.last_checked_at = new Date();
        search.last_attempt_at = null;
        search.consecutive_failures = 0;
      }
      if (input.alert_enabled !== undefined) {
        if (typeof input.alert_enabled !== 'boolean') throw new BadRequestException('alert_enabled must be boolean');
        if (input.alert_enabled && !search.alert_enabled) {
          search.last_checked_at = new Date();
          search.last_attempt_at = null;
          search.consecutive_failures = 0;
        }
        search.alert_enabled = input.alert_enabled;
      }
      return repo.save(search);
    });
  }

  listSavedSearches(userId: string): Promise<GeoSavedSearch[]> {
    return this.savedSearchRepo.find({
      where: { user_id: userId },
      order: { created_at: 'DESC' },
    });
  }

  async retrySavedSearchAlert(userId: string, id: string) {
    return this.savedSearchRepo.manager.transaction(async manager => {
      const repo = manager.getRepository(GeoSavedSearch);
      const search = await repo.findOne({ where: { id, user_id: userId },
        ...(manager.connection.options.type === 'postgres' ? { lock: { mode: 'pessimistic_write' as const } } : {}) });
      if (!search) throw new NotFoundException('Saved search not found');
      if (!search.alert_enabled) throw new BadRequestException('Enable alerts before retrying');
      search.last_attempt_at = null;
      return repo.save(search);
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
    if (typeof data?.verified !== 'boolean') {
      throw new BadRequestException('verified must be a boolean');
    }
    const notes =
      data.notes === undefined || data.notes === null
        ? undefined
        : requireString(data.notes, 'notes', { min: 0, max: 1000 });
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
    (listing as any).verification_notes = notes;
    const saved = await this.listingRepo.save(listing);
    await this.auditService.log({
      organization_id: listing.organization_id,
      actor_user_id: verifierId,
      action: data.verified ? 'geo.listing.verified' : 'geo.listing.rejected',
      resource_type: 'geo_listing',
      resource_id: listing.id,
      metadata: { verified: data.verified, has_notes: Boolean(notes) },
    });
    return saved;
  }
}
