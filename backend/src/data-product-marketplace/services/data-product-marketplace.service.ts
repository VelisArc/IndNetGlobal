import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  DataPriceModel,
  DataProduct,
  DataProductStatus,
} from '../entities/data-product.entity';
import {
  DataSubscription,
  DataSubscriptionStatus,
} from '../entities/data-subscription.entity';
import {
  DataQualityMetric,
  DataQualityMetricType,
  DataQualityStatus,
  LOWER_IS_BETTER_METRICS,
  QUALITY_METRIC_WEIGHTS,
} from '../entities/data-quality-metric.entity';
import {
  DataProductReview,
  DataReviewStatus,
} from '../entities/data-product-review.entity';
import {
  AddReviewDto,
  CreateDataProductDto,
  ListDataProductsDto,
  RecordQualityMetricDto,
  RecordUsageDto,
  RequestSubscriptionDto,
  UpdateDataProductDto,
  UpdateSubscriptionDto,
} from '../dto';

const SUBSCRIPTION_VALIDITY_DAYS = 365;

@Injectable()
export class DataProductMarketplaceService {
  constructor(
    @InjectRepository(DataProduct) private readonly productRepo: Repository<DataProduct>,
    @InjectRepository(DataSubscription) private readonly subscriptionRepo: Repository<DataSubscription>,
    @InjectRepository(DataQualityMetric) private readonly metricRepo: Repository<DataQualityMetric>,
    @InjectRepository(DataProductReview) private readonly reviewRepo: Repository<DataProductReview>,
  ) {}

  // ---------- helpers ----------

  private round(value: number, digits = 2): number {
    const factor = Math.pow(10, digits);
    return Math.round((Number(value) || 0) * factor) / factor;
  }

  async findProductOrFail(organizationId: string, id: string): Promise<DataProduct> {
    const product = await this.productRepo.findOne({ where: { id, organizationId, archived: false } });
    if (!product) throw new NotFoundException(`Data product ${id} not found`);
    return product;
  }

  async recalcQualityScore(organizationId: string, productId: string): Promise<number> {
    const metrics = await this.metricRepo.find({ where: { organizationId, productId } });
    const latestByType = new Map<DataQualityMetricType, DataQualityMetric>();
    for (const metric of metrics) {
      const existing = latestByType.get(metric.metricType);
      if (!existing || (metric.measuredAt?.getTime() ?? 0) > (existing.measuredAt?.getTime() ?? 0)) {
        latestByType.set(metric.metricType, metric);
      }
    }
    let weighted = 0;
    for (const [type, weight] of Object.entries(QUALITY_METRIC_WEIGHTS) as Array<[DataQualityMetricType, number]>) {
      const metric = latestByType.get(type);
      if (!metric) continue;
      const value = Math.min(100, Math.max(0, Number(metric.measuredValue)));
      weighted += value * weight;
    }
    // Weights sum to 1.0, so unmeasured dimensions contribute zero weight to the score.
    const finalScore = Math.min(100, this.round(weighted, 2));
    await this.productRepo.update({ id: productId, organizationId }, { qualityScore: finalScore });
    return finalScore;
  }

  private metricStatus(metricType: DataQualityMetricType, measured: number, target: number): DataQualityStatus {
    const lowerIsBetter = LOWER_IS_BETTER_METRICS.includes(metricType);
    if (lowerIsBetter) {
      if (measured <= target) return DataQualityStatus.PASS;
      if (measured <= target * 1.5) return DataQualityStatus.WARN;
      return DataQualityStatus.FAIL;
    }
    if (measured >= target) return DataQualityStatus.PASS;
    if (measured >= target * 0.8) return DataQualityStatus.WARN;
    return DataQualityStatus.FAIL;
  }

  // ---------- products ----------

