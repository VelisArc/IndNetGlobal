import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, ILike, MoreThanOrEqual, LessThanOrEqual, IsNull, Not } from 'typeorm';
import { GeoListing } from './entities/geo-listing.entity';
import { GeoListingStatus } from './entities/geo-listing.entity';
import { GeoListingImage } from './entities/geo-listing-image.entity';
import { GeoListingAttribute } from './entities/geo-listing-attribute.entity';
import { GeoInquiry } from './entities/geo-inquiry.entity';
import { GeoInquiryMessage } from './entities/geo-inquiry-message.entity';
import { GeoZone } from './entities/geo-zone.entity';
import { GeoTransaction } from './entities/geo-transaction.entity';
import { CreateGeoListingDto } from './dto/create-geo-listing.dto';
import { GeoListingQueryDto } from './dto/geo-listing-query.dto';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class GeoCommerceService {
  private readonly logger = new Logger(GeoCommerceService.name);

  constructor(
    @InjectRepository(GeoListing)
    private readonly listingRepo: Repository<GeoListing>,
    @InjectRepository(GeoListingImage)
    private readonly imageRepo: Repository<GeoListingImage>,
    @InjectRepository(GeoListingAttribute)
    private readonly attributeRepo: Repository<GeoListingAttribute>,
    @InjectRepository(GeoInquiry)
    private readonly inquiryRepo: Repository<GeoInquiry>,
    @InjectRepository(GeoInquiryMessage)
    private readonly messageRepo: Repository<GeoInquiryMessage>,
    @InjectRepository(GeoZone)
    private readonly zoneRepo: Repository<GeoZone>,
    @InjectRepository(GeoTransaction)
    private readonly transactionRepo: Repository<GeoTransaction>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
  ) {}

  // ==================== LISTING MANAGEMENT ====================

  async createListing(dto: CreateGeoListingDto, userId: string): Promise<GeoListing> {
    const organization = await this.orgRepo.findOne({ where: { id: dto.organization_id } });
    if (!organization) {
      throw new NotFoundException('Organization not found');
    }

    const referenceNumber = await this.generateReferenceNumber(dto.organization_id);

    const listing = this.listingRepo.create({
      ...dto,
      organization_id: dto.organization_id,
      reference_number: referenceNumber,
      created_by: userId,
      updated_by: userId,
    });

    // Calculate derived fields
    if (dto.area_sqft && !dto.area_acres) {
      listing.area_acres = dto.area_sqft / 43560;
    }
    if (dto.area_sqft && !dto.area_hectares) {
      listing.area_hectares = dto.area_sqft / 107639;
    }
    if (dto.price && dto.area_sqft && !dto.price_per_sqft) {
      listing.price_per_sqft = dto.price / dto.area_sqft;
    }
    if (dto.price && dto.area_acres && !dto.price_per_acre) {
      listing.price_per_acre = dto.price / dto.area_acres;
    }
    if (dto.monthly_rent && dto.area_sqft && !dto.monthly_rent_per_sqft) {
      listing.monthly_rent_per_sqft = dto.monthly_rent / dto.area_sqft;
    }

    const saved = await this.listingRepo.save(listing);
    this.logger.log(`Created geo listing ${saved.reference_number} by user ${userId}`);
    return saved;
  }

  async getListing(id: string, organizationId?: string): Promise<GeoListing> {
    const query = this.listingRepo.createQueryBuilder('listing')
      .leftJoinAndSelect('listing.organization', 'organization')
      .leftJoinAndSelect('listing.images', 'images')
      .leftJoinAndSelect('listing.attributes', 'attributes')
      .leftJoinAndSelect('listing.creator', 'creator')
      .leftJoinAndSelect('listing.updater', 'updater')
      .where('listing.id = :id', { id });

    if (organizationId) {
      query.andWhere('listing.organization_id = :organizationId', { organizationId });
    }

    const listing = await query.getOne();
    if (!listing) {
      throw new NotFoundException('Listing not found');
    }

    // Increment view count
    await this.listingRepo.increment({ id }, 'view_count', 1);
    return listing;
  }

  async getListingByReference(referenceNumber: string): Promise<GeoListing> {
    const listing = await this.listingRepo.findOne({
      where: { reference_number: referenceNumber },
      relations: ['organization', 'images', 'attributes', 'creator', 'updater'],
    });
    if (!listing) {
      throw new NotFoundException('Listing not found');
    }
    await this.listingRepo.increment({ id: listing.id }, 'view_count', 1);
    return listing;
  }

  async updateListing(id: string, dto: Partial<CreateGeoListingDto>, userId: string, organization_id: string): Promise<GeoListing> {
    const listing = await this.getListing(id, organization_id);
    
    // Recalculate derived fields if area or price changed
    if (dto.area_sqft && !dto.area_acres) {
      dto.area_acres = dto.area_sqft / 43560;
    }
    if (dto.area_sqft && !dto.area_hectares) {
      dto.area_hectares = dto.area_sqft / 107639;
    }
    if (dto.price && dto.area_sqft && !dto.price_per_sqft) {
      dto.price_per_sqft = dto.price / dto.area_sqft;
    }

    Object.assign(listing, dto, { updated_by: userId });
    return this.listingRepo.save(listing);
  }

  async deleteListing(id: string, organization_id: string): Promise<void> {
    const listing = await this.getListing(id, organization_id);
    await this.listingRepo.softDelete(id);
    this.logger.log(`Deleted geo listing ${listing.reference_number}`);
  }

  async listListings(query: GeoListingQueryDto, organizationId?: string): Promise<{ data: GeoListing[]; total: number }> {
    const qb = this.listingRepo.createQueryBuilder('listing')
      .leftJoinAndSelect('listing.organization', 'organization')
      .leftJoinAndSelect('listing.images', 'images', 'images.is_primary = true')
      .where('listing.status != :draft', { draft: 'draft' });

    if (organizationId) {
      qb.andWhere('listing.organization_id = :organizationId', { organizationId });
    }

    // Filters
    if (query.listing_type) qb.andWhere('listing.listing_type = :listing_type', { listing_type: query.listing_type });
    if (query.transaction_type) qb.andWhere('listing.transaction_type = :transaction_type', { transaction_type: query.transaction_type });
    if (query.zone_type) qb.andWhere('listing.zone_type = :zone_type', { zone_type: query.zone_type });
    if (query.status) qb.andWhere('listing.status = :status', { status: query.status });
    if (query.city) qb.andWhere('listing.city ILIKE :city', { city: `%${query.city}%` });
    if (query.state) qb.andWhere('listing.state ILIKE :state', { state: `%${query.state}%` });
    if (query.pincode) qb.andWhere('listing.pincode = :pincode', { pincode: query.pincode });
    if (query.district) qb.andWhere('listing.district ILIKE :district', { district: `%${query.district}%` });

    if (query.min_price) qb.andWhere('listing.price >= :min_price', { min_price: query.min_price });
    if (query.max_price) qb.andWhere('listing.price <= :max_price', { max_price: query.max_price });
    if (query.min_price_per_sqft) qb.andWhere('listing.price_per_sqft >= :min_price_per_sqft', { min_price_per_sqft: query.min_price_per_sqft });
    if (query.max_price_per_sqft) qb.andWhere('listing.price_per_sqft <= :max_price_per_sqft', { max_price_per_sqft: query.max_price_per_sqft });

    if (query.min_monthly_rent) qb.andWhere('listing.monthly_rent >= :min_monthly_rent', { min_monthly_rent: query.min_monthly_rent });
    if (query.max_monthly_rent) qb.andWhere('listing.monthly_rent <= :max_monthly_rent', { max_monthly_rent: query.max_monthly_rent });

    if (query.min_area_sqft) qb.andWhere('listing.area_sqft >= :min_area_sqft', { min_area_sqft: query.min_area_sqft });
    if (query.max_area_sqft) qb.andWhere('listing.area_sqft <= :max_area_sqft', { max_area_sqft: query.max_area_sqft });
    if (query.min_area_acres) qb.andWhere('listing.area_acres >= :min_area_acres', { min_area_acres: query.min_area_acres });
    if (query.max_area_acres) qb.andWhere('listing.area_acres <= :max_area_acres', { max_area_acres: query.max_area_acres });

    if (query.min_built_up_area_sqft) qb.andWhere('listing.built_up_area_sqft >= :min_built_up_area_sqft', { min_built_up_area_sqft: query.min_built_up_area_sqft });
    if (query.max_built_up_area_sqft) qb.andWhere('listing.built_up_area_sqft <= :max_built_up_area_sqft', { max_built_up_area_sqft: query.max_built_up_area_sqft });

    if (query.amenities?.length) qb.andWhere('listing.amenities @> :amenities', { amenities: query.amenities });
    if (query.has_parking !== undefined) qb.andWhere('listing.has_parking = :has_parking', { has_parking: query.has_parking });
    if (query.has_lift !== undefined) qb.andWhere('listing.has_lift = :has_lift', { has_lift: query.has_lift });
    if (query.has_security !== undefined) qb.andWhere('listing.has_security = :has_security', { has_security: query.has_security });
    if (query.has_fire_safety !== undefined) qb.andWhere('listing.has_fire_safety = :has_fire_safety', { has_fire_safety: query.has_fire_safety });
    if (query.has_cctv !== undefined) qb.andWhere('listing.has_cctv = :has_cctv', { has_cctv: query.has_cctv });
    if (query.has_backup_power !== undefined) qb.andWhere('listing.has_backup_power = :has_backup_power', { has_backup_power: query.has_backup_power });
    if (query.has_power_connection !== undefined) qb.andWhere('listing.has_power_connection = :has_power_connection', { has_power_connection: query.has_power_connection });
    if (query.has_water_connection !== undefined) qb.andWhere('listing.has_water_connection = :has_water_connection', { has_water_connection: query.has_water_connection });
    if (query.has_drainage !== undefined) qb.andWhere('listing.has_drainage = :has_drainage', { has_drainage: query.has_drainage });
    if (query.is_corner_plot !== undefined) qb.andWhere('listing.is_corner_plot = :is_corner_plot', { is_corner_plot: query.is_corner_plot });
    if (query.is_rera_registered !== undefined) qb.andWhere('listing.is_rera_registered = :is_rera_registered', { is_rera_registered: query.is_rera_registered });
    if (query.has_clear_title !== undefined) qb.andWhere('listing.has_clear_title = :has_clear_title', { has_clear_title: query.has_clear_title });
    if (query.is_freehold !== undefined) qb.andWhere('listing.is_freehold = :is_freehold', { is_freehold: query.is_freehold });
    if (query.is_leasehold !== undefined) qb.andWhere('listing.is_leasehold = :is_leasehold', { is_leasehold: query.is_leasehold });

    if (query.min_number_of_floors) qb.andWhere('listing.number_of_floors >= :min_number_of_floors', { min_number_of_floors: query.min_number_of_floors });
    if (query.max_number_of_floors) qb.andWhere('listing.number_of_floors <= :max_number_of_floors', { max_number_of_floors: query.max_number_of_floors });

    // Geo-radius search
    if (query.latitude && query.longitude && query.radius_km) {
      const lat = query.latitude;
      const lng = query.longitude;
      const radius = query.radius_km;
      qb.andWhere(
        `(6371 * acos(cos(radians(:lat)) * cos(radians(listing.latitude)) * cos(radians(listing.longitude) - radians(:lng)) + sin(radians(:lat)) * sin(radians(listing.latitude)))) <= :radius`,
        { lat, lng, radius }
      );
    }

    // Text search
    if (query.search) {
      qb.andWhere(
        `(listing.title ILIKE :search OR listing.description ILIKE :search OR listing.address_line_1 ILIKE :search OR listing.city ILIKE :search OR listing.state ILIKE :search)`,
        { search: `%${query.search}%` }
      );
    }

    if (query.only_verified) qb.andWhere('listing.verified_at IS NOT NULL');
    if (query.only_featured) qb.andWhere('listing.is_featured = true');
    if (!query.include_inactive) qb.andWhere('listing.status IN (:...statuses)', { statuses: ['active', 'under_negotiation'] });

    if (query.created_after) qb.andWhere('listing.created_at >= :created_after', { created_after: query.created_after });
    if (query.created_before) qb.andWhere('listing.created_at <= :created_before', { created_before: query.created_before });
    if (query.published_after) qb.andWhere('listing.published_at >= :published_after', { published_after: query.published_after });
    if (query.published_before) qb.andWhere('listing.published_at <= :published_before', { published_before: query.published_before });

    // Sorting
    const sortFields = query.sort_by || ['published_at'];
    sortFields.forEach((field, index) => {
      const direction = field.startsWith('-') ? 'DESC' : 'ASC';
      const cleanField = field.replace('-', '');
      if (['price', 'area_sqft', 'price_per_sqft', 'monthly_rent', 'view_count', 'inquiry_count', 'created_at', 'published_at'].includes(cleanField)) {
        qb.addOrderBy(`listing.${cleanField}`, direction as 'ASC' | 'DESC');
      }
    });

    // Pagination
    const page = query.page || 1;
    const pageSize = Math.min(query.page_size || query.limit || 20, 100);
    const offset = query.offset || (page - 1) * pageSize;
    qb.skip(offset).take(pageSize);

    const [data, total] = await qb.getManyAndCount();
    return { data, total };
  }

  async publishListing(id: string, organization_id: string, userId: string): Promise<GeoListing> {
    const listing = await this.getListing(id, organization_id);
    if (listing.status !== 'draft' && listing.status !== 'rejected') {
      throw new BadRequestException('Only draft or rejected listings can be published');
    }
    listing.status = GeoListingStatus.PENDING_VERIFICATION;
    listing.published_at = new Date();
    listing.updated_by = userId;
    return this.listingRepo.save(listing);
  }

  async verifyListing(id: string, userId: string, approved: boolean, rejectionReason?: string): Promise<GeoListing> {
    const listing = await this.listingRepo.findOne({ where: { id } });
    if (!listing) throw new NotFoundException('Listing not found');
    
    if (approved) {
      listing.status = GeoListingStatus.ACTIVE;
      listing.verified_at = new Date();
      listing.verified_by = userId;
    } else {
      listing.status = GeoListingStatus.REJECTED;
      listing.rejection_reason = rejectionReason;
    }
    listing.updated_by = userId;
    return this.listingRepo.save(listing);
  }

  // ==================== IMAGES ====================

  async addImages(listingId: string, images: Array<{ url: string; thumbnail_url?: string; caption?: string; image_type?: string; is_primary?: boolean }>, userId: string): Promise<GeoListingImage[]> {
    const listing = await this.listingRepo.findOne({ where: { id: listingId } });
    if (!listing) throw new NotFoundException('Listing not found');

    // If any image is marked primary, unset others
    const hasPrimary = images.some(img => img.is_primary);
    if (hasPrimary) {
      await this.imageRepo.update({ listing_id: listingId, is_primary: true }, { is_primary: false });
    }

    const savedImages = await this.imageRepo.save(
      images.map((img, index) => this.imageRepo.create({
        listing_id: listingId,
        url: img.url,
        thumbnail_url: img.thumbnail_url,
        caption: img.caption,
        image_type: img.image_type || 'exterior',
        is_primary: img.is_primary || false,
        display_order: index,
      } as GeoListingImage))
    );
    return savedImages;
  }

  async deleteImage(imageId: string, organization_id: string): Promise<void> {
    const image = await this.imageRepo.findOne({
      where: { id: imageId },
      relations: ['listing'],
    });
    if (!image) throw new NotFoundException('Image not found');
    if (image.listing.organization_id !== organization_id) {
      throw new ForbiddenException('Not authorized to delete this image');
    }
    await this.imageRepo.delete(imageId);
  }

  // ==================== INQUIRIES ====================

  async createInquiry(data: {
    listing_id: string;
    buyer_organization_id: string;
    organizationId: string;
    subject: string;
    message?: string;
    budget_min?: number;
    budget_max?: number;
    transaction_type?: string;
    lease_term_years?: number;
    requires_financing?: boolean;
    is_cash_buyer?: boolean;
    requirements?: any;
    buyer_profile?: any;
    source?: string;
    created_by: string;
  }): Promise<GeoInquiry> {
    const listing = await this.listingRepo.findOne({ where: { id: data.listing_id } });
    if (!listing) throw new NotFoundException('Listing not found');

    const inquiry = this.inquiryRepo.create({
      ...data,
      status: 'new',
      priority: 'medium',
      created_by: data.created_by,
    } as unknown as GeoInquiry);

    const saved = await this.inquiryRepo.save(inquiry);

    // Increment inquiry count on listing
    await this.listingRepo.increment({ id: data.listing_id }, 'inquiry_count', 1);

    // Create initial message
    if (data.message) {
      await this.messageRepo.save(this.messageRepo.create({
        inquiry_id: saved.id,
        sender_id: data.created_by,
        sender_organization_id: data.buyer_organization_id,
        message_type: 'text',
        content: data.message,
      } as GeoInquiryMessage));
    }

    return saved;
  }

  async getInquiry(id: string, organizationId?: string): Promise<GeoInquiry> {
    const qb = this.inquiryRepo.createQueryBuilder('inquiry')
      .leftJoinAndSelect('inquiry.listing', 'listing')
      .leftJoinAndSelect('inquiry.buyerOrganization', 'buyerOrg')
      .leftJoinAndSelect('inquiry.assignee', 'assignee')
      .leftJoinAndSelect('inquiry.creator', 'creator')
      .leftJoinAndSelect('inquiry.messages', 'messages')
      .leftJoinAndSelect('messages.sender', 'msgSender')
      .where('inquiry.id = :id', { id });

    if (organizationId) {
      qb.andWhere('(inquiry.organization_id = :organizationId OR inquiry.buyer_organization_id = :organizationId)', { organizationId });
    }

    const inquiry = await qb.orderBy('messages.created_at', 'ASC').getOne();
    if (!inquiry) throw new NotFoundException('Inquiry not found');
    return inquiry;
  }

  async listInquiries(query: any, organization_id: string): Promise<{ data: GeoInquiry[]; total: number }> {
    const qb = this.inquiryRepo.createQueryBuilder('inquiry')
      .leftJoinAndSelect('inquiry.listing', 'listing')
      .leftJoinAndSelect('inquiry.buyerOrganization', 'buyerOrg')
      .leftJoinAndSelect('inquiry.assignee', 'assignee')
      .where('(inquiry.organization_id = :organization_id OR inquiry.buyer_organization_id = :organization_id)', { organization_id });

    if (query.status) qb.andWhere('inquiry.status = :status', { status: query.status });
    if (query.listing_id) qb.andWhere('inquiry.listing_id = :listing_id', { listing_id: query.listing_id });
    if (query.assigned_to) qb.andWhere('inquiry.assigned_to = :assigned_to', { assigned_to: query.assigned_to });
    if (query.priority) qb.andWhere('inquiry.priority = :priority', { priority: query.priority });

    const page = query.page || 1;
    const pageSize = Math.min(query.page_size || 20, 100);
    qb.skip((page - 1) * pageSize).take(pageSize);
    qb.orderBy('inquiry.created_at', 'DESC');

    const [data, total] = await qb.getManyAndCount();
    return { data, total };
  }

  async updateInquiryStatus(id: string, status: string, userId: string, organization_id: string): Promise<GeoInquiry> {
    const inquiry = await this.getInquiry(id, organization_id);
    inquiry.status = status as any;
    inquiry.updated_at = new Date();
    
    if (status === 'closed_won' || status === 'closed_lost') {
      inquiry.closed_at = new Date();
      inquiry.closed_by = userId;
    }
    if (status === 'responded') {
      inquiry.responded_at = new Date();
      inquiry.responded_by = userId;
    }
    
    return this.inquiryRepo.save(inquiry);
  }

  async addInquiryMessage(inquiryId: string, data: {
    sender_id: string;
    sender_organization_id: string;
    content?: string;
    message_type?: string;
    metadata?: any;
  }): Promise<GeoInquiryMessage> {
    const inquiry = await this.inquiryRepo.findOne({ where: { id: inquiryId } });
    if (!inquiry) throw new NotFoundException('Inquiry not found');

    const message = this.messageRepo.create({
      inquiry_id: inquiryId,
      ...data,
      message_type: data.message_type || 'text',
    } as GeoInquiryMessage);
    const saved = (await this.messageRepo.save(message)) as GeoInquiryMessage;

    // Update inquiry message count and last message time
    await this.inquiryRepo.increment({ id: inquiryId }, 'message_count', 1);
    await this.inquiryRepo.update(inquiryId, { last_message_at: new Date() });

    return saved;
  }

  // ==================== ZONES ====================

  async createZone(data: Partial<GeoZone>, userId: string): Promise<GeoZone> {
    const zone = this.zoneRepo.create({ ...data, created_by: userId, updated_by: userId });
    return this.zoneRepo.save(zone);
  }

  async getZone(id: string): Promise<GeoZone> {
    const zone = await this.zoneRepo.findOne({
      where: { id },
      relations: ['parent', 'children', 'organization', 'creator', 'updater'],
    });
    if (!zone) throw new NotFoundException('Zone not found');
    return zone;
  }

  async getZoneTree(organizationId?: string, rootId?: string): Promise<GeoZone[]> {
    const qb = this.zoneRepo.createQueryBuilder('zone')
      .leftJoinAndSelect('zone.children', 'children')
      .where('zone.is_active = true');

    if (organizationId) {
      qb.andWhere('zone.organization_id = :organizationId', { organizationId });
    }

    if (rootId) {
      qb.andWhere('zone.id = :rootId', { rootId });
    } else {
      qb.andWhere('zone.parent_id IS NULL');
    }

    qb.orderBy('zone.display_order', 'ASC').addOrderBy('zone.name', 'ASC');
    return qb.getMany();
  }

  async listZones(query: any): Promise<{ data: GeoZone[]; total: number }> {
    const qb = this.zoneRepo.createQueryBuilder('zone')
      .leftJoinAndSelect('zone.parent', 'parent')
      .leftJoinAndSelect('zone.organization', 'organization');

    if (query.organization_id) qb.andWhere('zone.organization_id = :organization_id', { organization_id: query.organization_id });
    if (query.level) qb.andWhere('zone.level = :level', { level: query.level });
    if (query.parent_id) qb.andWhere('zone.parent_id = :parent_id', { parent_id: query.parent_id });
    if (query.is_active !== undefined) qb.andWhere('zone.is_active = :is_active', { is_active: query.is_active });
    if (query.search) qb.andWhere('(zone.name ILIKE :search OR zone.code ILIKE :search)', { search: `%${query.search}%` });

    const page = query.page || 1;
    const pageSize = Math.min(query.page_size || 20, 100);
    qb.skip((page - 1) * pageSize).take(pageSize);
    qb.orderBy('zone.level', 'ASC').addOrderBy('zone.display_order', 'ASC').addOrderBy('zone.name', 'ASC');

    const [data, total] = await qb.getManyAndCount();
    return { data, total };
  }

  async updateZone(id: string, data: Partial<GeoZone>, userId: string): Promise<GeoZone> {
    const zone = await this.getZone(id);
    Object.assign(zone, data, { updated_by: userId });
    return this.zoneRepo.save(zone);
  }

  // ==================== TRANSACTIONS ====================

  async createTransaction(data: Partial<GeoTransaction>, userId: string): Promise<GeoTransaction> {
    const transaction = this.transactionRepo.create({ ...data, created_by: userId, updated_by: userId });
    return this.transactionRepo.save(transaction);
  }

  async getTransaction(id: string, organizationId?: string): Promise<GeoTransaction> {
    const qb = this.transactionRepo.createQueryBuilder('transaction')
      .leftJoinAndSelect('transaction.listing', 'listing')
      .leftJoinAndSelect('transaction.buyerOrganization', 'buyerOrg')
      .leftJoinAndSelect('transaction.sellerOrganization', 'sellerOrg')
      .leftJoinAndSelect('transaction.creator', 'creator')
      .leftJoinAndSelect('transaction.updater', 'updater')
      .where('transaction.id = :id', { id });

    if (organizationId) {
      qb.andWhere('(transaction.buyer_organization_id = :organizationId OR transaction.seller_organization_id = :organizationId)', { organizationId });
    }

    const transaction = await qb.getOne();
    if (!transaction) throw new NotFoundException('Transaction not found');
    return transaction;
  }

  async listTransactions(query: any, organization_id: string): Promise<{ data: GeoTransaction[]; total: number }> {
    const qb = this.transactionRepo.createQueryBuilder('transaction')
      .leftJoinAndSelect('transaction.listing', 'listing')
      .leftJoinAndSelect('transaction.buyerOrganization', 'buyerOrg')
      .leftJoinAndSelect('transaction.sellerOrganization', 'sellerOrg')
      .where('(transaction.buyer_organization_id = :organization_id OR transaction.seller_organization_id = :organization_id)', { organization_id });

    if (query.status) qb.andWhere('transaction.status = :status', { status: query.status });
    if (query.stage) qb.andWhere('transaction.stage = :stage', { stage: query.stage });
    if (query.listing_id) qb.andWhere('transaction.listing_id = :listing_id', { listing_id: query.listing_id });

    const page = query.page || 1;
    const pageSize = Math.min(query.page_size || 20, 100);
    qb.skip((page - 1) * pageSize).take(pageSize);
    qb.orderBy('transaction.created_at', 'DESC');

    const [data, total] = await qb.getManyAndCount();
    return { data, total };
  }

  async updateTransactionStatus(id: string, status: string, stage: string, userId: string, organization_id: string): Promise<GeoTransaction> {
    const transaction = await this.getTransaction(id, organization_id);
    transaction.status = status as any;
    transaction.stage = stage as any;
    transaction.updated_by = userId;

    if (status === 'completed') {
      transaction.completed_at = new Date();
      transaction.completed_by = userId;
    }
    if (status === 'cancelled') {
      transaction.cancelled_at = new Date();
      transaction.cancelled_by = userId;
    }

    return this.transactionRepo.save(transaction);
  }

  // ==================== ANALYTICS ====================

  async getMarketTrends(query: { city?: string; state?: string; listing_type?: string; zone_type?: string }): Promise<any> {
    const qb = this.listingRepo.createQueryBuilder('listing')
      .where('listing.status = :status', { status: 'active' });

    if (query.city) qb.andWhere('listing.city ILIKE :city', { city: `%${query.city}%` });
    if (query.state) qb.andWhere('listing.state ILIKE :state', { state: `%${query.state}%` });
    if (query.listing_type) qb.andWhere('listing.listing_type = :listing_type', { listing_type: query.listing_type });
    if (query.zone_type) qb.andWhere('listing.zone_type = :zone_type', { zone_type: query.zone_type });

    const stats = await qb
      .select([
        'COUNT(*) as total_listings',
        'AVG(listing.price_per_sqft) as avg_price_per_sqft',
        'MIN(listing.price_per_sqft) as min_price_per_sqft',
        'MAX(listing.price_per_sqft) as max_price_per_sqft',
        'AVG(listing.monthly_rent_per_sqft) as avg_rent_per_sqft',
        'AVG(listing.area_sqft) as avg_area_sqft',
        'SUM(listing.area_sqft) as total_area_sqft',
      ])
      .getRawOne();

    const byType = await qb.clone()
      .select('listing.listing_type', 'type')
      .addSelect('COUNT(*)', 'count')
      .addSelect('AVG(listing.price_per_sqft)', 'avg_price')
      .groupBy('listing.listing_type')
      .getRawMany();

    const byTransactionType = await qb.clone()
      .select('listing.transaction_type', 'type')
      .addSelect('COUNT(*)', 'count')
      .addSelect('AVG(listing.price_per_sqft)', 'avg_price')
      .groupBy('listing.transaction_type')
      .getRawMany();

    const byCity = await qb.clone()
      .select('listing.city', 'city')
      .addSelect('COUNT(*)', 'count')
      .addSelect('AVG(listing.price_per_sqft)', 'avg_price')
      .groupBy('listing.city')
      .orderBy('count', 'DESC')
      .limit(10)
      .getRawMany();

    return {
      summary: stats,
      by_listing_type: byType,
      by_transaction_type: byTransactionType,
      top_cities: byCity,
    };
  }

  async getOrganizationStats(organizationId: string): Promise<any> {
    const listings = await this.listingRepo
      .createQueryBuilder('listing')
      .where('listing.organization_id = :organizationId', { organizationId })
      .select([
        'COUNT(*) as total',
        'SUM(CASE WHEN listing.status = :active THEN 1 ELSE 0 END) as active',
        'SUM(CASE WHEN listing.status = :draft THEN 1 ELSE 0 END) as draft',
        'SUM(CASE WHEN listing.status = :pending THEN 1 ELSE 0 END) as pending',
        'SUM(CASE WHEN listing.status = :sold THEN 1 ELSE 0 END) as sold',
        'SUM(listing.view_count) as total_views',
        'SUM(listing.inquiry_count) as total_inquiries',
      ])
      .setParameters({ active: 'active', draft: 'draft', pending: 'pending_verification', sold: 'sold' })
      .getRawOne();

    const inquiries = await this.inquiryRepo
      .createQueryBuilder('inquiry')
      .where('inquiry.organization_id = :organizationId', { organizationId })
      .select([
        'COUNT(*) as total',
        'SUM(CASE WHEN inquiry.status = :new THEN 1 ELSE 0 END) as new',
        'SUM(CASE WHEN inquiry.status = :negotiating THEN 1 ELSE 0 END) as negotiating',
        'SUM(CASE WHEN inquiry.status = :closed_won THEN 1 ELSE 0 END) as won',
        'SUM(CASE WHEN inquiry.status = :closed_lost THEN 1 ELSE 0 END) as lost',
      ])
      .setParameters({ new: 'new', negotiating: 'negotiating', closed_won: 'closed_won', closed_lost: 'closed_lost' })
      .getRawOne();

    const transactions = await this.transactionRepo
      .createQueryBuilder('transaction')
      .where('(transaction.buyer_organization_id = :organizationId OR transaction.seller_organization_id = :organizationId)', { organizationId })
      .select([
        'COUNT(*) as total',
        'SUM(CASE WHEN transaction.status = :completed THEN 1 ELSE 0 END) as completed',
        'SUM(transaction.agreed_price) as total_value',
      ])
      .setParameters({ completed: 'completed' })
      .getRawOne();

    return {
      listings: listings,
      inquiries: inquiries,
      transactions: transactions,
    };
  }

  // ==================== HELPER METHODS ====================

  private async generateReferenceNumber(organizationId: string): Promise<string> {
    const prefix = 'GEO';
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const count = await this.listingRepo.count({ where: { organization_id: organizationId } });
    const sequence = String(count + 1).padStart(4, '0');
    return `${prefix}-${dateStr}-${sequence}`;
  }
}
