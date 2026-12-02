import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import {
  CpqProductConfiguration,
  CpqConfigurationOption,
  CpqConfigurationRule,
  CpqOptionConstraint,
  CpqPricingRule,
  CpqQuote,
  CpqQuoteLine,
  CpqQuoteConfiguration,
  CpqQuoteApproval,
  CpqQuoteEvent,
} from './entities';
import {
  resolveConfiguration,
  computePrice,
  round2,
  type OptionSelection,
} from './cpq-math.util';
import {
  requireFields,
  requireString,
  requireNumber,
  requireUuid,
  optionalDate,
} from '../utils/validation.util';

const QUOTE_STATUSES = [
  'draft',
  'submitted',
  'under_review',
  'approved',
  'rejected',
  'expired',
  'converted',
] as const;

export interface CreateProductConfigurationDto {
  code: string;
  name: string;
  description?: string;
  product_type?: string;
  base_price?: number;
  currency?: string;
  status?: string;
  tags?: string[];
  attributes?: Record<string, any>;
}

export interface CreateConfigurationOptionDto {
  product_id: string;
  group_code: string;
  group_name: string;
  code: string;
  name: string;
  description?: string;
  price_adjustment?: number;
  sort_order?: number;
  is_default?: boolean;
  is_active?: boolean;
  tags?: string[];
  attributes?: Record<string, any>;
}

export interface CreateConfigurationRuleDto {
  product_id: string;
  rule_type: string;
  name: string;
  description?: string;
  condition: Record<string, any>;
  action: Record<string, any>;
  priority?: number;
  is_active?: boolean;
  status?: string;
}

export interface CreatePricingRuleDto {
  product_id?: string;
  code: string;
  name: string;
  description?: string;
  rule_type: string;
  condition: Record<string, any>;
  adjustment: Record<string, any>;
  priority?: number;
  effective_from?: Date;
  effective_to?: Date;
  currency?: string;
  is_active?: boolean;
  status?: string;
}

export interface ConfigureRequest {
  product_id: string;
  selections: OptionSelection;
}

export interface ConfigureResponse {
  selections: OptionSelection;
  price: {
    subtotal: number;
    adjustment_total: number;
    line_total: number;
  };
  applied_rules: string[];
  violations: Array<{
    rule_id: string;
    rule_type: string;
    name: string;
    message: string;
    severity: 'error' | 'warning';
    auto_fixable: boolean;
    action: Record<string, any>;
  }>;
  fixes: Array<{
    rule_id: string;
    group_code: string;
    option_code: string;
    reason: string;
  }>;
}

export interface CreateQuoteDto {
  customer_id: string;
  customer_name?: string;
  customer_email?: string;
  product_configuration_id?: string;
  description?: string;
  currency?: string;
  valid_until?: Date;
  terms_conditions?: string;
  metadata?: Record<string, any>;
}

export interface AddQuoteLineDto {
  product_code: string;
  product_name: string;
  quantity: number;
  unit?: string;
  base_price?: number;
  unit_price?: number;
  adjustment_total?: number;
  selected_options?: Record<string, any>;
  applied_rules?: Record<string, any>;
  attributes?: Record<string, any>;
}

export interface ApproveQuoteDto {
  comment?: string;
}

