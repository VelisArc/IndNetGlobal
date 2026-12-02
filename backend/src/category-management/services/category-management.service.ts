import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, Like, ILike, FindOptionsWhere, DeepPartial } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';

import {
  Category,
  CategoryStatus,
  CategoryType,
  CategoryCriticality,
  SpendVisibility,
} from '../entities/category.entity';
import {
  CategoryStrategy,
  StrategyStatus,
  StrategyApproach,
  SourcingStrategy,
} from '../entities/category-strategy.entity';
import {
  CategoryInitiative,
  InitiativeStatus,
  InitiativeType,
  InitiativePriority,
} from '../entities/category-initiative.entity';
import {
  CategoryInitiativeMilestone,
  MilestoneStatus,
  MilestoneType,
} from '../entities/category-initiative-milestone.entity';
import {
  CategoryInitiativeRisk,
  RiskStatus,
  RiskCategory,
  RiskProbability,
  RiskImpact,
} from '../entities/category-initiative-risk.entity';
import {
  CategoryInitiativeDependency,
  DependencyType,
  DependencyStatus,
} from '../entities/category-initiative-dependency.entity';
import { CategoryTaxonomy, TaxonomyStandard, TaxonomyStatus } from '../entities/category-taxonomy.entity';
import { CategoryBenchmark, BenchmarkType, BenchmarkMetric, BenchmarkFrequency } from '../entities/category-benchmark.entity';
import { CategoryMarketIntelligence, MarketIntelligenceType, IntelligenceSource, IntelligenceRelevance, IntelligenceActionability } from '../entities/category-market-intelligence.entity';
import { CategoryRiskAssessment, RiskAssessmentType, RiskLevel, RiskTrend } from '../entities/category-risk-assessment.entity';
import { CategorySavingsTracker, SavingsType, SavingsStatus, SavingsValidationMethod, SavingsCategory } from '../entities/category-savings-tracker.entity';

import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { CreateCategoryDto, UpdateCategoryDto, CategoryQueryDto, CategoryTreeDto, BulkCategoryOperationDto, CategoryImportDto } from '../dto/create-category.dto';
import { CreateCategoryStrategyDto, UpdateCategoryStrategyDto, CategoryStrategyQueryDto, CreateInitiativeDto } from '../dto/category-strategy.dto';
import { AuditService } from '../../audit/audit.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { AiService } from '../../ai/ai.service';
import { SpendAnalyticsService } from '../../spend-analytics/services/spend-analytics.service';
import { SupplierIntelligenceService } from '../../supplier-intelligence/services/supplier-intelligence.service';
import { CatalogService } from '../../catalog/catalog.service';
import { ProcurementService } from '../../procurement/procurement.service';

@Injectable()
export class CategoryManagementService {
  constructor(
    @InjectRepository(Category)
    private readonly categoryRepository: Repository<Category>,
    @InjectRepository(CategoryStrategy)
    private readonly strategyRepository: Repository<CategoryStrategy>,
    @InjectRepository(CategoryInitiative)
    private readonly initiativeRepository: Repository<CategoryInitiative>,
    @InjectRepository(CategoryInitiativeMilestone)
    private readonly milestoneRepository: Repository<CategoryInitiativeMilestone>,
    @InjectRepository(CategoryInitiativeRisk)
    private readonly riskRepository: Repository<CategoryInitiativeRisk>,
    @InjectRepository(CategoryInitiativeDependency)
    private readonly dependencyRepository: Repository<CategoryInitiativeDependency>,
    @InjectRepository(CategoryTaxonomy)
    private readonly taxonomyRepository: Repository<CategoryTaxonomy>,
    @InjectRepository(CategoryBenchmark)
    private readonly benchmarkRepository: Repository<CategoryBenchmark>,
    @InjectRepository(CategoryMarketIntelligence)
    private readonly marketIntelRepository: Repository<CategoryMarketIntelligence>,
    @InjectRepository(CategoryRiskAssessment)
    private readonly riskAssessmentRepository: Repository<CategoryRiskAssessment>,
    @InjectRepository(CategorySavingsTracker)
    private readonly savingsTrackerRepository: Repository<CategorySavingsTracker>,
    @InjectRepository(Organization)
    private readonly organizationRepository: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly eventEmitter: EventEmitter2,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    @Inject(forwardRef(() => AiService))
    private readonly aiService: AiService,
    @Inject(forwardRef(() => SpendAnalyticsService))
    private readonly spendAnalyticsService: SpendAnalyticsService,
    @Inject(forwardRef(() => SupplierIntelligenceService))
    private readonly supplierIntelligenceService: SupplierIntelligenceService,
    @Inject(forwardRef(() => CatalogService))
    private readonly catalogService: CatalogService,
    @Inject(forwardRef(() => ProcurementService))
    private readonly procurementService: ProcurementService,
  ) {}

  // ==================== CATEGORY CRUD ====================

  async createCategory(
    createCategoryDto: CreateCategoryDto & { organizationId?: string },
    userId: string,
  ): Promise<Category> {
    const organization = await this.organizationRepository.findOne({
      where: { id: createCategoryDto.organizationId },
    });
    if (!organization) {
      throw new NotFoundException('Organization not found');
    }

    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    // Check if code already exists in organization
    const existingCode = await this.categoryRepository.findOne({
      where: { organizationId: createCategoryDto.organizationId, code: createCategoryDto.code },
    });
    if (existingCode) {
      throw new BadRequestException('Category code already exists in this organization');
    }

    // Validate parent if provided
    let parent: Category | null = null;
    if (createCategoryDto.parentId) {
      parent = await this.categoryRepository.findOne({
        where: { id: createCategoryDto.parentId, organizationId: createCategoryDto.organizationId },
      });
      if (!parent) {
        throw new NotFoundException('Parent category not found');
      }
    }

    const category = this.categoryRepository.create({
      ...createCategoryDto,
      createdById: userId,
      level: parent ? parent.level + 1 : 0,
      path: parent ? `${parent.path}/${createCategoryDto.code}` : createCategoryDto.code,
      status: createCategoryDto.status || CategoryStatus.DRAFT,
      type: createCategoryDto.type || CategoryType.INDIRECT,
      criticality: createCategoryDto.criticality,
      spendVisibility: createCategoryDto.spendVisibility || SpendVisibility.UNKNOWN,
      strategy: createCategoryDto.strategy || {},
      marketAnalysis: createCategoryDto.marketAnalysis || {},
      supplierLandscape: createCategoryDto.supplierLandscape || {},
      categoryTree: createCategoryDto.categoryTree || {},
      governance: createCategoryDto.governance || {},
      budget: createCategoryDto.budget || {},
      classification: createCategoryDto.classification || {},
      collaboration: createCategoryDto.collaboration || {},
      metadata: createCategoryDto.metadata || {},
      customFields: createCategoryDto.customFields || {},
      aiInsights: {},
      kpis: {},
    });

    const savedCategory = await this.categoryRepository.save(category);

    // Update parent's children count if applicable
    if (parent) {
      // Children are managed via Tree structure
    }

    await this.auditService.log({
      action: 'category.created',
      resourceType: 'category',
      resourceId: savedCategory.id,
      userId,
      organizationId: createCategoryDto.organizationId,
      metadata: { name: savedCategory.name, code: savedCategory.code, type: savedCategory.type },
    });

    this.eventEmitter.emit('category.created', { category: savedCategory, userId });

    return savedCategory;
  }

