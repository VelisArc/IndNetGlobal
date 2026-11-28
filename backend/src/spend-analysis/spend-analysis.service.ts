import { Injectable, NotFoundException, BadRequestException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, Between, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  SpendCategory,
  SpendCategoryLevel,
  SpendTransaction,
  SpendCube,
  SpendPeriodType,
  SavingsOpportunity,
  SavingsType,
  SavingsStatus,
  CategoryManagement,
  CategoryStrategy,
  CategoryMaturity,
  TailSpend,
  TailSpendStatus,
} from './entities/spend-cube.entity';
import { Organization } from '../iam/entities/organization.entity';
import { Product } from '../catalog/entities/product.entity';
import { SupplierProfile } from '../public-profile/entities/supplier-profile.entity';
import { User } from '../iam/entities/user.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { Invoice } from '../payment/entities';
import { AuditService } from '../audit/audit.service';
import { NotificationService } from '../notifications/services/notification.service';

export interface CreateSpendCategoryDto {
  code: string;
  name: string;
  description?: string;
  parent_category_id?: string;
  level: SpendCategoryLevel;
  sort_order?: number;
  keywords?: string[];
  product_codes?: string[];
  unspc_codes?: string[];
}

export interface CreateSpendTransactionDto {
  transaction_number: string;
  transaction_date: Date;
  transaction_type: string;
  supplier_id?: string;
  supplier_name?: string;
  category_id?: string;
  product_id?: string;
  cost_center_id?: string;
  cost_center_name?: string;
  gl_account_id?: string;
  gl_account_name?: string;
  purchase_order_id?: string;
  invoice_id?: string;
  quantity: number;
  unit_of_measure?: string;
  unit_price: number;
  line_amount: number;
  tax_amount?: number;
  discount_amount?: number;
  total_amount: number;
  currency?: string;
  exchange_rate?: number;
  buyer_id?: string;
  description?: string;
  attributes?: Record<string, any>;
}

export interface CreateSavingsOpportunityDto {
  title: string;
  description?: string;
  savings_type: SavingsType;
  category_id?: string;
  supplier_id?: string;
  current_supplier_id?: string;
  proposed_supplier_id?: string;
  current_spend: number;
  projected_spend: number;
  annual_savings: number;
  one_time_savings?: number;
  implementation_cost?: number;
  assumptions?: Record<string, any>;
  risks?: Record<string, any>;
  implementation_plan?: Record<string, any>;
  owner_id?: string;
}

export interface BuildSpendCubeDto {
  period_type: SpendPeriodType;
  period_start: Date;
  period_end: Date;
  category_id?: string;
  supplier_id?: string;
  cost_center_id?: string;
  business_unit_id?: string;
  region_id?: string;
}

@Injectable()
export class SpendAnalysisService {
  private readonly logger = new Logger(SpendAnalysisService.name);

  constructor(
    @InjectRepository(SpendCategory)
    private readonly categoryRepo: Repository<SpendCategory>,
    @InjectRepository(SpendTransaction)
    private readonly transactionRepo: Repository<SpendTransaction>,
    @InjectRepository(SpendCube)
    private readonly cubeRepo: Repository<SpendCube>,
    @InjectRepository(SavingsOpportunity)
    private readonly savingsRepo: Repository<SavingsOpportunity>,
    @InjectRepository(CategoryManagement)
    private readonly categoryMgmtRepo: Repository<CategoryManagement>,
    @InjectRepository(TailSpend)
    private readonly tailSpendRepo: Repository<TailSpend>,
    @InjectRepository(Organization)
    private readonly organizationRepo: Repository<Organization>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    @InjectRepository(SupplierProfile)
    private readonly supplierRepo: Repository<SupplierProfile>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
    @InjectRepository(Invoice)
    private readonly invoiceRepo: Repository<Invoice>,
    private readonly dataSource: DataSource,
    private readonly eventEmitter: EventEmitter2,
    private readonly auditService: AuditService,
    private readonly notificationService: NotificationService,
  ) {}

  // ==================== SPEND CATEGORY MANAGEMENT ====================