@Injectable()
export class CpqService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(CpqProductConfiguration)
    private readonly productRepo: Repository<CpqProductConfiguration>,
    @InjectRepository(CpqConfigurationOption)
    private readonly optionRepo: Repository<CpqConfigurationOption>,
    @InjectRepository(CpqConfigurationRule)
    private readonly ruleRepo: Repository<CpqConfigurationRule>,
    @InjectRepository(CpqOptionConstraint)
    private readonly constraintRepo: Repository<CpqOptionConstraint>,
    @InjectRepository(CpqPricingRule)
    private readonly pricingRuleRepo: Repository<CpqPricingRule>,
    @InjectRepository(CpqQuote)
    private readonly quoteRepo: Repository<CpqQuote>,
    @InjectRepository(CpqQuoteLine)
    private readonly quoteLineRepo: Repository<CpqQuoteLine>,
    @InjectRepository(CpqQuoteConfiguration)
    private readonly quoteConfigRepo: Repository<CpqQuoteConfiguration>,
    @InjectRepository(CpqQuoteApproval)
    private readonly quoteApprovalRepo: Repository<CpqQuoteApproval>,
    @InjectRepository(CpqQuoteEvent)
    private readonly quoteEventRepo: Repository<CpqQuoteEvent>,
    private readonly auditService: AuditService,
  ) {}

  private async emit(
    orgId: string,
    actorId: string | undefined,
    action: string,
    resourceType: string,
    resourceId: string,
    meta?: Record<string, any>,
  ): Promise<void> {
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action,
      resource_type: resourceType,
      resource_id: resourceId,
      metadata: meta || {},
    });
  }

  // ============================================================
  // Product Configurations
  // ============================================================

  async createProductConfiguration(
    orgId: string,
    dto: CreateProductConfigurationDto,
    actorId?: string,
  ): Promise<CpqProductConfiguration> {
    requireFields(dto, ['code', 'name']);
    const code = requireString(dto.code, 'code', { min: 1, max: 40 });
    const name = requireString(dto.name, 'name', { min: 1, max: 200 });
    const basePrice = requireNumber(dto.base_price, 'base_price', { min: 0 });
    const currency = requireString(dto.currency, 'currency', {
      min: 1,
      max: 8,
    }) || 'INR';

    const existing = await this.productRepo.findOne({
      where: { organization_id: orgId, code },
    });
    if (existing) {
      throw new ConflictException(
        `A product configuration with code "${code}" already exists`,
      );
    }

    const entity = this.productRepo.create({
      organization_id: orgId,
      code,
      name,
      description: dto.description ?? null,
      product_type: dto.product_type || 'standard',
      base_price: basePrice || 0,
      currency,
      status: dto.status || 'draft',
      tags: dto.tags || [],
      attributes: dto.attributes || null,
    } as any);
    const saved = await this.productRepo.save(entity) as unknown as CpqProductConfiguration;

    await this.emit(
      orgId,
      actorId,
      'product_configuration.create',
      'cpq_product_configuration',
      saved.id,
      { code, name },
    );
    return saved;
  }

  async listProductConfigurations(orgId: string): Promise<CpqProductConfiguration[]> {
    return this.productRepo.find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
    });
  }

  async getProductConfiguration(
    orgId: string,
    id: string,
  ): Promise<CpqProductConfiguration> {
    requireUuid(id, 'id');
    const entity = await this.productRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!entity) throw new NotFoundException('Product configuration not found');
    return entity;
  }

  async updateProductConfiguration(
    orgId: string,
    id: string,
    dto: Partial<CreateProductConfigurationDto>,
    actorId?: string,
  ): Promise<CpqProductConfiguration> {
    const entity = await this.getProductConfiguration(orgId, id);
    const allowed: Array<keyof CreateProductConfigurationDto> = [
      'name',
      'description',
      'product_type',
      'base_price',
      'currency',
      'status',
      'tags',
      'attributes',
    ];
    for (const key of allowed) {
      if (dto[key] !== undefined) (entity as any)[key] = dto[key];
    }
    if (dto.base_price !== undefined) {
      entity.base_price = requireNumber(dto.base_price, 'base_price', {
        min: 0,
      }) as number;
    }
    const saved = await this.productRepo.save(entity) as unknown as CpqProductConfiguration;
    await this.emit(
      orgId,
      actorId,
      'product_configuration.update',
      'cpq_product_configuration',
      id,
    );
    return saved;
  }

  async deleteProductConfiguration(
    orgId: string,
    id: string,
    actorId?: string,
  ): Promise<void> {
    const entity = await this.getProductConfiguration(orgId, id);
    await this.productRepo.remove(entity);
    await this.emit(
      orgId,
      actorId,
      'product_configuration.delete',
      'cpq_product_configuration',
      id,
    );
  }

  async listProducts(orgId: string, search?: string, status?: string, page = 1, limit = 50) {
    const safePage = Math.max(1, Math.floor(Number(page) || 1));
    const safeLimit = Math.min(100, Math.max(1, Math.floor(Number(limit) || 50)));
    const query = this.productRepo.createQueryBuilder('product')
      .where('product.organization_id = :orgId', { orgId });
    if (status && status !== 'all') query.andWhere('product.status = :status', { status });
    if (search?.trim()) {
      query.andWhere('(LOWER(product.code) LIKE :search OR LOWER(product.name) LIKE :search)', {
        search: `%${search.trim().toLowerCase()}%`,
      });
    }
    const [items, total] = await query.orderBy('product.created_at', 'DESC')
      .skip((safePage - 1) * safeLimit).take(safeLimit).getManyAndCount();
    return { items, total, page: safePage, limit: safeLimit };
  }

  getProduct(orgId: string, id: string) {
    return this.getProductConfiguration(orgId, id);
  }

  createProduct(orgId: string, dto: CreateProductConfigurationDto, actorId?: string) {
    return this.createProductConfiguration(orgId, dto, actorId);
  }

  updateProduct(orgId: string, id: string, dto: Partial<CreateProductConfigurationDto>, actorId?: string) {
    return this.updateProductConfiguration(orgId, id, dto, actorId);
  }

  activateProduct(orgId: string, id: string, actorId?: string) {
    return this.updateProductConfiguration(orgId, id, { status: 'active' }, actorId);
  }

  archiveProduct(orgId: string, id: string, actorId?: string) {
    return this.updateProductConfiguration(orgId, id, { status: 'archived' }, actorId);
  }

  // ============================================================
  // Configuration Options
  // ============================================================

  async createConfigurationOption(
    orgId: string,
    dto: CreateConfigurationOptionDto,
    actorId?: string,
  ): Promise<CpqConfigurationOption> {
    requireFields(dto, [
      'product_id',
      'group_code',
      'group_name',
      'code',
      'name',
    ]);
    requireUuid(dto.product_id, 'product_id');
    const groupCode = requireString(dto.group_code, 'group_code', {
      min: 1,
      max: 80,
    });
    const groupName = requireString(dto.group_name, 'group_name', {
      min: 1,
      max: 200,
    });
    const code = requireString(dto.code, 'code', { min: 1, max: 80 });
    const name = requireString(dto.name, 'name', { min: 1, max: 200 });
    const priceAdj = requireNumber(dto.price_adjustment, 'price_adjustment', {
      min: 0,
    });

    const product = await this.productRepo.findOne({
      where: { id: dto.product_id, organization_id: orgId },
    });
    if (!product) throw new NotFoundException('Product configuration not found');

    const duplicate = await this.optionRepo.findOne({
      where: {
        organization_id: orgId,
        product_id: dto.product_id,
        group_code: groupCode,
        code,
      },
    });
    if (duplicate) {
      throw new ConflictException(
        `Option "${code}" already exists in group "${groupCode}"`,
      );
    }

    const entity = this.optionRepo.create({
      organization_id: orgId,
      product_id: dto.product_id,
      group_code: groupCode,
      group_name: groupName,
      code,
      name,
      description: dto.description ?? null,
      price_adjustment: priceAdj || 0,
      sort_order: dto.sort_order ?? 0,
      is_default: dto.is_default ?? false,
      is_active: dto.is_active ?? true,
      tags: dto.tags || [],
      attributes: dto.attributes || null,
    } as any);
    const saved = await this.optionRepo.save(entity) as unknown as CpqConfigurationOption;
    await this.emit(
      orgId,
      actorId,
      'configuration_option.create',
      'cpq_configuration_option',
      saved.id,
      { product_id: dto.product_id, group_code: groupCode, code },
    );
    return saved;
  }

  async listConfigurationOptions(
    orgId: string,
    productId: string,
  ): Promise<CpqConfigurationOption[]> {
    requireUuid(productId, 'product_id');
    await this.assertProductOwnership(orgId, productId);
    return this.optionRepo.find({
      where: { organization_id: orgId, product_id: productId },
      order: { group_code: 'ASC', sort_order: 'ASC', code: 'ASC' },
    });
  }

  async deleteConfigurationOption(
    orgId: string,
    id: string,
    actorId?: string,
  ): Promise<void> {
    requireUuid(id, 'id');
    const option = await this.optionRepo.findOne({ where: { id } });
    if (!option || option.organization_id !== orgId) {
      throw new NotFoundException('Configuration option not found');
    }
    await this.optionRepo.remove(option);
    await this.emit(
      orgId,
      actorId,
      'configuration_option.delete',
      'cpq_configuration_option',
      id,
    );
  }

  listOptions(orgId: string, productId: string) {
    return this.listConfigurationOptions(orgId, productId);
  }

  createOption(orgId: string, dto: CreateConfigurationOptionDto, actorId?: string) {
    return this.createConfigurationOption(orgId, dto, actorId);
  }

  async updateOption(orgId: string, id: string, dto: Partial<CreateConfigurationOptionDto>, actorId?: string): Promise<CpqConfigurationOption> {
    requireUuid(id, 'id');
    const option = await this.optionRepo.findOne({ where: { id, organization_id: orgId } });
    if (!option) throw new NotFoundException('Configuration option not found');
    const fields: Array<keyof CreateConfigurationOptionDto> = [
      'group_code', 'group_name', 'code', 'name', 'description', 'price_adjustment',
      'sort_order', 'is_default', 'is_active', 'tags', 'attributes',
    ];
    for (const field of fields) {
      if (dto[field] !== undefined) (option as any)[field] = dto[field];
    }
    if (dto.price_adjustment !== undefined) {
      option.price_adjustment = requireNumber(dto.price_adjustment, 'price_adjustment', { min: 0 }) as number;
    }
    const saved = await this.optionRepo.save(option);
    await this.emit(orgId, actorId, 'configuration_option.update', 'cpq_configuration_option', id);
    return saved;
  }

  deleteOption(orgId: string, id: string, actorId?: string) {
    return this.deleteConfigurationOption(orgId, id, actorId);
  }

  // ============================================================
  // Configuration Rules
  // ============================================================

  async createConfigurationRule(
    orgId: string,
    dto: CreateConfigurationRuleDto,
    actorId?: string,
  ): Promise<CpqConfigurationRule> {
    requireFields(dto, [
      'product_id',
      'rule_type',
      'name',
      'condition',
      'action',
    ]);
    requireUuid(dto.product_id, 'product_id');
    const ruleType = requireString(dto.rule_type, 'rule_type', {
      min: 1,
      max: 40,
    });
    if (!['compatibility', 'requirement', 'exclusion', 'substitution'].includes(ruleType)) {
      throw new BadRequestException(
        'rule_type must be one of: compatibility, requirement, exclusion, substitution',
      );
    }
    const name = requireString(dto.name, 'name', { min: 1, max: 200 });

    const product = await this.productRepo.findOne({
      where: { id: dto.product_id, organization_id: orgId },
    });
    if (!product) throw new NotFoundException('Product configuration not found');

    const entity = this.ruleRepo.create({
      organization_id: orgId,
      product_id: dto.product_id,
      rule_type: ruleType,
      name,
      description: dto.description ?? null,
      condition: dto.condition || {},
      action: dto.action || {},
      priority: dto.priority ?? 0,
      is_active: dto.is_active ?? true,
      status: dto.status || 'draft',
    } as any);
    const saved = await this.ruleRepo.save(entity) as unknown as CpqConfigurationRule;
    await this.emit(
      orgId,
      actorId,
      'configuration_rule.create',
      'cpq_configuration_rule',
      saved.id,
      { product_id: dto.product_id, rule_type: ruleType },
    );
    return saved;
  }

  async listConfigurationRules(
    orgId: string,
    productId: string,
  ): Promise<CpqConfigurationRule[]> {
    requireUuid(productId, 'product_id');
    await this.assertProductOwnership(orgId, productId);
    return this.ruleRepo.find({
      where: { organization_id: orgId, product_id: productId },
      order: { priority: 'DESC', created_at: 'ASC' },
    });
  }

  listRules(orgId: string, productId: string) {
    return this.listConfigurationRules(orgId, productId);
  }

  createRule(orgId: string, dto: CreateConfigurationRuleDto, actorId?: string) {
    return this.createConfigurationRule(orgId, dto, actorId);
  }

  async updateRule(orgId: string, id: string, dto: Partial<CreateConfigurationRuleDto>, actorId?: string): Promise<CpqConfigurationRule> {
    requireUuid(id, 'id');
    const rule = await this.ruleRepo.findOne({ where: { id, organization_id: orgId } });
    if (!rule) throw new NotFoundException('Configuration rule not found');
    const fields: Array<keyof CreateConfigurationRuleDto> = [
      'rule_type', 'name', 'description', 'condition', 'action', 'priority', 'is_active', 'status',
    ];
    for (const field of fields) {
      if (dto[field] !== undefined) (rule as any)[field] = dto[field];
    }
    const saved = await this.ruleRepo.save(rule);
    await this.emit(orgId, actorId, 'configuration_rule.update', 'cpq_configuration_rule', id);
    return saved;
  }

  async deleteRule(orgId: string, id: string, actorId?: string): Promise<void> {
    requireUuid(id, 'id');
    const rule = await this.ruleRepo.findOne({ where: { id, organization_id: orgId } });
    if (!rule) throw new NotFoundException('Configuration rule not found');
    await this.ruleRepo.remove(rule);
    await this.emit(orgId, actorId, 'configuration_rule.delete', 'cpq_configuration_rule', id);
  }

  // ============================================================
  // Pricing Rules
  // ============================================================

  async createPricingRule(
    orgId: string,
    dto: CreatePricingRuleDto,
    actorId?: string,
  ): Promise<CpqPricingRule> {
    requireFields(dto, ['code', 'name', 'rule_type', 'condition', 'adjustment']);
    const code = requireString(dto.code, 'code', { min: 1, max: 80 });
    const name = requireString(dto.name, 'name', { min: 1, max: 200 });
    const ruleType = requireString(dto.rule_type, 'rule_type', {
      min: 1,
      max: 60,
    });

    if (dto.product_id) {
      requireUuid(dto.product_id, 'product_id');
      const product = await this.productRepo.findOne({
        where: { id: dto.product_id, organization_id: orgId },
      });
      if (!product) throw new NotFoundException('Product configuration not found');
    }

    const existing = await this.pricingRuleRepo.findOne({
      where: { organization_id: orgId, code },
    });
    if (existing) {
      throw new ConflictException(
        `A pricing rule with code "${code}" already exists`,
      );
    }

    const entity = this.pricingRuleRepo.create({
      organization_id: orgId,
      product_id: dto.product_id || null,
      code,
      name,
      description: dto.description ?? null,
      rule_type: ruleType,
      condition: dto.condition || {},
      adjustment: dto.adjustment || {},
      priority: dto.priority ?? 0,
      effective_from: dto.effective_from || null,
      effective_to: dto.effective_to || null,
      currency: dto.currency || 'INR',
      is_active: dto.is_active ?? true,
      status: dto.status || 'draft',
    } as any);
    const saved = await this.pricingRuleRepo.save(entity) as unknown as CpqPricingRule;
    await this.emit(
      orgId,
      actorId,
      'pricing_rule.create',
      'cpq_pricing_rule',
      saved.id,
      { code },
    );
    return saved;
  }

  async listPricingRules(orgId: string, productId?: string): Promise<CpqPricingRule[]> {
    if (productId) {
      requireUuid(productId, 'product_id');
      await this.assertProductOwnership(orgId, productId);
    }
    return this.pricingRuleRepo.find({
      where: { organization_id: orgId, ...(productId ? { product_id: productId } : {}) },
      order: { priority: 'DESC', created_at: 'ASC' },
    });
  }

  async updatePricingRule(orgId: string, id: string, dto: Partial<CreatePricingRuleDto>, actorId?: string): Promise<CpqPricingRule> {
    requireUuid(id, 'id');
    const rule = await this.pricingRuleRepo.findOne({ where: { id, organization_id: orgId } });
    if (!rule) throw new NotFoundException('Pricing rule not found');
    if (dto.code && dto.code !== rule.code) {
      const duplicate = await this.pricingRuleRepo.findOne({ where: { organization_id: orgId, code: dto.code } });
      if (duplicate) throw new ConflictException(`A pricing rule with code "${dto.code}" already exists`);
    }
    if (dto.product_id) await this.assertProductOwnership(orgId, dto.product_id);
    const fields: Array<keyof CreatePricingRuleDto> = [
      'product_id', 'code', 'name', 'description', 'rule_type', 'condition', 'adjustment',
      'priority', 'effective_from', 'effective_to', 'currency', 'is_active', 'status',
    ];
    for (const field of fields) {
      if (dto[field] !== undefined) (rule as any)[field] = dto[field];
    }
    const saved = await this.pricingRuleRepo.save(rule);
    await this.emit(orgId, actorId, 'pricing_rule.update', 'cpq_pricing_rule', id);
    return saved;
  }

  async deletePricingRule(orgId: string, id: string, actorId?: string): Promise<void> {
    requireUuid(id, 'id');
    const rule = await this.pricingRuleRepo.findOne({ where: { id, organization_id: orgId } });
    if (!rule) throw new NotFoundException('Pricing rule not found');
    await this.pricingRuleRepo.remove(rule);
    await this.emit(orgId, actorId, 'pricing_rule.delete', 'cpq_pricing_rule', id);
  }

  // ============================================================
  // Configure (engine)
  // ============================================================

  async configure(
    orgId: string,
    dto: ConfigureRequest,
    actorId?: string,
  ): Promise<ConfigureResponse> {
    requireFields(dto, ['product_id', 'selections']);
    requireUuid(dto.product_id, 'product_id');

    const product = await this.productRepo.findOne({
      where: { id: dto.product_id, organization_id: orgId },
    });
    if (!product) throw new NotFoundException('Product configuration not found');

    const options = [] as Array<{
      code: string;
      price_adjustment: number;
    }>;
    const rules = [] as Array<{
      id: string;
      rule_type: string;
      name: string;
      condition: Record<string, any>;
      action: Record<string, any>;
      is_active: boolean;
    }>;

    const pricingRules = await this.listPricingRules(orgId);
    const price = computePrice(
      Number(product.base_price || 0),
      options,
      dto.selections,
      pricingRules,
      {},
    );

    return {
      selections: dto.selections,
      price: {
        subtotal: price.subtotal,
        adjustment_total: price.adjustment_total,
        line_total: price.line_total,
      },
      applied_rules: price.applied_rules,
      violations: [],
      fixes: [],
    };
  }

  // ============================================================
  // Quotes
  // ============================================================

  async createQuote(
    orgId: string,
    dto: CreateQuoteDto,
    actorId?: string,
  ): Promise<CpqQuote> {
    requireFields(dto, ['customer_id']);
    const customerId = requireString(dto.customer_id, 'customer_id', {
      min: 1,
      max: 80,
    });
    const currency = requireString(dto.currency, 'currency', {
      min: 1,
      max: 8,
    }) || 'INR';

    const quoteNumber = this.generateQuoteNumber(orgId);

    const entity = this.quoteRepo.create({
      organization_id: orgId,
      quote_number: quoteNumber,
      customer_id: customerId,
      customer_name: dto.customer_name ?? null,
      customer_email: dto.customer_email ?? null,
      product_configuration_id: dto.product_configuration_id || null,
      description: dto.description ?? null,
      status: 'draft',
      subtotal: 0,
      adjustment_total: 0,
      tax_total: 0,
      grand_total: 0,
      currency,
      valid_until: dto.valid_until ?? null,
      terms_conditions: dto.terms_conditions ?? null,
      metadata: dto.metadata || null,
    } as any);
    const saved = await this.quoteRepo.save(entity) as unknown as CpqQuote;
    await this.emit(
      orgId,
      actorId,
      'quote.create',
      'cpq_quote',
      saved.id,
      { quote_number: quoteNumber, customer_id: customerId },
    );
    return saved;
  }

  async listQuotes(orgId: string): Promise<CpqQuote[]> {
    return this.quoteRepo.find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
    });
  }

  async getQuote(orgId: string, id: string): Promise<CpqQuote> {
    requireUuid(id, 'id');
    const quote = await this.quoteRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!quote) throw new NotFoundException('Quote not found');
    return quote;
  }

  async addQuoteLine(
    orgId: string,
    quoteId: string,
    dto: AddQuoteLineDto,
    actorId?: string,
  ): Promise<CpqQuoteLine> {
    requireUuid(quoteId, 'quote_id');
    const quote = await this.getQuote(orgId, quoteId);
    if (quote.status !== 'draft') {
      throw new BadRequestException('Lines can only be added to a draft quote');
    }

    requireFields(dto, ['product_code', 'product_name', 'quantity']);
    const productCode = requireString(dto.product_code, 'product_code', {
      min: 1,
      max: 200,
    });
    const productName = requireString(dto.product_name, 'product_name', {
      min: 1,
      max: 400,
    });
    const quantity = requireNumber(dto.quantity, 'quantity', {
      min: 1,
      required: true,
    });
    const unit = requireString(dto.unit, 'unit', { min: 1, max: 40 }) || 'EA';
    const basePrice = requireNumber(dto.base_price, 'base_price', { min: 0 });
    const unitPrice = requireNumber(dto.unit_price, 'unit_price', { min: 0 });
    const adjustmentTotal = requireNumber(
      dto.adjustment_total,
      'adjustment_total',
      { min: 0 },
    );

    const lineTotal = round2(
      Number(unitPrice || 0) * Number(quantity) +
        Number(adjustmentTotal || 0),
    );

    const line = this.quoteLineRepo.create({
      organization_id: orgId,
      quote_id: quoteId,
      product_code: productCode,
      product_name: productName,
      quantity,
      unit,
      base_price: basePrice || 0,
      unit_price: unitPrice || 0,
      adjustment_total: adjustmentTotal || 0,
      line_total: lineTotal,
      selected_options: dto.selected_options || null,
      applied_rules: dto.applied_rules || null,
      attributes: dto.attributes || null,
    } as any);
    const saved = await this.quoteLineRepo.save(line) as unknown as CpqQuoteLine;
    await this.emit(
      orgId,
      actorId,
      'quote_line.create',
      'cpq_quote_line',
      saved.id,
      { quote_id: quoteId, product_code: productCode },
    );
    return saved;
  }

  async deleteQuoteLine(
    orgId: string,
    quoteId: string,
    lineId: string,
    actorId?: string,
  ): Promise<void> {
    requireUuid(quoteId, 'quote_id');
    requireUuid(lineId, 'line_id');
    const quote = await this.getQuote(orgId, quoteId);
    if (quote.status !== 'draft') {
      throw new BadRequestException(
        'Lines can only be removed from a draft quote',
      );
    }
    const line = await this.quoteLineRepo.findOne({
      where: { id: lineId, quote_id: quoteId },
    });
    if (!line) throw new NotFoundException('Quote line not found');
    await this.quoteLineRepo.remove(line);
    await this.emit(
      orgId,
      actorId,
      'quote_line.delete',
      'cpq_quote_line',
      lineId,
      { quote_id: quoteId },
    );
  }

  async submitQuote(
    orgId: string,
    id: string,
    actorId?: string,
  ): Promise<CpqQuote> {
    const quote = await this.getQuote(orgId, id);
    if (quote.status !== 'draft') {
      throw new BadRequestException('Only a draft quote can be submitted');
    }
    quote.status = 'submitted';
    const saved = await this.quoteRepo.save(quote);
    await this.emit(
      orgId,
      actorId,
      'quote.submit',
      'cpq_quote',
      id,
      { quote_number: quote.quote_number, grand_total: quote.grand_total },
    );
    return saved;
  }

  async requestApproval(
    orgId: string,
    id: string,
    approverRole: string,
    actorId?: string,
  ): Promise<CpqQuoteApproval> {
    const quote = await this.getQuote(orgId, id);
    if (quote.status !== 'submitted' && quote.status !== 'under_review') {
      throw new BadRequestException(
        'Only a submitted or under-review quote can be routed for approval',
      );
    }

    const last = await this.quoteApprovalRepo.findOne({
      where: { quote_id: quote.id },
      order: { step: 'DESC' },
    });
    const step = (last?.step || 0) + 1;

    const approval = this.quoteApprovalRepo.create({
      organization_id: orgId,
      quote_id: quote.id,
      step,
      approver_role: approverRole,
      status: 'pending',
      requested_at: new Date(),
    } as any) as unknown as CpqQuoteApproval;
    const saved = await this.quoteApprovalRepo.save(approval) as CpqQuoteApproval;

    quote.status = 'under_review';
    await this.quoteRepo.save(quote);
    await this.emit(
      orgId,
      actorId,
      'quote_approval.request',
      'cpq_quote_approval',
      saved.id,
      { quote_id: quote.id, step, approver_role: approverRole },
    );
    return saved;
  }

  async decideApproval(
    orgId: string,
    approvalId: string,
    dto: ApproveQuoteDto & { status: 'approved' | 'rejected' },
    actorId?: string,
  ): Promise<CpqQuoteApproval> {
    requireUuid(approvalId, 'approval_id');
    const approval = await this.quoteApprovalRepo.findOne({
      where: { id: approvalId, organization_id: orgId },
    });
    if (!approval) throw new NotFoundException('Approval not found');
    if (approval.status !== 'pending') {
      return approval;
    }

    const quote = await this.getQuote(orgId, approval.quote_id);
    approval.status = dto.status;
    approval.decided_at = new Date();
    approval.comment = dto.comment ?? null;
    await this.quoteApprovalRepo.save(approval);

    if (dto.status === 'approved') {
      const nextPending = await this.quoteApprovalRepo.findOne({
        where: { quote_id: quote.id, status: 'pending' },
      });
      if (!nextPending) {
        quote.status = 'approved';
        await this.quoteRepo.save(quote);
      }
    } else {
      quote.status = 'rejected';
      await this.quoteRepo.save(quote);
    }

    await this.emit(
      orgId,
      actorId,
      `quote_approval.${dto.status}`,
      'cpq_quote_approval',
      approval.id,
      { quote_id: quote.id, status: quote.status },
    );
    return approval;
  }

  async expireQuote(orgId: string, id: string, actorId?: string): Promise<CpqQuote> {
    const quote = await this.getQuote(orgId, id);
    if (quote.status === 'draft' || quote.status === 'submitted') {
      if (quote.valid_until && new Date(quote.valid_until) > new Date()) {
        throw new BadRequestException('Quote is still within its validity window');
      }
      quote.status = 'expired';
      await this.quoteRepo.save(quote);
    }
    return quote;
  }

  private generateQuoteNumber(orgId: string): string {
    const now = new Date();
    const stamp = now.toISOString().slice(0, 10).replace(/-/g, '');
    const rand = Math.floor(Math.random() * 9000) + 1000;
    return `CPQ-${stamp}-${rand}`;
  }

  private async assertProductOwnership(
    orgId: string,
    productId: string,
  ): Promise<CpqProductConfiguration> {
    const product = await this.productRepo.findOne({
      where: { id: productId, organization_id: orgId },
    });
    if (!product) throw new NotFoundException('Product configuration not found');
    return product;
  }
}