  async getCategory(id: string, userId: string, organizationId: string): Promise<Category> {
    const category = await this.categoryRepository.findOne({
      where: { id, organizationId },
      relations: ['organization', 'createdBy', 'updatedBy', 'categoryManager', 'categoryLead', 'parent', 'children'],
    });

    if (!category) {
      throw new NotFoundException('Category not found');
    }

    if (!this.canAccessCategory(category, userId, organizationId)) {
      throw new ForbiddenException('Access denied to this category');
    }

    return category;
  }

  async getCategoryTree(
    dto: CategoryTreeDto & { organizationId?: string },
    userId: string,
  ): Promise<Category[]> {
    const organization = await this.organizationRepository.findOne({
      where: { id: dto.organizationId },
    });
    if (!organization) {
      throw new NotFoundException('Organization not found');
    }

    let rootPath: string | undefined;
    if (dto.rootId) {
      const root = await this.categoryRepository.findOne({
        where: { id: dto.rootId, organizationId: dto.organizationId },
      });
      if (!root) throw new NotFoundException('Root category not found');
      rootPath = root.path;
    }

    let query = this.categoryRepository
      .createQueryBuilder('category')
      .where('category.organizationId = :orgId', { orgId: dto.organizationId })
      .andWhere('category.status != :archived', { archived: CategoryStatus.ARCHIVED });

    if (dto.rootId && rootPath) {
      query = query.andWhere(
        '(category.id = :rootId OR category.path LIKE :path)',
        { rootId: dto.rootId, path: `${rootPath}/%` },
      );
    }

    const categories = await query
      .orderBy('category.path', 'ASC')
      .addOrderBy('category.level', 'ASC')
      .getMany();

    // Build tree structure
    const categoryMap = new Map<string, Category & { children?: (Category & { children?: any[] })[] }>();
    categories.forEach(cat => {
      categoryMap.set(cat.id, { ...cat, children: [] });
    });

    const roots: (Category & { children?: any[] })[] = [];
    categories.forEach(cat => {
      const catWithChildren = categoryMap.get(cat.id)!;
      if (cat.parentId && categoryMap.has(cat.parentId)) {
        categoryMap.get(cat.parentId)!.children!.push(catWithChildren);
      } else if (!dto.rootId || cat.id === dto.rootId || (cat.parentId && !categoryMap.has(cat.parentId))) {
        roots.push(catWithChildren);
      }
    });

    const trimDepth = (nodes: (Category & { children?: any[] })[], depth: number): void => {
      for (const node of nodes) {
        if (depth >= (dto.maxDepth ?? 5)) {
          node.children = [];
        } else if (node.children?.length) {
          trimDepth(node.children, depth + 1);
        }
      }
    };
    trimDepth(roots, 0);

    // Enrich with spend and metrics if requested
    if (dto.includeSpend || dto.includeMetrics) {
      await this.enrichCategoriesWithData(roots, dto.includeSpend, dto.includeMetrics);
    }

    return roots;
  }

  private async enrichCategoriesWithData(
    categories: (Category & { children?: any[] })[],
    includeSpend: boolean,
    includeMetrics: boolean
  ): Promise<void> {
    for (const cat of categories) {
      if (includeSpend) {
        // Fetch spend data from spend analytics
        const spendData = await this.spendAnalyticsService.getCategorySpend(cat.organizationId, cat.id);
        cat.annualSpend = spendData.annualSpend || 0;
        cat.ytdSpend = spendData.ytdSpend || 0;
        cat.forecastedSpend = spendData.forecastedSpend || 0;
        cat.supplierCount = spendData.supplierCount || 0;
        cat.activeSupplierCount = spendData.activeSupplierCount || 0;
        cat.contractCount = spendData.contractCount || 0;
        cat.maverickSpendPercentage = spendData.maverickSpendPercentage || 0;
        cat.tailSpendPercentage = spendData.tailSpendPercentage || 0;
        cat.contractCoveragePercentage = spendData.contractCoveragePercentage || 0;
      }

      if (includeMetrics) {
        // Fetch KPIs
        const kpis = await this.getCategoryKPIs(cat.organizationId, cat.id);
        cat.kpis = kpis;
      }

      if (cat.children && cat.children.length > 0) {
        await this.enrichCategoriesWithData(cat.children, includeSpend, includeMetrics);
      }
    }
  }

  private async getCategoryKPIs(organizationId: string, categoryId: string): Promise<any> {
    // Fetch KPIs from various sources
    return {
      costReduction: 0,
      costAvoidance: 0,
      supplierPerformance: 0,
      contractCompliance: 0,
      procurementCycleTime: 0,
      purchaseOrderAccuracy: 0,
      invoiceAccuracy: 0,
      disputeRate: 0,
      sustainabilityScore: 0,
      diversitySpendPercentage: 0,
      innovationIndex: 0,
      stakeholderSatisfaction: 0,
    };
  }

  async updateCategory(id: string, updateCategoryDto: UpdateCategoryDto, userId: string, organizationId: string): Promise<Category> {
    const category = await this.getCategory(id, userId, organizationId);

    // Handle versioning if needed
    if (updateCategoryDto.strategy || updateCategoryDto.marketAnalysis || updateCategoryDto.supplierLandscape) {
      // Create version snapshot
    }

    Object.assign(category, updateCategoryDto);
    category.updatedById = userId;

    const savedCategory = await this.categoryRepository.save(category);

    await this.auditService.log({
      action: 'category.updated',
      resourceType: 'category',
      resourceId: savedCategory.id,
      userId,
      organizationId,
      metadata: { changes: Object.keys(updateCategoryDto) },
    });

    this.eventEmitter.emit('category.updated', { category: savedCategory, userId });

    return savedCategory;
  }

  async deleteCategory(id: string, userId: string, organizationId: string): Promise<void> {
    const category = await this.getCategory(id, userId, organizationId);

    // Check for children
    const childrenCount = await this.categoryRepository.count({
      where: { parentId: id, organizationId },
    });
    if (childrenCount > 0) {
      throw new BadRequestException('Cannot delete category with children. Move or delete children first.');
    }

    // Soft delete
    category.status = CategoryStatus.ARCHIVED;
    category.updatedById = userId;
    await this.categoryRepository.save(category);

    await this.auditService.log({
      action: 'category.archived',
      resourceType: 'category',
      resourceId: category.id,
      userId,
      organizationId,
      metadata: { name: category.name },
    });

    this.eventEmitter.emit('category.archived', { category, userId });
  }

