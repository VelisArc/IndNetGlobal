import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, ILike, LessThanOrEqual, MoreThanOrEqual, Repository } from 'typeorm';
import { Product } from '../../catalog/entities/product.entity';
import { Category } from '../../catalog/entities/category.entity';
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';
import { ReviewEntity, ReviewType, ReviewStatus } from '../entities/review.entity';
import { FeaturedListingEntity, FeaturedListingType, FeaturedListingStatus } from '../entities/featured-listing.entity';
import { VerificationRequestEntity, VerificationType, VerificationStatus, VerificationLevel } from '../entities/verification-request.entity';
import { MarketplaceSearchEntity, SearchType } from '../entities/marketplace-search.entity';
import { QuoteRequest } from '../../procurement/entities/quote-request.entity';
import { Quote } from '../../procurement/entities/quote.entity';

type PageResult<T> = { data: T[]; total: number; page: number; limit: number; totalPages: number };

@Injectable()
export class MarketplacePublicService {
  constructor(
    @InjectRepository(Product) private readonly productRepo: Repository<Product>,
    @InjectRepository(Category) private readonly categoryRepo: Repository<Category>,
    @InjectRepository(SupplierProfile) private readonly supplierRepo: Repository<SupplierProfile>,
    @InjectRepository(ReviewEntity) private readonly reviewRepo: Repository<ReviewEntity>,
    @InjectRepository(FeaturedListingEntity) private readonly featuredListingRepo: Repository<FeaturedListingEntity>,
    @InjectRepository(VerificationRequestEntity) private readonly verificationRepo: Repository<VerificationRequestEntity>,
    @InjectRepository(MarketplaceSearchEntity) private readonly searchRepo: Repository<MarketplaceSearchEntity>,
    @InjectRepository(QuoteRequest) private readonly quoteRequestRepo: Repository<QuoteRequest>,
    @InjectRepository(Quote) private readonly quoteRepo: Repository<Quote>,
  ) {}