  async createSpendCategory(organizationId: string, userId: string, dto: CreateSpendCategoryDto): Promise<SpendCategory> {
    const organization = await this.organizationRepo.findOne({ where: { id: organizationId } });
    if (!organization) {
      throw new NotFoundException('Organization not found');
    }

    const existing = await this.categoryRepo.findOne({
      where: { code: dto.code, organization_id: organizationId },
    });
    if (existing) {
      throw new BadRequestException('Category with this code already exists');
    }

    if (dto.parent_category_id) {
      const parent = await this.categoryRepo.findOne({
        where: { id: dto.parent_category_id, organization_id: organizationId },
      });
      if (!parent) {
        throw new NotFoundException('Parent category not found');
      }
    }

    const category = this.categoryRepo.create({
      ...dto,
      organization_id: organizationId,
    });

    const saved = await this.categoryRepo.save(category);

    await this.auditService.log({
      organization_id: organizationId,
      user_id: userId,
      action: 'CREATE',
      entity_type: 'SpendCategory',
      entity_id: saved.id,
      new_values: saved,
    });

    return saved;
  }

  async getSpendCategories(organizationId: string, parentId?: string): Promise<SpendCategory[]> {
    const query = this.categoryRepo.createQueryBuilder('c')
      .where('c.organization_id = :organizationId', { organizationId })
      .andWhere('c.is_active = true')
      .orderBy('c.level', 'ASC')
      .addOrderBy('c.sort_order', 'ASC')
      .addOrderBy('c.name', 'ASC');

    if (parentId) {
      query.andWhere('c.parent_category_id = :parentId', { parentId });
    } else {
      query.andWhere('c.parent_category_id IS NULL');
    }

    return query.getMany();
  }

  async getCategoryTree(organizationId: string): Promise<SpendCategory[]> {
    const categories = await this.categoryRepo.find({
      where: { organization_id: organizationId, is_active: true },
      order: { level: 'ASC', sort_order: 'ASC', name: 'ASC' },
    });

    const categoryMap = new Map<string, SpendCategory>();
    categories.forEach(cat => categoryMap.set(cat.id, { ...cat, child_categories: [] }));

    const roots: SpendCategory[] = [];
    categories.forEach(cat => {
      const catWithChildren = categoryMap.get(cat.id)!;
      if (cat.parent_category_id) {
        const parent = categoryMap.get(cat.parent_category_id);
        if (parent) {
          parent.child_categories!.push(catWithChildren);
        }
      } else {
        roots.push(catWithChildren);
      }
    });

    return roots;
  }

  // ==================== SPEND TRANSACTIONS ====================

  async createSpendTransaction(organizationId: string, userId: string, dto: CreateSpendTransactionDto): Promise<SpendTransaction> {
    const organization = await this.organizationRepo.findOne({ where: { id: organizationId } });
    if (!organization) {
      throw new NotFoundException('Organization not found');
    }

    // Validate supplier
    if (dto.supplier_id) {
      const supplier = await this.supplierRepo.findOne({ where: { id: dto.supplier_id, org_id: organizationId } });
      if (!supplier) {
        throw new NotFoundException('Supplier not found');
      }
    }

    // Validate category
    if (dto.category_id) {
      const category = await this.categoryRepo.findOne({ where: { id: dto.category_id, organization_id: organizationId } });
      if (!category) {
        throw new NotFoundException('Category not found');
      }
    }

    // Validate product
    if (dto.product_id) {
      const product = await this.productRepo.findOne({ where: { id: dto.product_id, organization_id: organizationId } });
      if (!product) {
        throw new NotFoundException('Product not found');
      }
    }

    // Validate PO
    if (dto.purchase_order_id) {
      const po = await this.poRepo.findOne({ where: { id: dto.purchase_order_id, organization_id: organizationId } });
      if (!po) {
        throw new NotFoundException('Purchase Order not found');
      }
    }

    // Validate invoice
    if (dto.invoice_id) {
      const invoice = await this.invoiceRepo.findOne({ where: { id: dto.invoice_id, organization_id: organizationId } });
      if (!invoice) {
        throw new NotFoundException('Invoice not found');
      }
    }

    // Validate buyer
    if (dto.buyer_id) {
      const buyer = await this.userRepo.findOne({ where: { id: dto.buyer_id } });
      if (!buyer) {
        throw new NotFoundException('Buyer not found');
      }
    }

    const baseCurrencyAmount = dto.total_amount * (dto.exchange_rate || 1);

    const transaction = this.transactionRepo.create({
      ...dto,
      base_currency_amount: baseCurrencyAmount,
      organization_id: organizationId,
    });

    const saved = await this.transactionRepo.save(transaction);

    await this.auditService.log({
      organization_id: organizationId,
      user_id: userId,
      action: 'CREATE',
      entity_type: 'SpendTransaction',
      entity_id: saved.id,
      new_values: saved,
    });

    return saved;
  }