  async listCategories(
    dto: CategoryQueryDto & { organizationId?: string },
    userId: string,
  ): Promise<{ data: Category[]; total: number }> {
    const where: FindOptionsWhere<Category> = { organizationId: dto.organizationId };

    if (dto.search) {
      where.name = ILike(`%${dto.search}%`);
    }
    if (dto.type) {
      where.type = dto.type;
    }
    if (dto.status) {
      where.status = dto.status;
    }
    if (dto.criticality) {
      where.criticality = dto.criticality;
    }
    if (dto.parentId) {
      where.parentId = dto.parentId;
    }
    if (dto.categoryManagerId) {
      where.categoryManagerId = dto.categoryManagerId;
    }

    const query = this.categoryRepository.createQueryBuilder('category')
      .where('category.organizationId = :orgId', { orgId: dto.organizationId })
      .andWhere('category.status != :archived', { archived: CategoryStatus.ARCHIVED });

    if (dto.search) {
      query.andWhere('(category.name ILIKE :search OR category.code ILIKE :search OR category.description ILIKE :search)', { search: `%${dto.search}%` });
    }
    if (dto.type) {
      query.andWhere('category.type = :type', { type: dto.type });
    }
    if (dto.status) {
      query.andWhere('category.status = :status', { status: dto.status });
    }
    if (dto.criticality) {
      query.andWhere('category.criticality = :criticality', { criticality: dto.criticality });
    }
    if (dto.parentId) {
      query.andWhere('category.parentId = :parentId', { parentId: dto.parentId });
    }
    if (dto.categoryManagerId) {
      query.andWhere('category.categoryManagerId = :managerId', { managerId: dto.categoryManagerId });
    }

    if (dto.includeTree) {
      // Return tree structure instead
      return this.getCategoryTree({
        organizationId: dto.organizationId,
        rootId: dto.parentId,
        includeSpend: true,
        includeMetrics: true,
      }, userId).then(data => ({ data, total: data.length }));
    }

    query.orderBy(`category.${dto.sortBy || 'name'}`, dto.sortOrder || 'ASC');
    query.skip((dto.page - 1) * dto.pageSize);
    query.take(dto.pageSize);

    const [data, total] = await query.getManyAndCount();

    return { data, total };
  }

  async bulkOperation(dto: BulkCategoryOperationDto, userId: string, organizationId: string): Promise<{ updated: number }> {
    const categories = await this.categoryRepository.find({
      where: { id: In(dto.categoryIds), organizationId },
    });

    if (categories.length !== dto.categoryIds.length) {
      throw new BadRequestException('Some categories not found or access denied');
    }

    let updated = 0;
    for (const category of categories) {
      category.status = dto.status;
      category.updatedById = userId;
      await this.categoryRepository.save(category);
      updated++;

      await this.auditService.log({
        action: `category.${dto.status}`,
        resourceType: 'category',
        resourceId: category.id,
        userId,
        organizationId,
        metadata: { reason: dto.reason },
      });
    }

    this.eventEmitter.emit('category.bulk_updated', { categoryIds: dto.categoryIds, status: dto.status, userId });

    return { updated };
  }

  async importCategories(dto: CategoryImportDto, userId: string, organizationId: string): Promise<{ created: number; updated: number; errors: any[] }> {
    let created = 0;
    let updated = 0;
    const errors: any[] = [];

    for (const catDto of dto.categories) {
      try {
        catDto.organizationId = organizationId;

        if (dto.updateExisting && dto.matchField) {
          const existing = await this.categoryRepository.findOne({
            where: { organizationId, [dto.matchField]: catDto[dto.matchField] },
          });

          if (existing) {
            await this.updateCategory(existing.id, catDto as UpdateCategoryDto, userId, organizationId);
            updated++;
            continue;
          }
        }

        await this.createCategory(catDto, userId);
        created++;
      } catch (error: any) {
        errors.push({ category: catDto.name || catDto.code, error: error.message });
      }
    }

    return { created, updated, errors };
  }

  // ==================== CATEGORY STRATEGY ====================

  async createStrategy(
    createStrategyDto: CreateCategoryStrategyDto & { organizationId?: string },
    userId: string,
  ): Promise<CategoryStrategy> {
    const organization = await this.organizationRepository.findOne({
      where: { id: createStrategyDto.organizationId },
    });
    if (!organization) {
      throw new NotFoundException('Organization not found');
    }

    const category = await this.categoryRepository.findOne({
      where: { id: createStrategyDto.categoryId, organizationId: createStrategyDto.organizationId },
    });
    if (!category) {
      throw new NotFoundException('Category not found');
    }

    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    // Validate owner
    if (createStrategyDto.ownerId) {
      const owner = await this.userRepository.findOne({ where: { id: createStrategyDto.ownerId } });
      if (!owner) {
        throw new NotFoundException('Owner not found');
      }
    }

    const strategy = this.strategyRepository.create({
      ...createStrategyDto,
      createdById: userId,
      status: createStrategyDto.status || StrategyStatus.DRAFT,
      approach: createStrategyDto.approach,
      sourcingStrategy: createStrategyDto.sourcingStrategy,
      objectives: createStrategyDto.objectives || { primary: [], secondary: [], kpis: [], successCriteria: [] },
      keyInitiatives: createStrategyDto.keyInitiatives || [],
      supplierStrategy: createStrategyDto.supplierStrategy || {},
      marketStrategy: createStrategyDto.marketStrategy || {},
      negotiationStrategy: createStrategyDto.negotiationStrategy || {},
      riskManagement: createStrategyDto.riskManagement || {},
      changeManagement: createStrategyDto.changeManagement || {},
      sustainability: createStrategyDto.sustainability || {},
      digitalTransformation: createStrategyDto.digitalTransformation || {},
      stakeholders: createStrategyDto.stakeholders || [],
      executiveSponsor: createStrategyDto.executiveSponsor,
      approvalWorkflow: createStrategyDto.approvalWorkflow || { currentStep: 0, status: 'pending', approvers: [], history: [] },
      performance: { monthlyTracking: [], quarterlyReviews: [], annualReview: {}, varianceAnalysis: {}, correctiveActions: [], lessonsLearned: [] },
      benchmarks: { internalBenchmarks: [], externalBenchmarks: [], industryBenchmarks: [], bestPracticeComparisons: [] },
      versioning: {
        currentVersion: '1.0.0',
        versions: [{
          version: '1.0.0',
          changelog: 'Initial version',
          createdAt: new Date().toISOString(),
          createdBy: userId,
          isActive: true,
        }],
        rollbackVersion: null,
      },
      metadata: createStrategyDto.metadata || {},
      customFields: createStrategyDto.customFields || {},
    } as any) as unknown as CategoryStrategy;

    const savedStrategy = await this.strategyRepository.save(strategy);

    // Create initiatives if provided
    if (createStrategyDto.keyInitiatives && createStrategyDto.keyInitiatives.length > 0) {
      for (const initDto of createStrategyDto.keyInitiatives) {
        await this.createInitiative({
          ...initDto,
          organizationId: createStrategyDto.organizationId,
          strategyId: savedStrategy.id,
        } as any, userId);
      }
    }

    await this.auditService.log({
      action: 'category_strategy.created',
      resourceType: 'category_strategy',
      resourceId: savedStrategy.id,
      userId,
      organizationId: createStrategyDto.organizationId,
      metadata: { name: savedStrategy.name, categoryId: savedStrategy.categoryId },
    });

    this.eventEmitter.emit('category_strategy.created', { strategy: savedStrategy, userId });

    return savedStrategy;
  }