  async createProduct(organizationId: string, dto: CreateDataProductDto, userId: string): Promise<DataProduct> {
    const product = this.productRepo.create({
      organizationId,
      createdById: userId,
      productCode: `DP-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
      name: dto.name,
      description: dto.description,
      domain: dto.domain,
      format: dto.format,
      sensitivity: dto.sensitivity,
      ownerTeam: dto.ownerTeam,
      steward: dto.steward,
      tags: dto.tags ?? [],
      schema: dto.schema ?? {},
      freshnessMinutes: dto.freshnessMinutes ?? 60,
      slaUptimeTarget: dto.slaUptimeTarget ?? 99.9,
      priceModel: dto.priceModel ?? DataPriceModel.INTERNAL,
      pricePerUse: dto.pricePerUse ?? 0,
      status: DataProductStatus.DRAFT,
    });
    return this.productRepo.save(product);
  }

  async listProducts(organizationId: string, query: ListDataProductsDto) {
    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 20, 100);
    const qb = this.productRepo.createQueryBuilder('p')
      .where('p.organizationId = :organizationId', { organizationId })
      .andWhere('p.archived = false')
      .orderBy('p.usageCount', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);
    if (query.search) qb.andWhere('(LOWER(p.name) ILIKE :s OR LOWER(p.productCode) ILIKE :s)', { s: `%${query.search}%` });
    if (query.status) qb.andWhere('p.status = :status', { status: query.status });
    if (query.domain) qb.andWhere('p.domain = :domain', { domain: query.domain });
    if (query.format) qb.andWhere('p.format = :format', { format: query.format });
    if (query.sensitivity) qb.andWhere('p.sensitivity = :sensitivity', { sensitivity: query.sensitivity });
    const [data, total] = await qb.getManyAndCount();
    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async getProduct(organizationId: string, id: string) {
    const product = await this.findProductOrFail(organizationId, id);
    const [subscriptions, metrics, reviews] = await Promise.all([
      this.subscriptionRepo.find({ where: { organizationId, productId: id }, order: { createdAt: 'DESC' } }),
      this.metricRepo.find({ where: { organizationId, productId: id }, order: { measuredAt: 'DESC' } }),
      this.reviewRepo.find({ where: { organizationId, productId: id }, order: { createdAt: 'DESC' } }),
    ]);
    return { ...product, subscriptions, qualityMetrics: metrics, reviews };
  }

  async updateProduct(organizationId: string, id: string, dto: UpdateDataProductDto) {
    const product = await this.findProductOrFail(organizationId, id);
    if (product.status === DataProductStatus.DEPRECATED) {
      throw new BadRequestException('Deprecated data products cannot be edited');
    }
    Object.assign(product, dto);
    return this.productRepo.save(product);
  }

  async archiveProduct(organizationId: string, id: string) {
    const product = await this.findProductOrFail(organizationId, id);
    product.archived = true;
    return this.productRepo.save(product);
  }

  async publishProduct(organizationId: string, id: string) {
    const product = await this.findProductOrFail(organizationId, id);
    if (product.status === DataProductStatus.PUBLISHED) {
      throw new BadRequestException('Data product is already published');
    }
    const metricCount = await this.metricRepo.count({ where: { organizationId, productId: id } });
    if (metricCount < 3) {
      throw new BadRequestException('At least 3 quality metrics must be recorded before publishing');
    }
    if (!product.schema || Object.keys(product.schema).length === 0) {
      throw new BadRequestException('A data schema is required before publishing');
    }
    if (!product.ownerTeam) {
      throw new BadRequestException('An owning team is required before publishing');
    }
    product.status = DataProductStatus.PUBLISHED;
    return this.productRepo.save(product);
  }

  async deprecateProduct(organizationId: string, id: string) {
    const product = await this.findProductOrFail(organizationId, id);
    if (product.status !== DataProductStatus.PUBLISHED) {
      throw new BadRequestException('Only a published data product can be deprecated');
    }
    product.status = DataProductStatus.DEPRECATED;
    await this.subscriptionRepo.update(
      { organizationId, productId: id, status: DataSubscriptionStatus.REQUESTED },
      { status: DataSubscriptionStatus.REVOKED },
    );
    return this.productRepo.save(product);
  }

  async recordUsage(organizationId: string, id: string, dto: RecordUsageDto) {
    const product = await this.findProductOrFail(organizationId, id);
    if (product.status !== DataProductStatus.PUBLISHED) {
      throw new BadRequestException('Usage can only be recorded against published products');
    }
    const count = dto.count ?? 1;
    product.usageCount = Number(product.usageCount) + count;
    await this.productRepo.save(product);
    return { productId: id, usageCount: product.usageCount };
  }

  // ---------- subscriptions ----------

  async requestSubscription(organizationId: string, productId: string, dto: RequestSubscriptionDto) {
    const product = await this.findProductOrFail(organizationId, productId);
    if (product.status !== DataProductStatus.PUBLISHED) {
      throw new BadRequestException('Subscriptions are only accepted for published data products');
    }
    const existing = await this.subscriptionRepo.findOne({
      where: { organizationId, productId, subscriberTeam: dto.subscriberTeam, status: DataSubscriptionStatus.ACTIVE },
    });
    if (existing) throw new BadRequestException('An active subscription already exists for this team');
    const subscription = this.subscriptionRepo.create({
      organizationId,
      productId,
      subscriberTeam: dto.subscriberTeam,
      subscriberUser: dto.subscriberUser,
      purpose: dto.purpose,
      accessLevel: dto.accessLevel,
      status: DataSubscriptionStatus.REQUESTED,
    });
    return this.subscriptionRepo.save(subscription);
  }

  async listSubscriptions(organizationId: string, productId?: string) {
    const where: any = { organizationId };
    if (productId) where.productId = productId;
    const data = await this.subscriptionRepo.find({ where, order: { createdAt: 'DESC' }, take: 200 });
    return { data, total: data.length };
  }

  async updateSubscription(organizationId: string, subscriptionId: string, dto: UpdateSubscriptionDto, userId?: string) {
    const subscription = await this.subscriptionRepo.findOne({ where: { id: subscriptionId, organizationId } });
    if (!subscription) throw new NotFoundException(`Subscription ${subscriptionId} not found`);
    if (dto.status) {
      subscription.status = dto.status;
      if (dto.status === DataSubscriptionStatus.ACTIVE) {
        subscription.approvedBy = userId;
        subscription.approvedAt = new Date();
        subscription.expiresAt = new Date(Date.now() + SUBSCRIPTION_VALIDITY_DAYS * 86400000);
      }
    }
    if (dto.accessLevel) subscription.accessLevel = dto.accessLevel;
    if (dto.expiresAt) subscription.expiresAt = new Date(dto.expiresAt);
    const saved = await this.subscriptionRepo.save(subscription);
    const product = await this.productRepo.findOne({ where: { id: subscription.productId, organizationId } });
    if (product) {
      const activeCount = await this.subscriptionRepo.count({
        where: { organizationId, productId: product.id, status: DataSubscriptionStatus.ACTIVE },
      });
      await this.productRepo.update({ id: product.id, organizationId }, { subscriptionCount: activeCount });
    }
    return saved;
  }

  async expireSubscriptions(organizationId: string) {
    const now = new Date();
    const expired = await this.subscriptionRepo.find({
      where: { organizationId, status: DataSubscriptionStatus.ACTIVE },
    });
    const due = expired.filter((s) => s.expiresAt && s.expiresAt.getTime() < now.getTime());
    for (const subscription of due) {
      subscription.status = DataSubscriptionStatus.EXPIRED;
      await this.subscriptionRepo.save(subscription);
    }
    return { expired: due.length };
  }

  // ---------- quality ----------

  async recordMetric(organizationId: string, productId: string, dto: RecordQualityMetricDto) {
    await this.findProductOrFail(organizationId, productId);
    const metric = this.metricRepo.create({
      organizationId,
      productId,
      metricType: dto.metricType,
      measuredValue: Number(dto.measuredValue),
      targetValue: Number(dto.targetValue),
      status: this.metricStatus(dto.metricType, Number(dto.measuredValue), Number(dto.targetValue)),
      measuredAt: dto.measuredAt ? new Date(dto.measuredAt) : new Date(),
      details: dto.details,
    });
    const saved = await this.metricRepo.save(metric);
    const score = await this.recalcQualityScore(organizationId, productId);
    return { metric: saved, qualityScore: score };
  }

  async listMetrics(organizationId: string, productId: string) {
    await this.findProductOrFail(organizationId, productId);
    const data = await this.metricRepo.find({ where: { organizationId, productId }, order: { measuredAt: 'DESC' } });
    return { data, total: data.length };
  }

  async qualityScore(organizationId: string, productId: string) {
    await this.findProductOrFail(organizationId, productId);
    const score = await this.recalcQualityScore(organizationId, productId);
    const metrics = await this.metricRepo.find({ where: { organizationId, productId } });
    const failing = metrics.filter((m) => m.status === DataQualityStatus.FAIL);
    return {
      productId,
      qualityScore: score,
      metricCount: metrics.length,
      failingMetrics: failing.length,
      failingDetails: failing.map((m) => ({ metricType: m.metricType, measuredValue: m.measuredValue, targetValue: m.targetValue })),
    };
  }

  // ---------- reviews ----------

  async addReview(organizationId: string, productId: string, dto: AddReviewDto) {
    await this.findProductOrFail(organizationId, productId);
    const review = this.reviewRepo.create({
      organizationId,
      productId,
      reviewer: dto.reviewer,
      rating: dto.rating,
      comment: dto.comment,
      status: DataReviewStatus.PUBLISHED,
    });
    const saved = await this.reviewRepo.save(review);
    const reviews = await this.reviewRepo.find({
      where: { organizationId, productId, status: DataReviewStatus.PUBLISHED },
    });
    const average = reviews.length
      ? this.round(reviews.reduce((s, r) => s + Number(r.rating), 0) / reviews.length, 2)
      : 0;
    await this.productRepo.update({ id: productId, organizationId }, { averageRating: average });
    return saved;
  }

  async listReviews(organizationId: string, productId: string) {
    await this.findProductOrFail(organizationId, productId);
    const data = await this.reviewRepo.find({ where: { organizationId, productId }, order: { createdAt: 'DESC' } });
    return { data, total: data.length };
  }

  // ---------- catalog & analytics ----------

  async catalog(organizationId: string) {
    const products = await this.productRepo.find({
      where: { organizationId, archived: false, status: DataProductStatus.PUBLISHED },
      order: { qualityScore: 'DESC', usageCount: 'DESC' },
      take: 200,
    });
    return {
      data: products.map((p) => ({
        id: p.id,
        productCode: p.productCode,
        name: p.name,
        description: p.description,
        domain: p.domain,
        format: p.format,
        sensitivity: p.sensitivity,
        tags: p.tags,
        qualityScore: p.qualityScore,
        averageRating: p.averageRating,
        usageCount: p.usageCount,
        subscriptionCount: p.subscriptionCount,
        freshnessMinutes: p.freshnessMinutes,
        priceModel: p.priceModel,
      })),
      total: products.length,
    };
  }

  async topProducts(organizationId: string, limit = 10) {
    const products = await this.productRepo.find({
      where: { organizationId, archived: false },
      order: { usageCount: 'DESC' },
      take: limit,
    });
    return { data: products, total: products.length };
  }

  async summary(organizationId: string) {
    const [products, byStatusRaw, byDomainRaw, subscriptions, metrics] = await Promise.all([
      this.productRepo.find({ where: { organizationId, archived: false } }),
      this.productRepo.createQueryBuilder('p').select('p.status', 'status').addSelect('COUNT(*)', 'count')
        .where('p.organizationId = :organizationId AND p.archived = false', { organizationId }).groupBy('p.status').getRawMany(),
      this.productRepo.createQueryBuilder('p').select('p.domain', 'domain').addSelect('COUNT(*)', 'count')
        .where('p.organizationId = :organizationId AND p.archived = false', { organizationId }).groupBy('p.domain').getRawMany(),
      this.subscriptionRepo.find({ where: { organizationId } }),
      this.metricRepo.find({ where: { organizationId } }),
    ]);
    const qualityScores = products.map((p) => Number(p.qualityScore) || 0).filter((s) => s > 0);
    return {
      totalProducts: products.length,
      byStatus: Object.fromEntries(byStatusRaw.map((r) => [r.status, Number(r.count)])),
      byDomain: Object.fromEntries(byDomainRaw.map((r) => [r.domain, Number(r.count)])),
      averageQualityScore: qualityScores.length ? this.round(qualityScores.reduce((s, v) => s + v, 0) / qualityScores.length, 2) : 0,
      activeSubscriptions: subscriptions.filter((s) => s.status === DataSubscriptionStatus.ACTIVE).length,
      pendingSubscriptions: subscriptions.filter((s) => s.status === DataSubscriptionStatus.REQUESTED).length,
      totalUsage: products.reduce((s, p) => s + Number(p.usageCount), 0),
      failingMetrics: metrics.filter((m) => m.status === DataQualityStatus.FAIL).length,
      warningMetrics: metrics.filter((m) => m.status === DataQualityStatus.WARN).length,
    };
  }
}