  async bulkImportTransactions(organizationId: string, userId: string, transactions: CreateSpendTransactionDto[]): Promise<SpendTransaction[]> {
    const savedTransactions: SpendTransaction[] = [];

    for (const dto of transactions) {
      try {
        const saved = await this.createSpendTransaction(organizationId, userId, dto);
        savedTransactions.push(saved);
      } catch (error) {
        this.logger.error(`Failed to import transaction ${dto.transaction_number}: ${error.message}`);
      }
    }

    return savedTransactions;
  }

  async getSpendTransactions(
    organizationId: string,
    filters: {
      date_from?: Date;
      date_to?: Date;
      supplier_id?: string;
      category_id?: string;
      cost_center_id?: string;
      transaction_type?: string;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: SpendTransaction[]; total: number; page: number; limit: number }> {
    const { date_from, date_to, supplier_id, category_id, cost_center_id, transaction_type, page = 1, limit = 50 } = filters;

    const query = this.transactionRepo.createQueryBuilder('t')
      .where('t.organization_id = :organizationId', { organizationId })
      .leftJoinAndSelect('t.supplier', 'supplier')
      .leftJoinAndSelect('t.category', 'category')
      .leftJoinAndSelect('t.product', 'product')
      .leftJoinAndSelect('t.buyer', 'buyer');

    if (date_from) query.andWhere('t.transaction_date >= :date_from', { date_from });
    if (date_to) query.andWhere('t.transaction_date <= :date_to', { date_to });
    if (supplier_id) query.andWhere('t.supplier_id = :supplier_id', { supplier_id });
    if (category_id) query.andWhere('t.category_id = :category_id', { category_id });
    if (cost_center_id) query.andWhere('t.cost_center_id = :cost_center_id', { cost_center_id });
    if (transaction_type) query.andWhere('t.transaction_type = :transaction_type', { transaction_type });

    query.orderBy('t.transaction_date', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [data, total] = await query.getManyAndCount();

    return { data, total, page, limit };
  }

  // ==================== SPEND CUBE ====================

  async buildSpendCube(organizationId: string, userId: string, dto: BuildSpendCubeDto): Promise<SpendCube> {
    // Get transactions for the period
    const transactions = await this.transactionRepo.find({
      where: {
        organization_id: organizationId,
        transaction_date: Between(dto.period_start, dto.period_end),
        ...(dto.category_id && { category_id: dto.category_id }),
        ...(dto.supplier_id && { supplier_id: dto.supplier_id }),
        ...(dto.cost_center_id && { cost_center_id: dto.cost_center_id }),
      },
    });

    if (transactions.length === 0) {
      throw new BadRequestException('No transactions found for the specified period and filters');
    }

    // Calculate metrics
    const totalSpend = transactions.reduce((sum, t) => sum + t.base_currency_amount, 0);
    const transactionCount = transactions.length;
    const uniqueSuppliers = new Set(transactions.map(t => t.supplier_id).filter(Boolean)).size;
    const uniqueCategories = new Set(transactions.map(t => t.category_id).filter(Boolean)).size;
    const avgTransactionValue = totalSpend / transactionCount;
    const maxTransactionValue = Math.max(...transactions.map(t => t.base_currency_amount));
    const minTransactionValue = Math.min(...transactions.map(t => t.base_currency_amount));

    // Categorize spend
    const contractedSpend = transactions
      .filter(t => t.purchase_order_id || t.invoice_id)
      .reduce((sum, t) => sum + t.base_currency_amount, 0);
    const nonContractedSpend = totalSpend - contractedSpend;
    const maverickSpend = nonContractedSpend; // Simplified
    const tailSpend = transactions
      .filter(t => {
        const supplierSpend = transactions
          .filter(tx => tx.supplier_id === t.supplier_id)
          .reduce((sum, tx) => sum + tx.base_currency_amount, 0);
        return supplierSpend < totalSpend * 0.01; // Bottom 1% by supplier
      })
      .reduce((sum, t) => sum + t.base_currency_amount, 0);

    // Top suppliers
    const supplierSpend = new Map<string, { name: string; spend: number; count: number }>();
    transactions.forEach(t => {
      if (t.supplier_id) {
        const existing = supplierSpend.get(t.supplier_id) || { name: t.supplier_name || 'Unknown', spend: 0, count: 0 };
        existing.spend += t.base_currency_amount;
        existing.count += 1;
        supplierSpend.set(t.supplier_id, existing);
      }
    });

    const topSuppliers = Array.from(supplierSpend.entries())
      .sort((a, b) => b[1].spend - a[1].spend)
      .slice(0, 20)
      .map(([id, data]) => ({ supplier_id: id, ...data }));

    // Top categories
    const categorySpend = new Map<string, { name: string; spend: number; count: number }>();
    transactions.forEach(t => {
      if (t.category_id) {
        const existing = categorySpend.get(t.category_id) || { name: t.category?.name || 'Unknown', spend: 0, count: 0 };
        existing.spend += t.base_currency_amount;
        existing.count += 1;
        categorySpend.set(t.category_id, existing);
      }
    });

    const topCategories = Array.from(categorySpend.entries())
      .sort((a, b) => b[1].spend - a[1].spend)
      .slice(0, 20)
      .map(([id, data]) => ({ category_id: id, ...data }));

    // Create or update cube
    let cube = await this.cubeRepo.findOne({
      where: {
        organization_id: organizationId,
        period_type: dto.period_type,
        period_start: dto.period_start,
        period_end: dto.period_end,
        category_id: dto.category_id,
        supplier_id: dto.supplier_id,
        cost_center_id: dto.cost_center_id,
        business_unit_id: dto.business_unit_id,
        region_id: dto.region_id,
      },
    });

    if (!cube) {
      cube = this.cubeRepo.create({
        organization_id: organizationId,
        period_type: dto.period_type,
        period_start: dto.period_start,
        period_end: dto.period_end,
        category_id: dto.category_id,
        supplier_id: dto.supplier_id,
        cost_center_id: dto.cost_center_id,
        business_unit_id: dto.business_unit_id,
        region_id: dto.region_id,
      });
    }

    cube.total_spend = totalSpend;
    cube.transaction_count = transactionCount;
    cube.unique_suppliers = uniqueSuppliers;
    cube.unique_categories = uniqueCategories;
    cube.avg_transaction_value = avgTransactionValue;
    cube.max_transaction_value = maxTransactionValue;
    cube.min_transaction_value = minTransactionValue;
    cube.contracted_spend = contractedSpend;
    cube.non_contracted_spend = nonContractedSpend;
    cube.maverick_spend = maverickSpend;
    cube.tail_spend = tailSpend;
    cube.contracted_percentage = totalSpend > 0 ? (contractedSpend / totalSpend) * 100 : 0;
    cube.maverick_percentage = totalSpend > 0 ? (maverickSpend / totalSpend) * 100 : 0;
    cube.tail_percentage = totalSpend > 0 ? (tailSpend / totalSpend) * 100 : 0;
    cube.top_suppliers = { data: topSuppliers };
    cube.top_categories = { data: topCategories };
    cube.spend_by_region = {}; // Would be populated with region data
    cube.spend_by_business_unit = {}; // Would be populated with business unit data

    const saved = await this.cubeRepo.save(cube);

    await this.auditService.log({
      organization_id: organizationId,
      user_id: userId,
      action: cube.id === saved.id ? 'UPDATE' : 'CREATE',
      entity_type: 'SpendCube',
      entity_id: saved.id,
      new_values: saved,
    });

    return saved;
  }

  async getSpendCubes(organizationId: string, filters: {
    period_type?: SpendPeriodType;
    period_start?: Date;
    period_end?: Date;
    category_id?: string;
    supplier_id?: string;
  } = {}): Promise<SpendCube[]> {
    const { period_type, period_start, period_end, category_id, supplier_id } = filters;

    const query = this.cubeRepo.createQueryBuilder('c')
      .where('c.organization_id = :organizationId', { organizationId })
      .leftJoinAndSelect('c.category', 'category')
      .leftJoinAndSelect('c.supplier', 'supplier');

    if (period_type) query.andWhere('c.period_type = :period_type', { period_type });
    if (period_start) query.andWhere('c.period_start >= :period_start', { period_start });
    if (period_end) query.andWhere('c.period_end <= :period_end', { period_end });
    if (category_id) query.andWhere('c.category_id = :category_id', { category_id });
    if (supplier_id) query.andWhere('c.supplier_id = :supplier_id', { supplier_id });

    return query.orderBy('c.period_start', 'DESC').getMany();
  }

  // ==================== SAVINGS OPPORTUNITIES ====================

  async createSavingsOpportunity(organizationId: string, userId: string, dto: CreateSavingsOpportunityDto): Promise<SavingsOpportunity> {
    const opportunityNumber = await this.generateOpportunityNumber(organizationId);

    const netAnnualSavings = dto.annual_savings - (dto.implementation_cost || 0);

    const opportunity = this.savingsRepo.create({
      opportunity_number: opportunityNumber,
      title: dto.title,
      description: dto.description,
      savings_type: dto.savings_type,
      status: SavingsStatus.IDENTIFIED,
      category_id: dto.category_id,
      supplier_id: dto.supplier_id,
      current_supplier_id: dto.current_supplier_id,
      proposed_supplier_id: dto.proposed_supplier_id,
      current_spend: dto.current_spend,
      projected_spend: dto.projected_spend,
      annual_savings: dto.annual_savings,
      one_time_savings: dto.one_time_savings || 0,
      implementation_cost: dto.implementation_cost || 0,
      net_annual_savings: netAnnualSavings,
      savings_percentage: dto.current_spend > 0 ? (dto.annual_savings / dto.current_spend) * 100 : 0,
      identified_date: new Date(),
      identified_by_id: userId,
      owner_id: dto.owner_id || userId,
      assumptions: dto.assumptions,
      risks: dto.risks,
      implementation_plan: dto.implementation_plan,
      organization_id: organizationId,
    });

    const saved = await this.savingsRepo.save(opportunity);

    await this.auditService.log({
      organization_id: organizationId,
      user_id: userId,
      action: 'CREATE',
      entity_type: 'SavingsOpportunity',
      entity_id: saved.id,
      new_values: saved,
    });

    // Notify owner
    if (dto.owner_id && dto.owner_id !== userId) {
      await this.notificationService.sendNotification({
        organization_id: organizationId,
        user_ids: [dto.owner_id],
        title: 'New Savings Opportunity Assigned',
        message: `Savings opportunity ${opportunityNumber} has been assigned to you`,
        type: 'spend_savings_opportunity_assigned',
        metadata: { entityType: 'SavingsOpportunity', entityId: saved.id },
      });
    }

    return saved;
  }

  private async generateOpportunityNumber(organizationId: string): Promise<string> {
    const prefix = 'SO';
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const count = await this.savingsRepo.count({
      where: {
        organization_id: organizationId,
        opportunity_number: `${prefix}-${dateStr}-%`,
      },
    });
    return `${prefix}-${dateStr}-${String(count + 1).padStart(4, '0')}`;
  }

  async getSavingsOpportunities(
    organizationId: string,
    filters: {
      status?: SavingsStatus;
      savings_type?: SavingsType;
      category_id?: string;
      supplier_id?: string;
      owner_id?: string;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: SavingsOpportunity[]; total: number; page: number; limit: number }> {
    const { status, savings_type, category_id, supplier_id, owner_id, page = 1, limit = 20 } = filters;

    const query = this.savingsRepo.createQueryBuilder('so')
      .where('so.organization_id = :organizationId', { organizationId })
      .leftJoinAndSelect('so.category', 'category')
      .leftJoinAndSelect('so.supplier', 'supplier')
      .leftJoinAndSelect('so.owner', 'owner');

    if (status) query.andWhere('so.status = :status', { status });
    if (savings_type) query.andWhere('so.savings_type = :savings_type', { savings_type });
    if (category_id) query.andWhere('so.category_id = :category_id', { category_id });
    if (supplier_id) query.andWhere('so.supplier_id = :supplier_id', { supplier_id });
    if (owner_id) query.andWhere('so.owner_id = :owner_id', { owner_id });

    query.orderBy('so.identified_date', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [data, total] = await query.getManyAndCount();

    return { data, total, page, limit };
  }

  async updateSavingsStatus(
    organizationId: string,
    id: string,
    status: SavingsStatus,
    userId: string,
    notes?: string,
  ): Promise<SavingsOpportunity> {
    const opportunity = await this.savingsRepo.findOne({
      where: { id, organization_id: organizationId },
    });

    if (!opportunity) {
      throw new NotFoundException('Savings opportunity not found');
    }

    const oldStatus = opportunity.status;
    opportunity.status = status;

    const now = new Date();
    switch (status) {
      case SavingsStatus.VALIDATED:
        opportunity.validated_date = now;
        opportunity.validator_id = userId;
        break;
      case SavingsStatus.APPROVED:
        opportunity.approved_date = now;
        opportunity.approver_id = userId;
        break;
      case SavingsStatus.IMPLEMENTING:
        opportunity.implementation_start_date = now;
        break;
      case SavingsStatus.REALIZED:
        opportunity.realized_date = now;
        break;
    }

    const saved = await this.savingsRepo.save(opportunity);

    await this.auditService.log({
      organization_id: organizationId,
      user_id: userId,
      action: 'UPDATE',
      entity_type: 'SavingsOpportunity',
      entity_id: id,
      old_values: { status: oldStatus },
      new_values: { status },
    });

    return saved;
  }

  async recordSavingsRealized(
    organizationId: string,
    id: string,
    userId: string,
    dto: {
      realized_annual_savings: number;
      realized_total_savings: number;
      notes?: string;
    },
  ): Promise<SavingsOpportunity> {
    const opportunity = await this.savingsRepo.findOne({
      where: { id, organization_id: organizationId },
    });

    if (!opportunity) {
      throw new NotFoundException('Savings opportunity not found');
    }

    opportunity.status = SavingsStatus.REALIZED;
    opportunity.realized_annual_savings = dto.realized_annual_savings;
    opportunity.realized_total_savings = dto.realized_total_savings;
    opportunity.realized_date = new Date();

    const saved = await this.savingsRepo.save(opportunity);

    await this.auditService.log({
      organization_id: organizationId,
      user_id: userId,
      action: 'REALIZE',
      entity_type: 'SavingsOpportunity',
      entity_id: id,
      new_values: { realized_annual_savings: dto.realized_annual_savings, realized_total_savings: dto.realized_total_savings },
    });

    return saved;
  }

  // ==================== CATEGORY MANAGEMENT ====================

  async upsertCategoryManagement(organizationId: string, userId: string, dto: {
    category_id: string;
    strategy: CategoryStrategy;
    maturity?: CategoryMaturity;
    category_manager_id?: string;
    market_analysis?: Record<string, any>;
    supplier_landscape?: Record<string, any>;
    risk_assessment?: Record<string, any>;
    action_plan?: Record<string, any>;
    kpis?: Record<string, any>;
  }): Promise<CategoryManagement> {
    let mgmt = await this.categoryMgmtRepo.findOne({
      where: { category_id: dto.category_id, organization_id: organizationId },
    });

    if (!mgmt) {
      mgmt = this.categoryMgmtRepo.create({
        category_id: dto.category_id,
        organization_id: organizationId,
      });
    }

    mgmt.strategy = dto.strategy;
    mgmt.maturity = dto.maturity || CategoryMaturity.AD_HOC;
    mgmt.category_manager_id = dto.category_manager_id;
    mgmt.market_analysis = dto.market_analysis;
    mgmt.supplier_landscape = dto.supplier_landscape;
    mgmt.risk_assessment = dto.risk_assessment;
    mgmt.action_plan = dto.action_plan;
    mgmt.kpis = dto.kpis;

    const saved = await this.categoryMgmtRepo.save(mgmt);

    await this.auditService.log({
      organization_id: organizationId,
      user_id: userId,
      action: mgmt.id === saved.id ? 'UPDATE' : 'CREATE',
      entity_type: 'CategoryManagement',
      entity_id: saved.id,
      new_values: saved,
    });

    return saved;
  }

  async getCategoryManagement(organizationId: string, categoryId?: string): Promise<CategoryManagement[]> {
    const query = this.categoryMgmtRepo.createQueryBuilder('cm')
      .where('cm.organization_id = :organizationId', { organizationId })
      .leftJoinAndSelect('cm.category', 'category')
      .leftJoinAndSelect('cm.category_manager', 'category_manager');

    if (categoryId) {
      query.andWhere('cm.category_id = :categoryId', { categoryId });
    }

    return query.orderBy('cm.annual_spend', 'DESC').getMany();
  }

  // ==================== TAIL SPEND ====================

  async identifyTailSpend(organizationId: string, userId: string, thresholdPercentage: number = 0.01): Promise<TailSpend[]> {
    // Get total spend
    const totalSpendResult = await this.transactionRepo
      .createQueryBuilder('t')
      .select('SUM(t.base_currency_amount)', 'total')
      .where('t.organization_id = :organizationId', { organizationId })
      .getRawOne();

    const totalSpend = parseFloat(totalSpendResult?.total || '0');
    const threshold = totalSpend * thresholdPercentage;

    // Get suppliers below threshold
    const lowSpendSuppliers = await this.transactionRepo
      .createQueryBuilder('t')
      .select('t.supplier_id', 'supplier_id')
      .addSelect('SUM(t.base_currency_amount)', 'supplier_spend')
      .addSelect('COUNT(*)', 'frequency')
      .addSelect('MAX(t.transaction_date)', 'last_transaction_date')
      .where('t.organization_id = :organizationId', { organizationId })
      .andWhere('t.supplier_id IS NOT NULL')
      .groupBy('t.supplier_id')
      .having('SUM(t.base_currency_amount) < :threshold', { threshold })
      .getRawMany();

    const tailSpendEntries: TailSpend[] = [];

    for (const supplier of lowSpendSuppliers) {
      const transactions = await this.transactionRepo.find({
        where: {
          organization_id: organizationId,
          supplier_id: supplier.supplier_id,
        },
      });

      for (const tx of transactions) {
        const existing = await this.tailSpendRepo.findOne({
          where: { transaction_id: tx.id, organization_id: organizationId },
        });

        if (!existing) {
          const tailSpend = this.tailSpendRepo.create({
            transaction_id: tx.id,
            status: TailSpendStatus.IDENTIFIED,
            amount: tx.base_currency_amount,
            frequency: lowSpendSuppliers.find(s => s.supplier_id === tx.supplier_id)?.frequency || 1,
            last_transaction_date: supplier.last_transaction_date,
            organization_id: organizationId,
          });

          tailSpendEntries.push(tailSpend);
        }
      }
    }

    if (tailSpendEntries.length > 0) {
      await this.tailSpendRepo.save(tailSpendEntries);
    }

    return tailSpendEntries;
  }

  async getTailSpend(organizationId: string, filters: {
    status?: TailSpendStatus;
    supplier_id?: string;
    category_id?: string;
  } = {}): Promise<TailSpend[]> {
    const { status, supplier_id, category_id } = filters;

    const query = this.tailSpendRepo.createQueryBuilder('ts')
      .where('ts.organization_id = :organizationId', { organizationId })
      .leftJoinAndSelect('ts.transaction', 'transaction')
      .leftJoinAndSelect('transaction.supplier', 'supplier')
      .leftJoinAndSelect('transaction.category', 'category');

    if (status) query.andWhere('ts.status = :status', { status });
    if (supplier_id) query.andWhere('transaction.supplier_id = :supplier_id', { supplier_id });
    if (category_id) query.andWhere('transaction.category_id = :category_id', { category_id });

    return query.orderBy('ts.amount', 'DESC').getMany();
  }

  async updateTailSpendStatus(
    organizationId: string,
    id: string,
    status: TailSpendStatus,
    userId: string,
  ): Promise<TailSpend> {
    const tailSpend = await this.tailSpendRepo.findOne({
      where: { id, organization_id: organizationId },
    });

    if (!tailSpend) {
      throw new NotFoundException('Tail spend entry not found');
    }

    tailSpend.status = status;
    return this.tailSpendRepo.save(tailSpend);
  }

  // ==================== ANALYTICS ====================

  async getSpendOverview(organizationId: string, dateFrom: Date, dateTo: Date): Promise<any> {
    const transactions = await this.transactionRepo.find({
      where: {
        organization_id: organizationId,
        transaction_date: Between(dateFrom, dateTo),
      },
    });

    const totalSpend = transactions.reduce((sum, t) => sum + t.base_currency_amount, 0);
    const transactionCount = transactions.length;
    const uniqueSuppliers = new Set(transactions.map(t => t.supplier_id).filter(Boolean)).size;
    const uniqueCategories = new Set(transactions.map(t => t.category_id).filter(Boolean)).size;

    const contractedSpend = transactions
      .filter(t => t.purchase_order_id || t.invoice_id)
      .reduce((sum, t) => sum + t.base_currency_amount, 0);
    const nonContractedSpend = totalSpend - contractedSpend;

    const savingsOpportunities = await this.savingsRepo.find({
      where: { organization_id: organizationId, status: In([SavingsStatus.IDENTIFIED, SavingsStatus.VALIDATED, SavingsStatus.APPROVED]) },
    });

    const identifiedSavings = savingsOpportunities.reduce((sum, s) => sum + s.annual_savings, 0);
    const realizedSavings = await this.savingsRepo
      .createQueryBuilder('s')
      .select('SUM(s.realized_annual_savings)', 'total')
      .where('s.organization_id = :organizationId', { organizationId })
      .andWhere('s.status = :status', { status: SavingsStatus.REALIZED })
      .getRawOne();

    return {
      period: { from: dateFrom, to: dateTo },
      summary: {
        total_spend: totalSpend,
        transaction_count: transactionCount,
        unique_suppliers: uniqueSuppliers,
        unique_categories: uniqueCategories,
        avg_transaction_value: transactionCount > 0 ? totalSpend / transactionCount : 0,
        contracted_spend: contractedSpend,
        non_contracted_spend: nonContractedSpend,
        contracted_percentage: totalSpend > 0 ? (contractedSpend / totalSpend) * 100 : 0,
        maverick_percentage: totalSpend > 0 ? (nonContractedSpend / totalSpend) * 100 : 0,
      },
      savings: {
        identified_opportunities: savingsOpportunities.length,
        identified_annual_savings: identifiedSavings,
        realized_annual_savings: parseFloat(realizedSavings?.total || '0'),
      },
      top_categories: transactions.reduce((acc, t) => {
        if (t.category_id) {
          const key = t.category_id;
          acc[key] = (acc[key] || { spend: 0, count: 0, name: t.category?.name || 'Unknown' });
          acc[key].spend += t.base_currency_amount;
          acc[key].count += 1;
        }
        return acc;
      }, {} as Record<string, any>),
      top_suppliers: transactions.reduce((acc, t) => {
        if (t.supplier_id) {
          const key = t.supplier_id;
          acc[key] = (acc[key] || { spend: 0, count: 0, name: t.supplier_name || 'Unknown' });
          acc[key].spend += t.base_currency_amount;
          acc[key].count += 1;
        }
        return acc;
      }, {} as Record<string, any>),
      monthly_trend: transactions.reduce((acc, t) => {
        const month = t.transaction_date.toISOString().slice(0, 7);
        acc[month] = (acc[month] || 0) + t.base_currency_amount;
        return acc;
      }, {} as Record<string, number>),
    };
  }

  async getSavingsPipeline(organizationId: string): Promise<any> {
    const opportunities = await this.savingsRepo.find({
      where: { organization_id: organizationId },
    });

    const byStatus = opportunities.reduce((acc, o) => {
      acc[o.status] = (acc[o.status] || { count: 0, annual_savings: 0 });
      acc[o.status].count += 1;
      acc[o.status].annual_savings += o.annual_savings;
      return acc;
    }, {} as Record<string, any>);

    const byType = opportunities.reduce((acc, o) => {
      acc[o.savings_type] = (acc[o.savings_type] || { count: 0, annual_savings: 0 });
      acc[o.savings_type].count += 1;
      acc[o.savings_type].annual_savings += o.annual_savings;
      return acc;
    }, {} as Record<string, any>);

    return {
      total_opportunities: opportunities.length,
      total_identified_savings: opportunities.reduce((sum, o) => sum + o.annual_savings, 0),
      total_net_savings: opportunities.reduce((sum, o) => sum + o.net_annual_savings, 0),
      by_status: byStatus,
      by_type: byType,
      pipeline_value: opportunities
        .filter(o => [SavingsStatus.IDENTIFIED, SavingsStatus.VALIDATED, SavingsStatus.APPROVED, SavingsStatus.IMPLEMENTING].includes(o.status))
        .reduce((sum, o) => sum + o.annual_savings, 0),
    };
  }
}