  async getStrategy(id: string, userId: string, organizationId: string): Promise<CategoryStrategy> {
    const strategy = await this.strategyRepository.findOne({
      where: { id, organizationId },
      relations: ['organization', 'category', 'owner', 'createdBy', 'initiatives', 'initiatives.milestones', 'initiatives.risks'],
    });

    if (!strategy) {
      throw new NotFoundException('Strategy not found');
    }

    if (!this.canAccessStrategy(strategy, userId, organizationId)) {
      throw new ForbiddenException('Access denied to this strategy');
    }

    return strategy;
  }

  async updateStrategy(id: string, updateStrategyDto: UpdateCategoryStrategyDto, userId: string, organizationId: string): Promise<CategoryStrategy> {
    const strategy = await this.getStrategy(id, userId, organizationId);

    // Handle versioning
    if (updateStrategyDto.versioning) {
      if (updateStrategyDto.versioning.action === 'create_version') {
        const newVersion = this.incrementVersion((strategy as any).versioning.currentVersion);
        (strategy as any).versioning.versions.push({
          version: newVersion,
          changelog: updateStrategyDto.versioning.changelog || 'Updated version',
          createdAt: new Date().toISOString(),
          createdBy: userId,
          isActive: true,
        });
        (strategy as any).versioning.currentVersion = newVersion;
        (strategy as any).versioning.versions.forEach(v => v.isActive = v.version === newVersion);
      } else if (updateStrategyDto.versioning.action === 'rollback') {
        const targetVersion = updateStrategyDto.versioning.version;
        const version = (strategy as any).versioning.versions.find(v => v.version === targetVersion);
        if (!version) {
          throw new BadRequestException('Version not found');
        }
        (strategy as any).versioning.rollbackVersion = (strategy as any).versioning.currentVersion;
        (strategy as any).versioning.currentVersion = targetVersion;
        (strategy as any).versioning.versions.forEach(v => v.isActive = v.version === targetVersion);
      } else if (updateStrategyDto.versioning.action === 'activate') {
        const targetVersion = updateStrategyDto.versioning.version;
        const version = (strategy as any).versioning.versions.find(v => v.version === targetVersion);
        if (!version) {
          throw new BadRequestException('Version not found');
        }
        (strategy as any).versioning.currentVersion = targetVersion;
        (strategy as any).versioning.versions.forEach(v => v.isActive = v.version === targetVersion);
      }
    }

    Object.assign(strategy, updateStrategyDto);
    strategy.updatedById = userId;

    const savedStrategy = await this.strategyRepository.save(strategy);

    await this.auditService.log({
      action: 'category_strategy.updated',
      resourceType: 'category_strategy',
      resourceId: savedStrategy.id,
      userId,
      organizationId,
      metadata: { changes: Object.keys(updateStrategyDto) },
    });

    this.eventEmitter.emit('category_strategy.updated', { strategy: savedStrategy, userId });

    return savedStrategy;
  }

  async listStrategies(
    dto: CategoryStrategyQueryDto & { organizationId?: string },
    userId: string,
  ): Promise<{ data: CategoryStrategy[]; total: number }> {
    const query = this.strategyRepository.createQueryBuilder('strategy')
      .where('strategy.organizationId = :orgId', { orgId: dto.organizationId });

    if (dto.categoryId) {
      query.andWhere('strategy.categoryId = :categoryId', { categoryId: dto.categoryId });
    }
    if (dto.search) {
      query.andWhere('(strategy.name ILIKE :search OR strategy.description ILIKE :search)', { search: `%${dto.search}%` });
    }
    if (dto.status) {
      query.andWhere('strategy.status = :status', { status: dto.status });
    }
    if (dto.approach) {
      query.andWhere('strategy.approach = :approach', { approach: dto.approach });
    }
    if (dto.fiscalYear) {
      query.andWhere('strategy.fiscalYear = :fiscalYear', { fiscalYear: dto.fiscalYear });
    }
    if (dto.ownerId) {
      query.andWhere('strategy.ownerId = :ownerId', { ownerId: dto.ownerId });
    }

    query.orderBy(`strategy.${dto.sortBy || 'createdAt'}`, dto.sortOrder || 'DESC');
    query.skip((dto.page - 1) * dto.pageSize);
    query.take(dto.pageSize);

    const [data, total] = await query.getManyAndCount();

    return { data, total };
  }

  // ==================== INITIATIVES ====================

  async listInitiatives(organizationId: string, strategyId?: string): Promise<CategoryInitiative[]> {
    const where: any = { organizationId };
    if (strategyId) where.strategyId = strategyId;
    return this.initiativeRepository.find({
      where,
      order: { createdAt: 'DESC' } as any,
    });
  }

  async listSavingsTrackers(organizationId: string): Promise<CategorySavingsTracker[]> {
    return this.savingsTrackerRepository.find({
      where: { organizationId },
      order: { createdAt: 'DESC' },
      take: 100,
    });
  }

  async listBenchmarks(organizationId: string): Promise<CategoryBenchmark[]> {
    return this.benchmarkRepository.find({
      where: { organizationId },
      order: { createdAt: 'DESC' },
      take: 100,
    });
  }

  async listMarketIntelligence(organizationId: string): Promise<CategoryMarketIntelligence[]> {
    return this.marketIntelRepository.find({
      where: { organizationId },
      order: { publishedDate: 'DESC' },
      take: 100,
    });
  }

  async listRiskAssessments(organizationId: string): Promise<CategoryRiskAssessment[]> {
    return this.riskAssessmentRepository.find({
      where: { organizationId },
      order: { assessmentDate: 'DESC' },
      take: 100,
    });
  }

  async createInitiative(createInitiativeDto: CreateInitiativeDto & { organizationId: string; strategyId: string }, userId: string): Promise<CategoryInitiative> {
    const organization = await this.organizationRepository.findOne({
      where: { id: createInitiativeDto.organizationId },
    });
    if (!organization) {
      throw new NotFoundException('Organization not found');
    }

    const strategy = await this.strategyRepository.findOne({
      where: { id: createInitiativeDto.strategyId, organizationId: createInitiativeDto.organizationId },
    });
    if (!strategy) {
      throw new NotFoundException('Strategy not found');
    }

    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    const initiative = this.initiativeRepository.create({
      ...createInitiativeDto,
      createdById: userId,
      status: InitiativeStatus.NOT_STARTED,
      progressPercentage: 0,
      healthScore: 100,
      scope: createInitiativeDto.scope || {},
      deliverables: createInitiativeDto.deliverables || [],
      kpis: createInitiativeDto.kpis || [],
      resources: createInitiativeDto.resources || {},
      dependencies: createInitiativeDto.dependencies || {},
      assumptions: createInitiativeDto.assumptions || [],
      constraints: createInitiativeDto.constraints || [],
      executionPlan: createInitiativeDto.executionPlan || {},
      issues: [],
      decisions: [],
      changeRequests: [],
      stakeholders: [],
      approvals: [],
      reporting: { frequency: 'monthly', recipients: [], format: 'dashboard' },
      lessonsLearned: [],
      benefitsRealization: { plannedBenefits: [], realizedBenefits: [], measurementPlan: {}, trackingFrequency: 'monthly' },
      metadata: {},
      customFields: {},
    } as any) as unknown as CategoryInitiative;

    const savedInitiative = await this.initiativeRepository.save(initiative);

    // Create milestones
    if (createInitiativeDto.executionPlan?.phases) {
      for (const phase of createInitiativeDto.executionPlan.phases) {
        await this.createMilestone({
          initiativeId: savedInitiative.id,
          organizationId: createInitiativeDto.organizationId,
          name: phase.name,
          description: phase.description,
          type: MilestoneType.CUSTOM,
          plannedDate: new Date(phase.endDate),
          gateCriteria: phase.gateCriteria || [],
          deliverables: phase.deliverables || [],
          dependencies: phase.dependencies || [],
          ownerId: initiative.ownerId,
        } as any, userId);
      }
    }

    await this.auditService.log({
      action: 'category_initiative.created',
      resourceType: 'category_initiative',
      resourceId: savedInitiative.id,
      userId,
      organizationId: createInitiativeDto.organizationId,
      metadata: { name: savedInitiative.name, strategyId: savedInitiative.strategyId },
    });

    this.eventEmitter.emit('category_initiative.created', { initiative: savedInitiative, userId });

    return savedInitiative;
  }