  async searchProducts(params: {
    query?: string; category_id?: string; brand_id?: string; supplier_id?: string;
    price_min?: number; price_max?: number; location?: string; radius_km?: number;
    filters?: Record<string, any>; sort_by?: 'relevance' | 'price_asc' | 'price_desc' | 'newest' | 'rating';
    page?: number; limit?: number;
  }): Promise<PageResult<Product>> {
    const page = Math.max(1, Number(params.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(params.limit) || 20));
    const qb = this.productRepo.createQueryBuilder('p')
      .where('p.is_active = :active', { active: true })
      .andWhere("p.status IN ('active', 'published')");
    if (params.query?.trim()) {
      qb.andWhere('(p.name ILIKE :q OR p.description ILIKE :q OR p.sku ILIKE :q)', { q: `%${params.query.trim()}%` });
    }
    if (params.category_id) qb.andWhere('p.category_id = :categoryId', { categoryId: params.category_id });
    if (params.brand_id) qb.andWhere('p.brand_id = :brandId', { brandId: params.brand_id });
    if (params.supplier_id) {
      const supplier = await this.supplierRepo.findOne({ where: [{ id: params.supplier_id }, { org_id: params.supplier_id }] });
      if (supplier) qb.andWhere('p.organization_id = :supplierOrgId', { supplierOrgId: supplier.org_id });
      else qb.andWhere('1 = 0');
    }
    if (params.price_min !== undefined) qb.andWhere('p.base_price >= :minPrice', { minPrice: params.price_min });
    if (params.price_max !== undefined) qb.andWhere('p.base_price <= :maxPrice', { maxPrice: params.price_max });
    if (params.location?.trim()) qb.andWhere('p.locations::text ILIKE :location', { location: `%${params.location.trim()}%` });
    const sort = params.sort_by;
    if (sort === 'price_asc') qb.orderBy('p.base_price', 'ASC', 'NULLS LAST');
    else if (sort === 'price_desc') qb.orderBy('p.base_price', 'DESC', 'NULLS LAST');
    else if (sort === 'newest') qb.orderBy('p.created_at', 'DESC');
    else qb.orderBy('p.is_featured', 'DESC').addOrderBy('p.created_at', 'DESC');
    const [data, total] = await qb.skip((page - 1) * limit).take(limit).getManyAndCount();
    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async getProduct(id: string): Promise<Product> {
    const product = await this.productRepo.findOne({ where: { id, is_active: true } });
    if (!product) throw new NotFoundException(`Product ${id} not found`);
    return product;
  }

  async getProductRecommendations(productId: string, limit = 10): Promise<Product[]> {
    const product = await this.getProduct(productId);
    const qb = this.productRepo.createQueryBuilder('p')
      .where('p.is_active = true')
      .andWhere("p.status IN ('active', 'published')")
      .andWhere('p.id <> :id', { id: productId });
    if (product.category_id) qb.andWhere('p.category_id = :categoryId', { categoryId: product.category_id });
    return qb.orderBy('p.is_featured', 'DESC').addOrderBy('p.created_at', 'DESC')
      .take(Math.min(50, Math.max(1, limit))).getMany();
  }

  async getTrendingProducts(categoryId?: string, limit = 20): Promise<Product[]> {
    const qb = this.productRepo.createQueryBuilder('p')
      .where('p.is_active = true')
      .andWhere("p.status IN ('active', 'published')");
    if (categoryId) qb.andWhere('p.category_id = :categoryId', { categoryId });
    return qb.orderBy('p.is_featured', 'DESC').addOrderBy('p.created_at', 'DESC')
      .take(Math.min(100, Math.max(1, limit))).getMany();
  }

  async searchSuppliers(params: {
    query?: string; category_id?: string; location?: string; radius_km?: number;
    verification_level?: string; min_rating?: number; capabilities?: string[]; certifications?: string[];
    sort_by?: 'relevance' | 'rating' | 'verified' | 'response_rate'; page?: number; limit?: number;
  }): Promise<PageResult<SupplierProfile>> {
    const page = Math.max(1, Number(params.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(params.limit) || 20));
    const qb = this.supplierRepo.createQueryBuilder('s');
    if (params.query?.trim()) qb.andWhere('(s.company_name ILIKE :q OR s.description ILIKE :q)', { q: `%${params.query.trim()}%` });
    if (params.location?.trim()) qb.andWhere('(s.city ILIKE :location OR s.state ILIKE :location OR s.country ILIKE :location OR s.region ILIKE :location)', { location: `%${params.location.trim()}%` });
    if (params.min_rating !== undefined) qb.andWhere('s.rating >= :rating', { rating: params.min_rating });
    if (params.verification_level) qb.andWhere('s.verification_status = :verification', { verification: params.verification_level });
    if (params.capabilities?.length) {
      for (const capability of params.capabilities) qb.andWhere(`s.capabilities::text ILIKE :cap_${capability}`, { [`cap_${capability}`]: `%${capability}%` });
    }
    if (params.certifications?.length) {
      for (const certification of params.certifications) qb.andWhere('s.certifications::text ILIKE :cert', { cert: `%${certification}%` });
    }
    if (params.sort_by === 'rating') qb.orderBy('s.rating', 'DESC');
    else if (params.sort_by === 'verified') qb.orderBy('s.is_verified', 'DESC').addOrderBy('s.rating', 'DESC');
    else if (params.sort_by === 'response_rate') qb.orderBy('s.response_rate', 'DESC');
    else qb.orderBy('s.rating', 'DESC').addOrderBy('s.total_reviews', 'DESC');
    const [data, total] = await qb.skip((page - 1) * limit).take(limit).getManyAndCount();
    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async getSupplier(id: string): Promise<SupplierProfile> {
    const supplier = await this.supplierRepo.findOne({ where: [{ id }, { org_id: id }] });
    if (!supplier) throw new NotFoundException(`Supplier ${id} not found`);
    return supplier;
  }

  async getSupplierProducts(supplierId: string, page = 1, limit = 20): Promise<PageResult<Product>> {
    const supplier = await this.getSupplier(supplierId);
    return this.searchProducts({ supplier_id: supplier.id, page, limit });
  }

  async getSupplierReviews(supplierId: string, page = 1, limit = 20): Promise<PageResult<ReviewEntity>> {
    return this.getReviews({ review_type: ReviewType.SUPPLIER, target_id: supplierId, status: ReviewStatus.PUBLISHED, page, limit });
  }

  async createRfq(params: {
    organization_id: string; user_id: string; title: string; description: string; category_id?: string;
    budget_min?: number; budget_max?: number; deadline?: Date; required_delivery_date?: Date;
    specifications?: Record<string, any>; target_suppliers?: string[]; is_public?: boolean;
  }): Promise<QuoteRequest> {
    const deadline = params.deadline?.toISOString().slice(0, 10);
    const rfq = this.quoteRequestRepo.create({
      organization_id: params.organization_id,
      title: params.title,
      message: params.description,
      category: params.category_id,
      target_price: params.budget_max,
      budget_estimate: params.budget_max,
      expected_delivery: params.required_delivery_date?.toISOString().slice(0, 10),
      deadline,
      response_deadline: params.deadline,
      invited_supplier_ids: params.target_suppliers ?? [],
      status: params.is_public === false ? 'draft' : 'open',
    });
    return this.quoteRequestRepo.save(rfq);
  }

  async getRfq(id: string): Promise<QuoteRequest> {
    const rfq = await this.quoteRequestRepo.findOne({ where: { id }, relations: ['quotes'] });
    if (!rfq) throw new NotFoundException(`RFQ ${id} not found`);
    return rfq;
  }

  async searchRfqs(params: {
    organization_id?: string; status?: string; category_id?: string;
    deadline_from?: Date; deadline_to?: Date; page?: number; limit?: number;
  }): Promise<PageResult<QuoteRequest>> {
    const page = Math.max(1, Number(params.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(params.limit) || 20));
    const qb = this.quoteRequestRepo.createQueryBuilder('r');
    if (params.organization_id) qb.andWhere('r.organization_id = :org', { org: params.organization_id });
    if (params.status) qb.andWhere('r.status = :status', { status: params.status });
    if (params.category_id) qb.andWhere('r.category = :category', { category: params.category_id });
    if (params.deadline_from) qb.andWhere('r.response_deadline >= :from', { from: params.deadline_from });
    if (params.deadline_to) qb.andWhere('r.response_deadline <= :to', { to: params.deadline_to });
    qb.orderBy('r.created_at', 'DESC');
    const [data, total] = await qb.skip((page - 1) * limit).take(limit).getManyAndCount();
    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async submitQuote(rfqId: string, params: {
    supplier_id: string; total_amount: number; currency: string; valid_until: Date;
    line_items: any[]; notes?: string; terms_conditions?: string;
  }): Promise<Quote> {
    const rfq = await this.getRfq(rfqId);
    if (rfq.status !== 'open' && rfq.status !== 'published') throw new NotFoundException('RFQ is not accepting quotes');
    const supplier = await this.getSupplier(params.supplier_id);
    const quote = this.quoteRepo.create({
      organization_id: rfq.organization_id,
      quote_request_id: rfq.id,
      supplier_profile_id: supplier.id,
      total_amount: params.total_amount,
      currency: params.currency,
      valid_until: params.valid_until,
      notes: params.notes,
      terms_conditions: params.terms_conditions,
      status: 'submitted',
      line_items: (params.line_items ?? []).map((item: any) => ({
        component_name: String(item.component_name ?? item.name ?? 'Item'),
        quantity: Number(item.quantity ?? 1),
        unit_price: Number(item.unit_price ?? item.price ?? 0),
        total_price: Number(item.total_price ?? (Number(item.quantity ?? 1) * Number(item.unit_price ?? item.price ?? 0))),
        specifications: item.specifications,
      })),
    });
    return this.quoteRepo.save(quote);
  }

  async requestVerification(params: {
    organization_id: string; supplier_id?: string; company_profile_id?: string;
    verification_type: VerificationType; level?: VerificationLevel; documents: Record<string, any>; metadata?: Record<string, any>;
  }): Promise<VerificationRequestEntity> {
    if (!params.supplier_id && !params.company_profile_id) throw new Error('A supplier or company profile is required');
    return this.verificationRepo.save(this.verificationRepo.create({
      ...params,
      level: params.level ?? VerificationLevel.STANDARD,
      status: VerificationStatus.PENDING,
      submitted_at: new Date(),
    }));
  }

  async getVerificationRequest(id: string): Promise<VerificationRequestEntity> {
    const request = await this.verificationRepo.findOne({ where: { id } });
    if (!request) throw new NotFoundException(`Verification request ${id} not found`);
    return request;
  }

  async reviewVerification(id: string, params: {
    status: VerificationStatus; reviewer_id: string; notes?: string; rejection_reason?: string; expires_at?: Date;
  }): Promise<VerificationRequestEntity> {
    const request = await this.getVerificationRequest(id);
    request.status = params.status;
    request.reviewed_by = params.reviewer_id;
    request.reviewed_at = new Date();
    request.notes = params.notes;
    request.rejection_reason = params.rejection_reason;
    request.expires_at = params.expires_at;
    return this.verificationRepo.save(request);
  }

  async createReview(params: {
    organization_id: string; user_id: string; review_type: ReviewType; target_id: string;
    supplier_id?: string; product_id?: string; rating: number; title?: string; content?: string;
    criteria_ratings?: Record<string, number>; is_verified_purchase?: boolean;
  }): Promise<ReviewEntity> {
    if (params.rating < 1 || params.rating > 5) throw new Error('Review rating must be between 1 and 5');
    return this.reviewRepo.save(this.reviewRepo.create({
      ...params,
      status: ReviewStatus.PENDING,
      is_verified_purchase: params.is_verified_purchase ?? false,
    }));
  }

  async getReviews(params: {
    review_type?: ReviewType; target_id?: string; supplier_id?: string; product_id?: string;
    status?: ReviewStatus; page?: number; limit?: number;
  }): Promise<PageResult<ReviewEntity>> {
    const page = Math.max(1, Number(params.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(params.limit) || 20));
    const qb = this.reviewRepo.createQueryBuilder('r');
    if (params.review_type) qb.andWhere('r.review_type = :type', { type: params.review_type });
    if (params.target_id) qb.andWhere('r.target_id = :target', { target: params.target_id });
    if (params.supplier_id) qb.andWhere('r.supplier_id = :supplier', { supplier: params.supplier_id });
    if (params.product_id) qb.andWhere('r.product_id = :product', { product: params.product_id });
    qb.andWhere('r.status = :status', { status: params.status ?? ReviewStatus.PUBLISHED }).orderBy('r.created_at', 'DESC');
    const [data, total] = await qb.skip((page - 1) * limit).take(limit).getManyAndCount();
    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async createFeaturedListing(params: {
    organization_id: string; listing_type: FeaturedListingType; product_id?: string; supplier_id?: string;
    category_id?: string; title: string; subtitle?: string; description?: string; image_url?: string;
    link_url?: string; priority?: number; starts_at?: Date; ends_at?: Date; targeting?: Record<string, any>;
  }): Promise<FeaturedListingEntity> {
    return this.featuredListingRepo.save(this.featuredListingRepo.create({
      ...params,
      status: FeaturedListingStatus.ACTIVE,
      priority: params.priority ?? 0,
      starts_at: params.starts_at ?? new Date(),
    }));
  }

  async getActiveFeaturedListings(params: {
    listing_type?: FeaturedListingType; category_id?: string; location?: string; limit?: number;
  }): Promise<FeaturedListingEntity[]> {
    const now = new Date();
    const qb = this.featuredListingRepo.createQueryBuilder('f')
      .where('f.status = :status', { status: FeaturedListingStatus.ACTIVE })
      .andWhere('(f.starts_at IS NULL OR f.starts_at <= :now)', { now })
      .andWhere('(f.ends_at IS NULL OR f.ends_at >= :now)', { now });
    if (params.listing_type) qb.andWhere('f.listing_type = :type', { type: params.listing_type });
    if (params.category_id) qb.andWhere('(f.category_id = :category OR f.category_id IS NULL)', { category: params.category_id });
    qb.orderBy('f.priority', 'DESC').addOrderBy('f.created_at', 'DESC').take(Math.min(100, Math.max(1, params.limit ?? 20)));
    return qb.getMany();
  }

  async getMarketplaceStats() {
    const [products, suppliers, reviews, rfqs, searches] = await Promise.all([
      this.productRepo.count({ where: { is_active: true } }),
      this.supplierRepo.count(),
      this.reviewRepo.count({ where: { status: ReviewStatus.PUBLISHED } }),
      this.quoteRequestRepo.count({ where: { status: 'open' } }),
      this.searchRepo.count(),
    ]);
    return { products, suppliers, publishedReviews: reviews, openRfqs: rfqs, searches };
  }

  async getSupplierAnalytics(supplierId: string) {
    const supplier = await this.getSupplier(supplierId);
    const [products, reviews] = await Promise.all([
      this.productRepo.count({ where: { organization_id: supplier.org_id, is_active: true } }),
      this.reviewRepo.find({ where: { supplier_id: supplier.id, status: ReviewStatus.PUBLISHED }, select: ['rating'] }),
    ]);
    const averageRating = reviews.length ? reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length : 0;
    return { supplierId: supplier.id, products, reviewCount: reviews.length, averageRating };
  }

  async getProductAnalytics(productId: string) {
    const [product, reviews] = await Promise.all([
      this.getProduct(productId),
      this.reviewRepo.find({ where: { product_id: productId, status: ReviewStatus.PUBLISHED }, select: ['rating'] }),
    ]);
    const averageRating = reviews.length ? reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length : 0;
    return { productId, categoryId: product.category_id, reviewCount: reviews.length, averageRating };
  }

  async getSearchAnalytics(params: { date_from?: Date; date_to?: Date; category_id?: string }) {
    const qb = this.searchRepo.createQueryBuilder('s');
    if (params.date_from) qb.andWhere('s.created_at >= :from', { from: params.date_from });
    if (params.date_to) qb.andWhere('s.created_at <= :to', { to: params.date_to });
    if (params.category_id) qb.andWhere("s.filters ->> 'category_id' = :category", { category: params.category_id });
    const [events, total] = await qb.getManyAndCount();
    const popularQueries = events.reduce((counts, event) => {
      counts[event.query] = (counts[event.query] ?? 0) + 1;
      return counts;
    }, {} as Record<string, number>);
    return { total, popularQueries: Object.entries(popularQueries).sort((a, b) => b[1] - a[1]).slice(0, 20) };
  }

  async logSearch(params: {
    organization_id?: string; user_id?: string; query: string; search_type: SearchType;
    filters?: Record<string, any>; facets?: Record<string, any>; results_count: number;
    page_number: number; page_size: number; duration_ms: number; clicked_results?: string[];
  }): Promise<MarketplaceSearchEntity> {
    return this.searchRepo.save(this.searchRepo.create({ ...params, clicked_results: params.clicked_results ?? [] }));
  }
}
