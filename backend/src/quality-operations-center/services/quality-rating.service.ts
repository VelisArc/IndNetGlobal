import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { QualityRating } from '../entities/quality-rating.entity';
import { QualityRatingCategory } from '../entities/quality-supplier-rating.entity';
import { CreateRatingDto, CreateRatingCategoryDto } from '../dto';
import { AuditService } from '../../audit/audit.service';
import { WebhooksService } from '../../webhooks/webhooks.service';
import { requireString } from '../../utils/validation.util';

@Injectable()
export class QualityRatingService {
  private readonly logger = new Logger(QualityRatingService.name);

  constructor(
    @InjectRepository(QualityRating)
    private readonly ratingRepo: Repository<QualityRating>,
    @InjectRepository(QualityRatingCategory)
    private readonly categoryRepo: Repository<QualityRatingCategory>,
    private readonly auditService: AuditService,
    private readonly webhooks: WebhooksService,
  ) {}

  // ==================== Rating Categories ====================

  async createCategory(
    organizationId: string,
    user: any,
    dto: CreateRatingCategoryDto,
  ): Promise<QualityRatingCategory> {
    const name = requireString(dto.name, 'name', { min: 1, max: 100 });

    const category = this.categoryRepo.create({
      organization_id: organizationId,
      name,
      category_type: dto.category_type || 'quality',
      weight: dto.weight || 1.0,
      scoring_rules: dto.scoring_rules || {},
      sort_order: dto.sort_order || 0,
      is_active: dto.is_active !== false,
    });

    const saved = await this.categoryRepo.save(category);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: user.id,
      action: 'quality.rating_category_create',
      resource_type: 'quality_rating_category',
      resource_id: saved.id,
      metadata: { name: saved.name, category_type: saved.category_type },
    });

    await this.webhooks.dispatchEvent(organizationId, 'quality.rating_category_created', {
      category_id: saved.id,
      name: saved.name,
    });

    return saved;
  }

  async findAllCategories(
    organizationId: string,
    activeOnly: boolean = false,
  ): Promise<QualityRatingCategory[]> {
    const qb = this.categoryRepo
      .createQueryBuilder('qc')
      .where('qc.organization_id = :orgId', { orgId: organizationId });

    if (activeOnly) {
      qb.andWhere('qc.is_active = :active', { active: true });
    }

    return qb.orderBy('qc.sort_order', 'ASC').addOrderBy('qc.name', 'ASC').getMany();
  }

  async findOneCategory(organizationId: string, id: string): Promise<QualityRatingCategory> {
    const category = await this.categoryRepo.findOne({
      where: { id, organization_id: organizationId },
    });

    if (!category) {
      throw new NotFoundException('Rating category not found');
    }

    return category;
  }

  async updateCategory(
    organizationId: string,
    user: any,
    id: string,
    dto: Partial<CreateRatingCategoryDto>,
  ): Promise<QualityRatingCategory> {
    const category = await this.categoryRepo.findOne({
      where: { id, organization_id: organizationId },
    });

    if (!category) {
      throw new NotFoundException('Rating category not found');
    }

    if (dto.name) category.name = dto.name;
    if (dto.category_type) category.category_type = dto.category_type;
    if (dto.weight !== undefined) category.weight = dto.weight;
    if (dto.scoring_rules) category.scoring_rules = dto.scoring_rules;
    if (dto.sort_order !== undefined) category.sort_order = dto.sort_order;
    if (dto.is_active !== undefined) category.is_active = dto.is_active;

    const saved = await this.categoryRepo.save(category);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: user.id,
      action: 'quality.rating_category_update',
      resource_type: 'quality_rating_category',
      resource_id: saved.id,
    });

    return saved;
  }

  async deleteCategory(organizationId: string, id: string): Promise<void> {
    const category = await this.categoryRepo.findOne({
      where: { id, organization_id: organizationId },
    });

    if (!category) {
      throw new NotFoundException('Rating category not found');
    }

    // Check if any ratings use this category
    const ratingCount = await this.ratingRepo.count({
      where: { organization_id: organizationId, category_id: id },
    });

    if (ratingCount > 0) {
      throw new BadRequestException('Cannot delete category with existing ratings');
    }

    await this.categoryRepo.remove(category);

    await this.auditService.log({
      organization_id: organizationId,
      action: 'quality.rating_category_delete',
      resource_type: 'quality_rating_category',
      resource_id: id,
    });
  }

  // ==================== Supplier Ratings ====================

  async createRating(
    organizationId: string,
    user: any,
    dto: CreateRatingDto,
  ): Promise<QualityRating> {
    const rating = this.ratingRepo.create({
      organization_id: organizationId,
      supplier_id: dto.supplier_id,
      supplier_name: dto.supplier_name,
      category_id: dto.category_id,
      category_name: dto.category_name,
      score: dto.score,
      max_score: dto.max_score || 100,
      rating_period: dto.rating_period || new Date().toISOString().slice(0, 7),
      factors: dto.factors || {},
      status: dto.status || 'active',
      metadata: dto.metadata || {},
    });

    const saved = await this.ratingRepo.save(rating);

    // Calculate and update supplier overall score
    await this.updateSupplierOverallScore(organizationId, dto.supplier_id);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: user.id,
      action: 'quality.supplier_rating_create',
      resource_type: 'quality_rating',
      resource_id: saved.id,
      metadata: { supplier_id: dto.supplier_id, score: dto.score },
    });

    await this.webhooks.dispatchEvent(organizationId, 'quality.supplier_rated', {
      rating_id: saved.id,
      supplier_id: dto.supplier_id,
      score: dto.score,
      category: dto.category_name,
    });

    return saved;
  }

  async calculateSupplierOverallScore(organizationId: string, supplierId: string): Promise<number> {
    const categories = await this.categoryRepo.find({
      where: { organization_id: organizationId, is_active: true },
    });

    const ratings = await this.ratingRepo.find({
      where: {
        organization_id: organizationId,
        supplier_id: supplierId,
        status: 'active',
      },
    });

    if (ratings.length === 0) return 100;

    let weightedSum = 0;
    let totalWeight = 0;

    for (const rating of ratings) {
      const category = categories.find(c => c.id === rating.category_id);
      if (category) {
        const weight = category.weight || 1.0;
        weightedSum += rating.score * weight;
        totalWeight += weight;
      }
    }

    return totalWeight > 0 ? weightedSum / totalWeight : 100;
  }

  private async updateSupplierOverallScore(organizationId: string, supplierId: string): Promise<void> {
    const score = await this.calculateSupplierOverallScore(organizationId, supplierId);

    // Emit event for supplier score update
    await this.webhooks.dispatchEvent(organizationId, 'quality.supplier_score_updated', {
      supplier_id: supplierId,
      overall_score: score,
    });
  }

  async getSupplierRatings(
    organizationId: string,
    supplierId: string,
  ): Promise<QualityRating[]> {
    return this.ratingRepo.find({
      where: {
        organization_id: organizationId,
        supplier_id: supplierId,
      },
      order: { created_at: 'DESC' },
    });
  }

  async getSupplierScore(organizationId: string, supplierId: string): Promise<{
    overall_score: number;
    by_category: Array<{
      category_name: string;
      score: number;
      weight: number;
    }>;
  }> {
    const [overallScore, ratings, categories] = await Promise.all([
      this.calculateSupplierOverallScore(organizationId, supplierId),
      this.getSupplierRatings(organizationId, supplierId),
      this.findAllCategories(organizationId),
    ]);

    const byCategory = ratings.map(rating => {
      const category = categories.find(c => c.id === rating.category_id);
      return {
        category_name: rating.category_name,
        score: rating.score,
        weight: category?.weight || 1.0,
      };
    });

    return {
      overall_score: overallScore,
      by_category: byCategory,
    };
  }

  async findAll(
    organizationId: string,
    filters: { supplier_id?: string; category_id?: string; status?: string } = {},
  ): Promise<QualityRating[]> {
    const qb = this.ratingRepo
      .createQueryBuilder('qr')
      .where('qr.organization_id = :orgId', { orgId: organizationId });

    if (filters.supplier_id) {
      qb.andWhere('qr.supplier_id = :supplierId', { supplierId: filters.supplier_id });
    }
    if (filters.category_id) {
      qb.andWhere('qr.category_id = :categoryId', { categoryId: filters.category_id });
    }
    if (filters.status) {
      qb.andWhere('qr.status = :status', { status: filters.status });
    }

    return qb.orderBy('qr.created_at', 'DESC').take(100).getMany();
  }

  async findOne(organizationId: string, id: string): Promise<QualityRating> {
    const rating = await this.ratingRepo.findOne({
      where: { id, organization_id: organizationId },
    });

    if (!rating) {
      throw new NotFoundException('Rating not found');
    }

    return rating;
  }

  async update(
    organizationId: string,
    user: any,
    id: string,
    dto: Partial<CreateRatingDto>,
  ): Promise<QualityRating> {
    const rating = await this.ratingRepo.findOne({
      where: { id, organization_id: organizationId },
    });

    if (!rating) {
      throw new NotFoundException('Rating not found');
    }

    if (dto.score !== undefined) rating.score = dto.score;
    if (dto.max_score) rating.max_score = dto.max_score;
    if (dto.rating_period) rating.rating_period = dto.rating_period;
    if (dto.factors) rating.factors = dto.factors;
    if (dto.status) rating.status = dto.status;
    if (dto.metadata) rating.metadata = dto.metadata;

    const saved = await this.ratingRepo.save(rating);

    // Update supplier score
    await this.updateSupplierOverallScore(organizationId, rating.supplier_id);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: user.id,
      action: 'quality.supplier_rating_update',
      resource_type: 'quality_rating',
      resource_id: saved.id,
    });

    return saved;
  }

  async delete(organizationId: string, id: string): Promise<void> {
    const rating = await this.ratingRepo.findOne({
      where: { id, organization_id: organizationId },
    });

    if (!rating) {
      throw new NotFoundException('Rating not found');
    }

    const supplierId = rating.supplier_id;
    await this.ratingRepo.remove(rating);

    // Update supplier score after deletion
    await this.updateSupplierOverallScore(organizationId, supplierId);

    await this.auditService.log({
      organization_id: organizationId,
      action: 'quality.supplier_rating_delete',
      resource_type: 'quality_rating',
      resource_id: id,
    });
  }
}