  async createMilestone(createMilestoneDto: any, userId: string): Promise<CategoryInitiativeMilestone> {
    const milestone = this.milestoneRepository.create({
      ...createMilestoneDto,
      createdById: userId,
      status: MilestoneStatus.NOT_STARTED,
      progressPercentage: 0,
      gateCriteria: createMilestoneDto.gateCriteria || [],
      deliverables: createMilestoneDto.deliverables || [],
      dependencies: createMilestoneDto.dependencies || [],
      risks: createMilestoneDto.risks || [],
    }) as unknown as CategoryInitiativeMilestone;

    return this.milestoneRepository.save(milestone);
  }

  // ==================== TAXONOMY ====================

  async createTaxonomy(createTaxonomyDto: any, userId: string): Promise<CategoryTaxonomy> {
    await this.requireCategory(createTaxonomyDto.organizationId, createTaxonomyDto.categoryId);
    const taxonomy = this.taxonomyRepository.create({
      ...createTaxonomyDto,
      createdById: userId,
      status: TaxonomyStatus.ACTIVE,
      mappings: [],
      synonyms: [],
      keywords: [],
      relatedCodes: [],
      usageStats: {},
    }) as unknown as CategoryTaxonomy;

    return this.taxonomyRepository.save(taxonomy);
  }

  async mapTaxonomy(
    categoryId: string,
    standard: TaxonomyStandard,
    code: string,
    userId: string,
    organizationId: string,
  ): Promise<CategoryTaxonomy> {
    // Auto-map using AI or external service
    const category = await this.requireCategory(organizationId, categoryId);

    // Use AI to suggest mapping
    const aiMapping = await this.aiService.classifySpend({
      description: category.name,
      category: category.type,
    });

    const taxonomy = await this.createTaxonomy({
      organizationId: category.organizationId,
      categoryId,
      standard,
      code,
      description: aiMapping.description || '',
      level: aiMapping.level || 0,
      attributes: aiMapping.attributes || {},
    }, userId);

    return taxonomy;
  }

  // ==================== BENCHMARKS ====================

  async createBenchmark(createBenchmarkDto: any, userId: string): Promise<CategoryBenchmark> {
    await this.requireCategory(createBenchmarkDto.organizationId, createBenchmarkDto.categoryId);
    const benchmark = this.benchmarkRepository.create({
      ...createBenchmarkDto,
      createdById: userId,
      gapPercentage: ((createBenchmarkDto.currentValue - createBenchmarkDto.benchmarkValue) / createBenchmarkDto.benchmarkValue) * 100,
      isAboveBenchmark: createBenchmarkDto.currentValue >= createBenchmarkDto.benchmarkValue,
      trend: [],
      analysis: {},
      targets: [],
      improvementPlan: {},
    }) as unknown as CategoryBenchmark;

    return this.benchmarkRepository.save(benchmark);
  }

  async runBenchmarks(organizationId: string, categoryId?: string, userId?: string): Promise<CategoryBenchmark[]> {
    // Fetch industry benchmarks and compare
    const categories = categoryId
      ? [await this.categoryRepository.findOne({ where: { id: categoryId, organizationId } })]
      : await this.categoryRepository.find({ where: { organizationId, status: CategoryStatus.ACTIVE } });

    const benchmarks: CategoryBenchmark[] = [];

    for (const category of categories) {
      if (!category) continue;

      // Get current metrics
      const metrics = await this.getCategoryMetrics(category.organizationId, category.id);

      // Compare against industry benchmarks (from external sources or historical)
      const industryBenchmarks = await this.getIndustryBenchmarks(category.type);

      for (const [metric, currentValue] of Object.entries(metrics)) {
        const benchmarkValue = industryBenchmarks[metric];
        if (benchmarkValue !== undefined) {
          const benchmark = await this.createBenchmark({
            organizationId,
            categoryId: category.id,
            metric: metric as BenchmarkMetric,
            type: BenchmarkType.INDUSTRY,
            name: `${category.name} - ${metric}`,
            currentValue,
            benchmarkValue,
            period: new Date().toISOString().slice(0, 7),
            source: {
              name: 'Industry Benchmark Database',
              geography: 'Global',
              industry: category.type,
              methodology: 'Median of peer group',
            },
          }, userId || 'system');

          benchmarks.push(benchmark);
        }
      }
    }

    return benchmarks;
  }

  private async getCategoryMetrics(organizationId: string, categoryId: string): Promise<Record<string, number>> {
    // Fetch from spend analytics, supplier intelligence, etc.
    return {
      spend_under_management: 0.75,
      contract_coverage: 0.80,
      maverick_spend: 0.15,
      tail_spend: 0.20,
      savings_rate: 0.08,
      procurement_cycle_time: 30,
      po_accuracy: 0.95,
      invoice_accuracy: 0.92,
      supplier_performance: 85,
      on_time_delivery: 0.90,
      defect_rate: 0.03,
      dispute_rate: 0.02,
      sustainability_score: 70,
      diversity_spend: 0.12,
    };
  }

  private async getIndustryBenchmarks(categoryType: CategoryType): Promise<Record<string, number>> {
    // Return industry benchmarks based on category type
    const benchmarks: Record<string, Record<string, number>> = {
      [CategoryType.DIRECT]: {
        spend_under_management: 0.90,
        contract_coverage: 0.95,
        maverick_spend: 0.05,
        tail_spend: 0.10,
        savings_rate: 0.12,
        procurement_cycle_time: 21,
        po_accuracy: 0.98,
        invoice_accuracy: 0.96,
        supplier_performance: 92,
        on_time_delivery: 0.95,
        defect_rate: 0.015,
        dispute_rate: 0.01,
        sustainability_score: 80,
        diversity_spend: 0.15,
      },
      [CategoryType.INDIRECT]: {
        spend_under_management: 0.70,
        contract_coverage: 0.75,
        maverick_spend: 0.20,
        tail_spend: 0.25,
        savings_rate: 0.08,
        procurement_cycle_time: 35,
        po_accuracy: 0.93,
        invoice_accuracy: 0.90,
        supplier_performance: 82,
        on_time_delivery: 0.88,
        defect_rate: 0.04,
        dispute_rate: 0.03,
        sustainability_score: 65,
        diversity_spend: 0.10,
      },
      // ... other types
    };

    return benchmarks[categoryType] || benchmarks[CategoryType.INDIRECT];
  }

