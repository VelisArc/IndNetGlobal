import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, ILike, MoreThanOrEqual, LessThanOrEqual, IsNull, Not, Between } from 'typeorm';
import { PublicProduct, PublicListingStatus } from './entities/public-product.entity';
import { PublicProductReview, ReviewStatus } from './entities/public-product-review.entity';
import { PublicCategory, CategoryStatus } from './entities/public-category.entity';
import {
  PublicInquiry,
  PublicInquiryMessage,
  PublicInquiryStatus,
  PublicInquiryType,
} from './entities/public-inquiry.entity';
import { CreatePublicProductDto } from './dto/create-public-product.dto';
import { PublicProductQueryDto } from './dto/public-product-query.dto';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { Product } from '../catalog/entities/product.entity';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class PublicMarketplaceService {
  private readonly logger = new Logger(PublicMarketplaceService.name);

  constructor(
    @InjectRepository(PublicProduct)
    private readonly productRepo: Repository<PublicProduct>,
    @InjectRepository(PublicProductReview)
    private readonly reviewRepo: Repository<PublicProductReview>,
    @InjectRepository(PublicCategory)
    private readonly categoryRepo: Repository<PublicCategory>,
    @InjectRepository(PublicInquiry)
    private readonly inquiryRepo: Repository<PublicInquiry>,
    @InjectRepository(PublicInquiryMessage)
    private readonly messageRepo: Repository<PublicInquiryMessage>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Product)
    private readonly internalProductRepo: Repository<Product>,
  ) {}

  // ==================== PRODUCT MANAGEMENT ====================

  async createProduct(dto: CreatePublicProductDto, user_id: string): Promise<PublicProduct> {
    const organization = await this.orgRepo.findOne({ where: { id: dto.organization_id } });
    if (!organization) {
      throw new NotFoundException('Organization not found');
    }

    // Generate slug if not provided
    const slug = dto.slug || this.generateSlug(dto.name);
    const existingSlug = await this.productRepo.findOne({ where: { slug } });
    if (existingSlug) {
      throw new BadRequestException('Product with this slug already exists');
    }

    // Generate SKU if not provided
    const sku = dto.sku || this.generateSku(dto.name, dto.organization_id);
    const existingSku = await this.productRepo.findOne({ where: { sku } });
    if (existingSku) {
      throw new BadRequestException('Product with this SKU already exists');
    }

    // Set primary image
    if (dto.images?.length) {
      const primaryCount = dto.images.filter(img => img.is_primary).length;
      if (primaryCount === 0) {
        dto.images[0].is_primary = true;
      } else if (primaryCount > 1) {
        throw new BadRequestException('Only one image can be primary');
      }
      // Set sort order
      dto.images.forEach((img, index) => {
        if (img.sort_order === undefined) img.sort_order = index;
      });
    }

    const product = this.productRepo.create({
      ...dto,
      organization_id: dto.organization_id,
      slug,
      sku,
      sold_quantity: 0,
      view_count: 0,
      click_count: 0,
      favorite_count: 0,
      share_count: 0,
      inquiry_count: 0,
      order_count: 0,
      rating_average: 0,
      rating_count: 0,
      rating_distribution: { '5': 0, '4': 0, '3': 0, '2': 0, '1': 0 },
      created_by: user_id,
      updated_by: user_id,
    });

    const saved = await this.productRepo.save(product);
    this.logger.log(`Created public product ${saved.name} (${saved.slug})`);
    return saved;
  }

  async getProduct(id: string, organizationId?: string): Promise<PublicProduct> {
    const qb = this.productRepo.createQueryBuilder('product')
      .leftJoinAndSelect('product.organization', 'organization')
      .leftJoinAndSelect('product.creator', 'creator')
      .leftJoinAndSelect('product.updater', 'updater')
      .where('product.id = :id', { id });

    if (organizationId) {
      qb.andWhere('product.organization_id = :organizationId', { organizationId });
    }

    const product = await qb.getOne();
    if (!product) {
      throw new NotFoundException('Product not found');
    }

    // Increment view count
    await this.productRepo.increment({ id }, 'view_count', 1);
    return product;
  }

  async getProductBySlug(slug: string): Promise<PublicProduct> {
    const product = await this.productRepo.findOne({
      where: { slug, status: PublicListingStatus.ACTIVE },
      relations: ['organization', 'reviews', 'reviews.user'],
    });
    if (!product) throw new NotFoundException('Product not found');
    
    await this.productRepo.increment({ id: product.id }, 'view_count', 1);
    return product;
  }

  async updateProduct(id: string, dto: Partial<CreatePublicProductDto>, user_id: string, organization_id: string): Promise<PublicProduct> {
    const product = await this.getProduct(id, organization_id);
    Object.assign(product, dto, { updated_by: user_id });
    return this.productRepo.save(product);
  }

  async deleteProduct(id: string, organization_id: string): Promise<void> {
    const product = await this.getProduct(id, organization_id);
    await this.productRepo.softDelete(id);
    this.logger.log(`Deleted public product ${product.name} (${id})`);
  }

  async listProducts(query: PublicProductQueryDto, organizationId?: string): Promise<{ data: PublicProduct[]; total: number }> {
    const qb = this.productRepo.createQueryBuilder('product')
      .leftJoinAndSelect('product.organization', 'organization')
      .where('product.status = :status', { status: 'active' });

    if (organizationId && query.include_draft) {
      qb.andWhere('(product.organization_id = :organizationId OR product.status = :active)', { organizationId });
    } else if (organizationId) {
      qb.andWhere('product.organization_id = :organizationId', { organizationId });
    }

    if (query.category_id) qb.andWhere('product.category_id = :category_id', { category_id: query.category_id });
    if (query.brand_id) qb.andWhere('product.brand_id = :brand_id', { brand_id: query.brand_id });
    if (query.status && organizationId) qb.andWhere('product.status = :status', { status: query.status });
    if (query.product_type) qb.andWhere('product.product_type = :product_type', { product_type: query.product_type });

    if (query.min_price) qb.andWhere('product.price >= :min_price', { min_price: query.min_price });
    if (query.max_price) qb.andWhere('product.price <= :max_price', { max_price: query.max_price });

    if (query.tags?.length) qb.andWhere('product.tags @> :tags', { tags: query.tags });
    if (query.features?.length) qb.andWhere('product.features @> :features', { features: query.features });

    if (query.is_featured !== undefined) qb.andWhere('product.is_featured = :is_featured', { is_featured: query.is_featured });
    if (query.is_bestseller !== undefined) qb.andWhere('product.is_bestseller = :is_bestseller', { is_bestseller: query.is_bestseller });
    if (query.is_new_arrival !== undefined) qb.andWhere('product.is_new_arrival = :is_new_arrival', { is_new_arrival: query.is_new_arrival });
    if (query.is_on_sale !== undefined) qb.andWhere('product.is_on_sale = :is_on_sale', { is_on_sale: query.is_on_sale });
    if (query.in_stock) qb.andWhere('product.quantity > product.reserved_quantity');

    if (query.min_rating) qb.andWhere('product.rating_average >= :min_rating', { min_rating: query.min_rating });

    if (query.search) {
      qb.andWhere(
        `(product.name ILIKE :search OR product.description ILIKE :search OR product.short_description ILIKE :search OR product.sku ILIKE :search OR product.tags @> :searchTags)`,
        { search: `%${query.search}%`, searchTags: [query.search] }
      );
    }

    if (query.created_after) qb.andWhere('product.created_at >= :created_after', { created_after: query.created_after });
    if (query.created_before) qb.andWhere('product.created_at <= :created_before', { created_before: query.created_before });
    if (query.published_after) qb.andWhere('product.published_at >= :published_after', { published_after: query.published_after });
    if (query.published_before) qb.andWhere('product.published_at <= :published_before', { published_before: query.published_before });

    // Sorting
    const sortFields = query.sort_by || ['-created_at'];
    sortFields.forEach((field) => {
      const direction = field.startsWith('-') ? 'DESC' : 'ASC';
      const cleanField = field.replace('-', '');
      if (['price', 'rating_average', 'view_count', 'sold_quantity', 'created_at', 'published_at', 'name'].includes(cleanField)) {
        qb.addOrderBy(`product.${cleanField}`, direction as 'ASC' | 'DESC');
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

  async publishProduct(id: string, organization_id: string, user_id: string): Promise<PublicProduct> {
    const product = await this.getProduct(id, organization_id);
    if (product.status !== 'draft' && product.status !== 'rejected') {
      throw new BadRequestException('Only draft or rejected products can be published');
    }
    product.status = PublicListingStatus.PENDING_REVIEW;
    product.published_at = new Date();
    product.updated_by = user_id;
    return this.productRepo.save(product);
  }

  async approveProduct(id: string, user_id: string): Promise<PublicProduct> {
    const product = await this.productRepo.findOne({ where: { id } });
    if (!product) throw new NotFoundException('Product not found');
    
    product.status = PublicListingStatus.ACTIVE;
    product.published_at = new Date();
    product.updated_by = user_id;
    return this.productRepo.save(product);
  }

  async rejectProduct(id: string, user_id: string, reason: string): Promise<PublicProduct> {
    const product = await this.productRepo.findOne({ where: { id } });
    if (!product) throw new NotFoundException('Product not found');
    
    product.status = PublicListingStatus.REJECTED;
    product.updated_by = user_id;
    // Store rejection reason in metadata or separate field
    return this.productRepo.save(product);
  }

  // ==================== REVIEWS ====================

  async createReview(data: {
    product_id: string;
    organizationId: string;
    user_id: string;
    rating: number;
    title?: string;
    content?: string;
    pros?: string[];
    cons?: string[];
    images?: any[];
    videos?: any[];
    verified_purchase?: boolean;
    order_id?: string;
  }): Promise<PublicProductReview> {
    const product = await this.productRepo.findOne({ where: { id: data.product_id } });
    if (!product) throw new NotFoundException('Product not found');

    if (data.rating < 1 || data.rating > 5) {
      throw new BadRequestException('Rating must be between 1 and 5');
    }

    const review = this.reviewRepo.create({
      product_id: data.product_id,
      organization_id: data.organizationId,
      user_id: data.user_id,
      rating: data.rating,
      title: data.title,
      content: data.content,
      pros: data.pros,
      cons: data.cons,
      images: data.images,
      videos: data.videos,
      verified_purchase: data.verified_purchase,
      order_id: data.order_id,
      status: ReviewStatus.PENDING,
      helpful_count: 0,
      unhelpful_count: 0,
    });

    const saved = await this.reviewRepo.save(review);

    // Update product rating stats
    await this.updateProductRating(product.id);

    return saved;
  }

  async getReview(id: string): Promise<PublicProductReview> {
    const review = await this.reviewRepo.findOne({
      where: { id },
      relations: ['product', 'organization', 'user'],
    });
    if (!review) throw new NotFoundException('Review not found');
    return review;
  }

  async listReviews(query: any): Promise<{ data: PublicProductReview[]; total: number }> {
    const qb = this.reviewRepo.createQueryBuilder('review')
      .leftJoinAndSelect('review.product', 'product')
      .leftJoinAndSelect('review.organization', 'organization')
      .leftJoinAndSelect('review.user', 'user');

    if (query.product_id) qb.andWhere('review.product_id = :product_id', { product_id: query.product_id });
    if (query.organization_id) qb.andWhere('review.organization_id = :organization_id', { organization_id: query.organization_id });
    if (query.user_id) qb.andWhere('review.user_id = :user_id', { user_id: query.user_id });
    if (query.status) qb.andWhere('review.status = :status', { status: query.status });
    if (query.rating) qb.andWhere('review.rating = :rating', { rating: query.rating });
    if (query.verified_purchase !== undefined) qb.andWhere('review.verified_purchase = :verified_purchase', { verified_purchase: query.verified_purchase });

    const page = query.page || 1;
    const pageSize = Math.min(query.page_size || 20, 100);
    qb.skip((page - 1) * pageSize).take(pageSize);
    qb.orderBy('review.created_at', 'DESC');

    const [data, total] = await qb.getManyAndCount();
    return { data, total };
  }

  async moderateReview(id: string, status: string, user_id: string, notes?: string): Promise<PublicProductReview> {
    const review = await this.getReview(id);
    review.status = status as any;
    review.moderated_by = user_id;
    review.moderated_at = new Date();
    review.moderation_notes = notes;

    if (status === 'approved') {
      review.published_at = new Date();
    }

    const saved = await this.reviewRepo.save(review);

    // Update product rating if approved
    if (status === 'approved') {
      await this.updateProductRating(review.product_id);
    }

    return saved;
  }

  async addSellerResponse(reviewId: string, data: {
    content: string;
    responded_by: string;
  }): Promise<PublicProductReview> {
    const review = await this.getReview(reviewId);
    review.seller_response = {
      content: data.content,
      responded_by: data.responded_by,
      responded_at: new Date().toISOString(),
    };
    return this.reviewRepo.save(review);
  }

  async voteReview(reviewId: string, helpful: boolean): Promise<PublicProductReview> {
    const review = await this.getReview(reviewId);
    if (helpful) {
      review.helpful_count += 1;
    } else {
      review.unhelpful_count += 1;
    }
    return this.reviewRepo.save(review);
  }

  private async updateProductRating(productId: string): Promise<void> {
    const stats = await this.reviewRepo
      .createQueryBuilder('review')
      .where('review.product_id = :productId', { productId })
      .andWhere('review.status = :status', { status: 'approved' })
      .select([
        'COUNT(*) as count',
        'AVG(review.rating) as avg',
        'SUM(CASE WHEN review.rating = 5 THEN 1 ELSE 0 END) as r5',
        'SUM(CASE WHEN review.rating = 4 THEN 1 ELSE 0 END) as r4',
        'SUM(CASE WHEN review.rating = 3 THEN 1 ELSE 0 END) as r3',
        'SUM(CASE WHEN review.rating = 2 THEN 1 ELSE 0 END) as r2',
        'SUM(CASE WHEN review.rating = 1 THEN 1 ELSE 0 END) as r1',
      ])
      .getRawOne();

    await this.productRepo.update(productId, {
      rating_count: parseInt(stats.count) || 0,
      rating_average: parseFloat(stats.avg) || 0,
      rating_distribution: {
        '5': parseInt(stats.r5) || 0,
        '4': parseInt(stats.r4) || 0,
        '3': parseInt(stats.r3) || 0,
        '2': parseInt(stats.r2) || 0,
        '1': parseInt(stats.r1) || 0,
      },
    });
  }

  // ==================== CATEGORIES ====================

  async createCategory(data: {
    parent_id?: string;
    name: string;
    slug?: string;
    description?: string;
    image_url?: string;
    icon?: string;
    status?: string;
    display_order?: number;
    attributes?: any[];
    seo?: any;
    metadata?: any;
  }): Promise<PublicCategory> {
    const slug = data.slug || this.generateSlug(data.name);
    const existing = await this.categoryRepo.findOne({ where: { slug } });
    if (existing) throw new BadRequestException('Category with this slug already exists');

    let level = 0;
    if (data.parent_id) {
      const parent = await this.categoryRepo.findOne({ where: { id: data.parent_id } });
      if (!parent) throw new NotFoundException('Parent category not found');
      level = parent.level + 1;
    }

    const category = this.categoryRepo.create({
      parent_id: data.parent_id,
      slug,
      level,
      name: data.name,
      description: data.description,
      image_url: data.image_url,
      icon: data.icon,
      status: (data.status || CategoryStatus.ACTIVE) as CategoryStatus,
      display_order: data.display_order,
      attributes: data.attributes,
      seo: data.seo,
      metadata: data.metadata,
      product_count: 0,
    });

    return this.categoryRepo.save(category);
  }

  async getCategory(id: string): Promise<PublicCategory> {
    const category = await this.categoryRepo.findOne({
      where: { id },
      relations: ['parent', 'children'],
    });
    if (!category) throw new NotFoundException('Category not found');
    return category;
  }

  async getCategoryBySlug(slug: string): Promise<PublicCategory> {
    const category = await this.categoryRepo.findOne({
      where: { slug, status: CategoryStatus.ACTIVE },
      relations: ['parent', 'children'],
    });
    if (!category) throw new NotFoundException('Category not found');
    return category;
  }

  async getCategoryTree(rootId?: string): Promise<PublicCategory[]> {
    const qb = this.categoryRepo.createQueryBuilder('category')
      .leftJoinAndSelect('category.children', 'children')
      .where('category.status = :status', { status: 'active' });

    if (rootId) {
      qb.andWhere('category.id = :rootId', { rootId });
    } else {
      qb.andWhere('category.parent_id IS NULL');
    }

    qb.orderBy('category.display_order', 'ASC').addOrderBy('category.name', 'ASC');
    return qb.getMany();
  }

  async listCategories(query: any): Promise<{ data: PublicCategory[]; total: number }> {
    const qb = this.categoryRepo.createQueryBuilder('category')
      .leftJoinAndSelect('category.parent', 'parent');

    if (query.parent_id) qb.andWhere('category.parent_id = :parent_id', { parent_id: query.parent_id });
    if (query.status) qb.andWhere('category.status = :status', { status: query.status });
    if (query.search) qb.andWhere('(category.name ILIKE :search OR category.description ILIKE :search)', { search: `%${query.search}%` });

    const page = query.page || 1;
    const pageSize = Math.min(query.page_size || 20, 100);
    qb.skip((page - 1) * pageSize).take(pageSize);
    qb.orderBy('category.level', 'ASC').addOrderBy('category.display_order', 'ASC').addOrderBy('category.name', 'ASC');

    const [data, total] = await qb.getManyAndCount();
    return { data, total };
  }

  async updateCategory(id: string, data: any): Promise<PublicCategory> {
    const category = await this.getCategory(id);
    Object.assign(category, data);
    return this.categoryRepo.save(category);
  }

  async incrementProductCount(categoryId: string, delta: number = 1): Promise<void> {
    await this.categoryRepo.increment({ id: categoryId }, 'product_count', delta);
  }

  // ==================== INQUIRIES ====================

  async createInquiry(data: {
    organizationId: string;
    product_id?: string;
    buyer_organization_id: string;
    seller_organization_id: string;
    inquiry_type?: string;
    subject: string;
    message?: string;
    quantity?: number;
    budget_min?: number;
    budget_max?: number;
    requirements?: any;
    buyer_info?: any;
    created_by: string;
  }): Promise<PublicInquiry> {
    let sellerOrgId = data.seller_organization_id;
    
    if (data.product_id) {
      const product = await this.productRepo.findOne({ where: { id: data.product_id } });
      if (!product) throw new NotFoundException('Product not found');
      sellerOrgId = product.organization_id;
      await this.productRepo.increment({ id: data.product_id }, 'inquiry_count', 1);
    }

    const inquiry = this.inquiryRepo.create({
      organization_id: data.organizationId,
      product_id: data.product_id,
      buyer_organization_id: data.buyer_organization_id,
      seller_organization_id: sellerOrgId,
      inquiry_type: data.inquiry_type as PublicInquiryType,
      status: PublicInquiryStatus.NEW,
      subject: data.subject,
      message: data.message,
      quantity: data.quantity,
      budget_min: data.budget_min,
      budget_max: data.budget_max,
      requirements: data.requirements,
      buyer_info: data.buyer_info,
      message_count: 0,
      created_by: data.created_by,
    });

    const saved = await this.inquiryRepo.save(inquiry);

    // Create initial message
    if (data.message) {
      await this.messageRepo.save(this.messageRepo.create({
        inquiry_id: saved.id,
        sender_id: data.created_by,
        sender_organization_id: data.buyer_organization_id,
        message_type: 'text',
        content: data.message,
      }));
    }

    return saved;
  }

  async getInquiry(id: string, organizationId?: string): Promise<PublicInquiry> {
    const qb = this.inquiryRepo.createQueryBuilder('inquiry')
      .leftJoinAndSelect('inquiry.product', 'product')
      .leftJoinAndSelect('inquiry.buyerOrganization', 'buyerOrg')
      .leftJoinAndSelect('inquiry.sellerOrganization', 'sellerOrg')
      .leftJoinAndSelect('inquiry.creator', 'creator')
      .leftJoinAndSelect('inquiry.messages', 'messages')
      .leftJoinAndSelect('messages.sender', 'msgSender')
      .where('inquiry.id = :id', { id });

    if (organizationId) {
      qb.andWhere('(inquiry.buyer_organization_id = :organizationId OR inquiry.seller_organization_id = :organizationId)', { organizationId });
    }

    const inquiry = await qb.orderBy('messages.created_at', 'ASC').getOne();
    if (!inquiry) throw new NotFoundException('Inquiry not found');
    return inquiry;
  }

  async listInquiries(query: any, organization_id: string): Promise<{ data: PublicInquiry[]; total: number }> {
    const qb = this.inquiryRepo.createQueryBuilder('inquiry')
      .leftJoinAndSelect('inquiry.product', 'product')
      .leftJoinAndSelect('inquiry.buyerOrganization', 'buyerOrg')
      .leftJoinAndSelect('inquiry.sellerOrganization', 'sellerOrg')
      .where('(inquiry.buyer_organization_id = :organization_id OR inquiry.seller_organization_id = :organization_id)', { organization_id });

    if (query.status) qb.andWhere('inquiry.status = :status', { status: query.status });
    if (query.product_id) qb.andWhere('inquiry.product_id = :product_id', { product_id: query.product_id });
    if (query.inquiry_type) qb.andWhere('inquiry.inquiry_type = :inquiry_type', { inquiry_type: query.inquiry_type });

    const page = query.page || 1;
    const pageSize = Math.min(query.page_size || 20, 100);
    qb.skip((page - 1) * pageSize).take(pageSize);
    qb.orderBy('inquiry.created_at', 'DESC');

    const [data, total] = await qb.getManyAndCount();
    return { data, total };
  }

  async respondToInquiry(inquiryId: string, data: {
    responded_by: string;
    response_message: string;
    quoted_price?: number;
    quoted_quantity?: number;
    lead_time_days?: number;
    terms?: string;
    attachments?: any[];
  }): Promise<PublicInquiry> {
    const inquiry = await this.inquiryRepo.findOne({ where: { id: inquiryId } });
    if (!inquiry) throw new NotFoundException('Inquiry not found');

    inquiry.status = PublicInquiryStatus.QUOTED;
    inquiry.responded_at = new Date();
    inquiry.responded_by = data.responded_by;
    inquiry.seller_response = {
      responded: true,
      responded_at: new Date().toISOString(),
      responded_by: data.responded_by,
      response_message: data.response_message,
      quoted_price: data.quoted_price,
      quoted_quantity: data.quoted_quantity,
      lead_time_days: data.lead_time_days,
      terms: data.terms,
      attachments: data.attachments,
    };

    const saved = await this.inquiryRepo.save(inquiry);

    // Add response message
    await this.messageRepo.save(this.messageRepo.create({
      inquiry_id: inquiryId,
      sender_id: data.responded_by,
      sender_organization_id: inquiry.seller_organization_id,
      message_type: 'quote',
      content: data.response_message,
      metadata: {
        quote_amount: data.quoted_price,
        quote_terms: data.terms,
      },
    }));

    return saved;
  }

  async addInquiryMessage(inquiryId: string, data: {
    sender_id: string;
    sender_organization_id: string;
    content?: string;
    message_type?: string;
    metadata?: any;
  }): Promise<PublicInquiryMessage> {
    const inquiry = await this.inquiryRepo.findOne({ where: { id: inquiryId } });
    if (!inquiry) throw new NotFoundException('Inquiry not found');

    const message = this.messageRepo.create({
      inquiry_id: inquiryId,
      ...data,
      message_type: data.message_type || 'text',
    });

    const saved = await this.messageRepo.save(message);

    await this.inquiryRepo.increment({ id: inquiryId }, 'message_count', 1);
    await this.inquiryRepo.update(inquiryId, { last_message_at: new Date() });

    return saved;
  }

  // ==================== ANALYTICS ====================

  async getProductStats(organizationId: string): Promise<any> {
    const stats = await this.productRepo
      .createQueryBuilder('product')
      .where('product.organization_id = :organizationId', { organizationId })
      .select([
        'COUNT(*) as total',
        'SUM(CASE WHEN product.status = :active THEN 1 ELSE 0 END) as active',
        'SUM(CASE WHEN product.status = :draft THEN 1 ELSE 0 END) as draft',
        'SUM(CASE WHEN product.status = :pending THEN 1 ELSE 0 END) as pending',
        'SUM(product.view_count) as total_views',
        'SUM(product.click_count) as total_clicks',
        'SUM(product.inquiry_count) as total_inquiries',
        'SUM(product.order_count) as total_orders',
        'SUM(product.sold_quantity) as total_sold',
        'AVG(product.rating_average) as avg_rating',
      ])
      .setParameters({ active: 'active', draft: 'draft', pending: 'pending_review' })
      .getRawOne();

    const byStatus = await this.productRepo
      .createQueryBuilder('product')
      .where('product.organization_id = :organizationId', { organizationId })
      .select('product.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .groupBy('product.status')
      .getRawMany();

    const byType = await this.productRepo
      .createQueryBuilder('product')
      .where('product.organization_id = :organizationId', { organizationId })
      .select('product.product_type', 'type')
      .addSelect('COUNT(*)', 'count')
      .groupBy('product.product_type')
      .getRawMany();

    const topProducts = await this.productRepo
      .createQueryBuilder('product')
      .where('product.organization_id = :organizationId', { organizationId })
      .andWhere('product.status = :active', { active: 'active' })
      .orderBy('product.view_count', 'DESC')
      .limit(10)
      .select(['product.id', 'product.name', 'product.slug', 'product.view_count', 'product.sold_quantity', 'product.rating_average'])
      .getMany();

    return {
      summary: stats,
      by_status: byStatus,
      by_type: byType,
      top_products: topProducts,
    };
  }

  async getInquiryStats(organizationId: string): Promise<any> {
    const stats = await this.inquiryRepo
      .createQueryBuilder('inquiry')
      .where('(inquiry.buyer_organization_id = :organizationId OR inquiry.seller_organization_id = :organizationId)', { organizationId })
      .select([
        'COUNT(*) as total',
        'SUM(CASE WHEN inquiry.status = :new THEN 1 ELSE 0 END) as new',
        'SUM(CASE WHEN inquiry.status = :quoted THEN 1 ELSE 0 END) as quoted',
        'SUM(CASE WHEN inquiry.status = :converted THEN 1 ELSE 0 END) as converted',
        'SUM(CASE WHEN inquiry.status = :closed_won THEN 1 ELSE 0 END) as won',
        'SUM(CASE WHEN inquiry.status = :closed_lost THEN 1 ELSE 0 END) as lost',
      ])
      .setParameters({ new: 'new', quoted: 'quoted', converted: 'converted', closed_won: 'closed_won', closed_lost: 'closed_lost' })
      .getRawOne();

    const byType = await this.inquiryRepo
      .createQueryBuilder('inquiry')
      .where('(inquiry.buyer_organization_id = :organizationId OR inquiry.seller_organization_id = :organizationId)', { organizationId })
      .select('inquiry.inquiry_type', 'type')
      .addSelect('COUNT(*)', 'count')
      .groupBy('inquiry.inquiry_type')
      .getRawMany();

    return {
      summary: stats,
      by_type: byType,
    };
  }

  // ==================== HELPER METHODS ====================

  private generateSlug(name: string): string {
    return name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')
      + '-' + Date.now().toString(36).slice(-6);
  }

  private generateSku(name: string, orgId: string): string {
    const prefix = name.substring(0, 3).toUpperCase().replace(/[^A-Z]/g, 'X');
    const orgSuffix = orgId.slice(-4).toUpperCase();
    const timestamp = Date.now().toString(36).toUpperCase().slice(-6);
    return `${prefix}-${orgSuffix}-${timestamp}`;
  }
}