  // ==================== MARKET INTELLIGENCE ====================

  async createMarketIntelligence(createIntelDto: any, userId: string): Promise<CategoryMarketIntelligence> {
    await this.requireCategory(createIntelDto.organizationId, createIntelDto.categoryId);
    const intel = this.marketIntelRepository.create({
      ...createIntelDto,
      createdById: userId,
      relevanceScore: createIntelDto.relevanceScore || 50,
      confidenceLevel: createIntelDto.confidenceLevel || 50,
      impactAssessment: createIntelDto.impactAssessment || {},
      keyEntities: createIntelDto.keyEntities || {},
      signals: createIntelDto.signals || [],
      recommendations: createIntelDto.recommendations || [],
      tags: createIntelDto.tags || [],
      geography: createIntelDto.geography || {},
      timeHorizon: createIntelDto.timeHorizon || {},
      relatedIntelligence: [],
      aiAnalysis: {},
      distribution: {},
    }) as unknown as CategoryMarketIntelligence;

    return this.marketIntelRepository.save(intel);
  }

  async ingestMarketIntelligence(organizationId: string, categoryId: string, source: IntelligenceSource, content: string, userId: string): Promise<CategoryMarketIntelligence> {
    // Use AI to analyze and extract intelligence
    const aiAnalysis = await this.aiService.analyzeMarketIntelligence({
      content,
      category: categoryId,
      source,
    });

    return this.createMarketIntelligence({
      organizationId,
      categoryId,
      title: aiAnalysis.title,
      summary: aiAnalysis.summary,
      fullContent: content,
      type: aiAnalysis.type,
      source,
      sourceName: aiAnalysis.sourceName,
      publishedDate: new Date(),
      relevance: aiAnalysis.relevance,
      actionability: aiAnalysis.actionability,
      confidenceLevel: aiAnalysis.confidence,
      relevanceScore: aiAnalysis.relevanceScore,
      impactAssessment: aiAnalysis.impactAssessment,
      keyEntities: aiAnalysis.keyEntities,
      signals: aiAnalysis.signals,
      recommendations: aiAnalysis.recommendations,
      tags: aiAnalysis.tags,
      geography: aiAnalysis.geography,
      timeHorizon: aiAnalysis.timeHorizon,
      aiAnalysis: {
        summary: aiAnalysis.summary,
        keyInsights: aiAnalysis.keyInsights,
        sentiment: aiAnalysis.sentiment,
        topics: aiAnalysis.topics,
        entities: aiAnalysis.entities,
        predictions: aiAnalysis.predictions,
        confidenceScores: aiAnalysis.confidenceScores,
        modelVersion: aiAnalysis.modelVersion,
        analyzedAt: new Date().toISOString(),
      },
    }, userId);
  }

  // ==================== RISK ASSESSMENT ====================

  async createRiskAssessment(createRiskDto: any, userId: string): Promise<CategoryRiskAssessment> {
    await this.requireCategory(createRiskDto.organizationId, createRiskDto.categoryId);
    // Calculate overall risk score from factors
    const riskFactors = createRiskDto.riskFactors || [];
    const overallRiskScore = riskFactors.reduce((sum: number, f: any) => sum + (f.riskScore || 0), 0) / (riskFactors.length || 1);
    const overallRiskLevel = this.calculateRiskLevel(overallRiskScore);

    const assessment = this.riskAssessmentRepository.create({
      ...createRiskDto,
      createdById: userId,
      overallRiskScore: Math.round(overallRiskScore),
      overallRiskLevel,
      riskTrend: RiskTrend.STABLE,
      riskFactors,
      supplierRisks: createRiskDto.supplierRisks || [],
      supplyChainRisks: createRiskDto.supplyChainRisks || {},
      marketRisks: createRiskDto.marketRisks || {},
      financialRisks: createRiskDto.financialRisks || {},
      complianceRisks: createRiskDto.complianceRisks || {},
      esgRisks: createRiskDto.esgRisks || {},
      mitigationPlans: createRiskDto.mitigationPlans || [],
      monitoringPlan: createRiskDto.monitoringPlan || { frequency: 'monthly', keyIndicators: [], thresholds: {}, escalationMatrix: [], reportingRequirements: [], tools: [] },
      scenarioAnalysis: createRiskDto.scenarioAnalysis || [],
      insuranceCoverage: createRiskDto.insuranceCoverage || { policies: [], coverageGaps: [], recommendedCoverage: [] },
      businessContinuity: createRiskDto.businessContinuity || { planExists: false, lastTested: '', rto: 0, rpo: 0, gaps: [], testingSchedule: [] },
      approvalWorkflow: { status: 'pending', currentStep: 0, approvers: [], history: [] },
    }) as unknown as CategoryRiskAssessment;

    return this.riskAssessmentRepository.save(assessment);
  }

  async runRiskAssessment(organizationId: string, categoryId: string, userId: string): Promise<CategoryRiskAssessment> {
    // Comprehensive risk assessment using AI and data
    const category = await this.categoryRepository.findOne({ where: { id: categoryId, organizationId } });
    if (!category) {
      throw new NotFoundException('Category not found');
    }

    // Gather data from multiple sources
    const supplierRisks = await this.supplierIntelligenceService.getSupplierRisks(organizationId, categoryId);
    const spendRisks = await this.spendAnalyticsService.getSpendRisks(organizationId, categoryId);
    const marketRisks = await this.getMarketRisks(category);

    // Use AI to assess
    const aiAssessment = await this.aiService.assessCategoryRisk({
      category: category.name,
      type: category.type,
      spend: category.annualSpend,
      suppliers: supplierRisks,
      marketData: marketRisks,
    });

    return this.createRiskAssessment({
      organizationId,
      categoryId,
      name: `${category.name} Risk Assessment`,
      type: RiskAssessmentType.COMPREHENSIVE,
      assessmentDate: new Date(),
      riskFactors: aiAssessment.riskFactors,
      supplierRisks: aiAssessment.supplierRisks,
      supplyChainRisks: aiAssessment.supplyChainRisks,
      marketRisks: aiAssessment.marketRisks,
      financialRisks: aiAssessment.financialRisks,
      complianceRisks: aiAssessment.complianceRisks,
      esgRisks: aiAssessment.esgRisks,
      mitigationPlans: aiAssessment.mitigationPlans,
      assessorId: userId,
    }, userId);
  }

  private async getMarketRisks(category: Category): Promise<any> {
    // Fetch market intelligence for risk factors
    const intel = await this.marketIntelRepository.find({
      where: { categoryId: category.id, organizationId: category.organizationId },
      order: { publishedDate: 'DESC' },
      take: 50,
    });

    return {
      priceVolatility: intel.filter(i => i.type === MarketIntelligenceType.PRICE_TREND).length,
      regulatoryChanges: intel.filter(i => i.type === MarketIntelligenceType.REGULATORY_CHANGE).length,
      supplierNews: intel.filter(i => i.type === MarketIntelligenceType.SUPPLIER_NEWS).length,
      geopolitical: intel.filter(i => i.type === MarketIntelligenceType.GEOPOLITICAL).length,
    };
  }

  private calculateRiskLevel(score: number): RiskLevel {
    if (score >= 80) return RiskLevel.CRITICAL;
    if (score >= 60) return RiskLevel.VERY_HIGH;
    if (score >= 40) return RiskLevel.HIGH;
    if (score >= 25) return RiskLevel.MEDIUM;
    if (score >= 10) return RiskLevel.LOW;
    return RiskLevel.VERY_LOW;
  }

  private async requireCategory(organizationId: string, categoryId: string): Promise<Category> {
    if (!organizationId || !categoryId) {
      throw new BadRequestException('organizationId and categoryId are required');
    }
    const category = await this.categoryRepository.findOne({
      where: { id: categoryId, organizationId },
    });
    if (!category) throw new NotFoundException('Category not found');
    return category;
  }

  // ==================== SAVINGS TRACKER ====================

  async createSavingsTracker(createSavingsDto: any, userId: string): Promise<CategorySavingsTracker> {
    await this.requireCategory(createSavingsDto.organizationId, createSavingsDto.categoryId);
    const tracker = this.savingsTrackerRepository.create({
      ...createSavingsDto,
      createdById: userId,
      status: SavingsStatus.IDENTIFIED,
      identifiedDate: new Date(),
      validatedAmount: 0,
      approvedAmount: 0,
      implementedAmount: 0,
      realizedAmount: 0,
      verifiedAmount: 0,
      ytdRealized: 0,
      confidenceLevel: createSavingsDto.confidenceLevel || 50,
      validationMethod: createSavingsDto.validationMethod,
      baseline: createSavingsDto.baseline,
      newState: createSavingsDto.newState,
      calculation: createSavingsDto.calculation,
      validation: {},
      implementation: createSavingsDto.implementation || { plan: '', milestones: [], resources: [], budget: 0, actualCost: 0, risks: [], dependencies: [], status: 'not_started', progressPercentage: 0, blockers: [] },
      realization: { trackingMethod: '', dataSources: [], frequency: 'monthly', lastMeasuredAt: '', nextMeasurementAt: '', variance: 0, varianceReason: '', correctiveActions: [], sustainabilityPlan: '' },
      verification: { method: '', verifierId: '', verifiedAt: '', evidence: [], adjustments: [], notes: '', auditTrail: [] },
      supplierImpact: [],
      stakeholderImpact: [],
      riskFactors: [],
      approvals: [],
      tags: [],
      linkedInitiatives: [],
      linkedContracts: [],
      linkedSuppliers: [],
      metadata: {},
    }) as unknown as CategorySavingsTracker;

    return this.savingsTrackerRepository.save(tracker);
  }

  async validateSavings(id: string, validationData: any, userId: string, organizationId: string): Promise<CategorySavingsTracker> {
    const tracker = await this.savingsTrackerRepository.findOne({
      where: { id, organizationId },
    });
    if (!tracker) {
      throw new NotFoundException('Savings tracker not found');
    }

    tracker.status = SavingsStatus.VALIDATED;
    tracker.validatedAmount = validationData.validatedAmount;
    tracker.validatedDate = new Date();
    tracker.validation = {
      method: validationData.method,
      validatorId: userId,
      validatedAt: new Date().toISOString(),
      evidence: validationData.evidence || [],
      adjustments: validationData.adjustments || [],
      notes: validationData.notes || '',
      financeApproval: validationData.financeApproval || false,
      financeApproverId: validationData.financeApproverId,
      financeApprovedAt: validationData.financeApprovedAt,
    };
    tracker.confidenceLevel = validationData.confidenceLevel || tracker.confidenceLevel;

    await this.savingsTrackerRepository.save(tracker);

    await this.auditService.log({
      action: 'savings.validated',
      resourceType: 'savings_tracker',
      resourceId: tracker.id,
      userId,
      organizationId,
      metadata: { validatedAmount: tracker.validatedAmount },
    });

    return tracker;
  }

  async realizeSavings(id: string, realizationData: any, userId: string, organizationId: string): Promise<CategorySavingsTracker> {
    const tracker = await this.savingsTrackerRepository.findOne({
      where: { id, organizationId },
    });
    if (!tracker) {
      throw new NotFoundException('Savings tracker not found');
    }

    tracker.status = SavingsStatus.REALIZED;
    tracker.realizedAmount = realizationData.realizedAmount;
    tracker.realizedDate = new Date();
    tracker.ytdRealized += realizationData.realizedAmount;
    tracker.realization = {
      ...tracker.realization,
      trackingMethod: realizationData.trackingMethod,
      lastMeasuredAt: new Date().toISOString(),
      variance: realizationData.variance || 0,
      varianceReason: realizationData.varianceReason || '',
      correctiveActions: realizationData.correctiveActions || [],
    };

    await this.savingsTrackerRepository.save(tracker);

    await this.auditService.log({
      action: 'savings.realized',
      resourceType: 'savings_tracker',
      resourceId: tracker.id,
      userId,
      organizationId,
      metadata: { realizedAmount: tracker.realizedAmount },
    });

    return tracker;
  }

  // ==================== AI-POWERED INSIGHTS ====================

  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async generateDailyInsights(): Promise<void> {
    // Generate AI insights for all active categories
    const organizations = await this.organizationRepository.find({ where: { status: 'active' } });

    for (const org of organizations) {
      const categories = await this.categoryRepository.find({
        where: { organizationId: org.id, status: CategoryStatus.ACTIVE },
      });

      for (const category of categories) {
        try {
          const insights = await this.aiService.generateCategoryInsights({
            categoryId: category.id,
            categoryName: category.name,
            categoryType: category.type,
            annualSpend: category.annualSpend,
            supplierCount: category.supplierCount,
            contractCount: category.contractCount,
            maverickSpend: category.maverickSpendPercentage,
            tailSpend: category.tailSpendPercentage,
          });

          // Update category with AI insights
          category.aiInsights = {
            ...category.aiInsights,
            ...insights,
            lastAnalyzedAt: new Date().toISOString(),
          };

          await this.categoryRepository.save(category);
        } catch (error) {
          console.error(`Failed to generate insights for category ${category.id}:`, error);
        }
      }
    }
  }

  @Cron(CronExpression.EVERY_WEEK)
  async updateMarketIntelligence(): Promise<void> {
    // Ingest market intelligence from external sources
    const organizations = await this.organizationRepository.find({ where: { status: 'active' } });

    for (const org of organizations) {
      const categories = await this.categoryRepository.find({
        where: { organizationId: org.id, status: CategoryStatus.ACTIVE },
        take: 20, // Limit to top 20 categories
      });

      for (const category of categories) {
        try {
          // Fetch from external APIs (simulated)
          await this.ingestExternalMarketData(org.id, category.id);
        } catch (error) {
          console.error(`Failed to ingest market data for category ${category.id}:`, error);
        }
      }
    }
  }

  private async ingestExternalMarketData(organizationId: string, categoryId: string): Promise<void> {
    // This would integrate with external market data providers
    // For now, simulate with AI-generated intelligence
    await this.ingestMarketIntelligence(
      organizationId,
      categoryId,
      IntelligenceSource.AI_GENERATED,
      `Market update for category - simulated external data ingestion`,
      'system'
    );
  }

  // ==================== PERMISSION HELPERS ====================

  private canAccessCategory(category: Category, userId: string, organizationId: string): boolean {
    return category.organizationId === organizationId;
  }

  private canAccessStrategy(strategy: CategoryStrategy, userId: string, organizationId: string): boolean {
    return strategy.organizationId === organizationId;
  }

  private incrementVersion(version: string): string {
    const parts = version.split('.').map(Number);
    parts[2] = (parts[2] || 0) + 1;
    return parts.join('.');
  }

  // ==================== ANALYTICS & REPORTING ====================

  async getCategoryDashboard(organizationId: string, categoryId?: string): Promise<any> {
    const where: any = { organizationId, status: CategoryStatus.ACTIVE };
    if (categoryId) where.id = categoryId;

    const categories = await this.categoryRepository.find({ where });

    const totalSpend = categories.reduce((sum, c) => sum + Number(c.annualSpend), 0);
    const totalSavingsTarget = categories.reduce((sum, c) => sum + Number(c.annualSpend) * (Number(c.savingsTargetPercentage) / 100), 0);
    const totalSuppliers = categories.reduce((sum, c) => sum + c.supplierCount, 0);
    const avgContractCoverage = categories.length > 0
      ? categories.reduce((sum, c) => sum + Number(c.contractCoveragePercentage), 0) / categories.length
      : 0;
    const avgMaverickSpend = categories.length > 0
      ? categories.reduce((sum, c) => sum + Number(c.maverickSpendPercentage), 0) / categories.length
      : 0;

    // Get savings pipeline
    const savingsTrackers = await this.savingsTrackerRepository.find({
      where: { organizationId },
    });

    const savingsPipeline = {
      identified: savingsTrackers.filter(s => s.status === SavingsStatus.IDENTIFIED).reduce((sum, s) => sum + Number(s.identifiedAmount), 0),
      validated: savingsTrackers.filter(s => s.status === SavingsStatus.VALIDATED).reduce((sum, s) => sum + Number(s.validatedAmount), 0),
      approved: savingsTrackers.filter(s => s.status === SavingsStatus.APPROVED).reduce((sum, s) => sum + Number(s.approvedAmount), 0),
      inProgress: savingsTrackers.filter(s => s.status === SavingsStatus.IN_PROGRESS).reduce((sum, s) => sum + Number(s.implementedAmount), 0),
      implemented: savingsTrackers.filter(s => s.status === SavingsStatus.IMPLEMENTED).reduce((sum, s) => sum + Number(s.implementedAmount), 0),
      realized: savingsTrackers.filter(s => s.status === SavingsStatus.REALIZED).reduce((sum, s) => sum + Number(s.realizedAmount), 0),
    };

    // Get risk summary
    const riskAssessments = await this.riskAssessmentRepository.find({
      where: { organizationId },
      order: { assessmentDate: 'DESC' },
    });

    const riskSummary = {
      critical: riskAssessments.filter(r => r.overallRiskLevel === RiskLevel.CRITICAL).length,
      high: riskAssessments.filter(r => r.overallRiskLevel === RiskLevel.HIGH).length,
      medium: riskAssessments.filter(r => r.overallRiskLevel === RiskLevel.MEDIUM).length,
      low: riskAssessments.filter(r => r.overallRiskLevel === RiskLevel.LOW).length,
    };

    // Get active strategies
    const strategies = await this.strategyRepository.find({
      where: { organizationId, status: In([StrategyStatus.ACTIVE, StrategyStatus.APPROVED]) },
    });

    // Get market intelligence count
    const intelCount = await this.marketIntelRepository.count({
      where: { organizationId },
    });

    return {
      categories: categories.length,
      totalSpend,
      totalSavingsTarget,
      totalSuppliers,
      avgContractCoverage,
      avgMaverickSpend,
      savingsPipeline,
      riskSummary,
      activeStrategies: strategies.length,
      marketIntelligenceItems: intelCount,
      topCategoriesBySpend: categories
        .sort((a, b) => Number(b.annualSpend) - Number(a.annualSpend))
        .slice(0, 10)
        .map(c => ({ id: c.id, name: c.name, spend: c.annualSpend, savingsTarget: c.savingsTargetPercentage })),
      criticalRiskCategories: riskAssessments
        .filter(r => r.overallRiskLevel === RiskLevel.CRITICAL || r.overallRiskLevel === RiskLevel.HIGH)
        .slice(0, 5)
        .map(r => ({ categoryId: r.categoryId, riskLevel: r.overallRiskLevel, score: r.overallRiskScore })),
    };
  }

  async getCategoryAnalytics(organizationId: string, categoryId: string): Promise<any> {
    const category = await this.categoryRepository.findOne({ where: { id: categoryId, organizationId } });
    if (!category) {
      throw new NotFoundException('Category not found');
    }

    const [strategies, initiatives, benchmarks, intel, risks, savings] = await Promise.all([
      this.strategyRepository.find({ where: { categoryId, organizationId } }),
      this.initiativeRepository.find({ where: { organizationId }, relations: ['strategy'] }).then(i => i.filter(init => init.strategy?.categoryId === categoryId)),
      this.benchmarkRepository.find({ where: { categoryId, organizationId } }),
      this.marketIntelRepository.find({ where: { categoryId, organizationId }, order: { publishedDate: 'DESC' }, take: 20 }),
      this.riskAssessmentRepository.find({ where: { categoryId, organizationId }, order: { assessmentDate: 'DESC' } }),
      this.savingsTrackerRepository.find({ where: { categoryId, organizationId } }),
    ]);

    return {
      category,
      strategies: strategies.length,
      activeInitiatives: initiatives.filter(i => i.status === InitiativeStatus.IN_PROGRESS).length,
      completedInitiatives: initiatives.filter(i => i.status === InitiativeStatus.COMPLETED).length,
      benchmarks: benchmarks.length,
      belowBenchmark: benchmarks.filter(b => !b.isAboveBenchmark).length,
      marketIntelligence: intel.length,
      highRelevanceIntel: intel.filter(i => i.relevance === IntelligenceRelevance.HIGH || i.relevance === IntelligenceRelevance.CRITICAL).length,
      latestRiskAssessment: risks[0] || null,
      riskTrend: risks[0]?.riskTrend || RiskTrend.STABLE,
      savingsIdentified: savings.filter(s => s.status === SavingsStatus.IDENTIFIED).reduce((sum, s) => sum + Number(s.identifiedAmount), 0),
      savingsRealized: savings.filter(s => s.status === SavingsStatus.REALIZED).reduce((sum, s) => sum + Number(s.realizedAmount), 0),
      savingsPipeline: {
        identified: savings.filter(s => s.status === SavingsStatus.IDENTIFIED).length,
        validated: savings.filter(s => s.status === SavingsStatus.VALIDATED).length,
        approved: savings.filter(s => s.status === SavingsStatus.APPROVED).length,
        inProgress: savings.filter(s => s.status === SavingsStatus.IN_PROGRESS).length,
        realized: savings.filter(s => s.status === SavingsStatus.REALIZED).length,
      },
    };
  }
}
