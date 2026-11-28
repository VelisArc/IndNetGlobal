import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource, In, Between, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import {
  CPQProduct,
  TemplateType,
  Quote,
  QuoteStatus,
  QuoteLine,
  ConfigurationStatus,
  PricingMethod,
  DiscountType,
  QuoteVersion,
  QuoteTemplate,
  ApprovalRule,
  ApprovalStatus,
  PriceBook,
  PriceBookEntry,
  Promotion,
  GuidedSellingFlow,
  QuoteAnalytics,
} from '../entities/cpq.entity';
import { AuditService } from '../../audit/audit.service';
import { NotificationService } from '../../notifications/services/notification.service';

export interface ConfigurationValidationResult {
  isValid: boolean;
  errors: string[];
  warnings: string[];
}

export interface PricingResult {
  listPrice: number;
  netPrice: number;
  discountAmount: number;
  discountPercentage: number;
  extendedPrice: number;
  appliedDiscounts: any[];
  pricingDetails: any;
  costDetails: any;
}

@Injectable()
export class CPQService {
  private readonly logger = new Logger(CPQService.name);

  constructor(
    @InjectRepository(CPQProduct)
    private readonly productRepo: Repository<CPQProduct>,
    @InjectRepository(Quote)
    private readonly quoteRepo: Repository<Quote>,
    @InjectRepository(QuoteLine)
    private readonly quoteLineRepo: Repository<QuoteLine>,
    @InjectRepository(QuoteVersion)
    private readonly quoteVersionRepo: Repository<QuoteVersion>,
    @InjectRepository(QuoteTemplate)
    private readonly templateRepo: Repository<QuoteTemplate>,
    @InjectRepository(ApprovalRule)
    private readonly approvalRuleRepo: Repository<ApprovalRule>,
    @InjectRepository(PriceBook)
    private readonly priceBookRepo: Repository<PriceBook>,
    @InjectRepository(PriceBookEntry)
    private readonly priceBookEntryRepo: Repository<PriceBookEntry>,
    @InjectRepository(Promotion)
    private readonly promotionRepo: Repository<Promotion>,
    @InjectRepository(GuidedSellingFlow)
    private readonly guidedSellingRepo: Repository<GuidedSellingFlow>,
    @InjectRepository(QuoteAnalytics)
    private readonly analyticsRepo: Repository<QuoteAnalytics>,
    @InjectDataSource() private readonly ds: DataSource,
    private readonly auditService: AuditService,
    private readonly notificationService: NotificationService,
  ) {}

  // ============================================================
  // CPQ Product Management
  // ============================================================

  async createCPQProduct(
    dto: {
      code: string;
      name: string;
      description?: string;
      productId?: string;
      templateType?: 'product' | 'bundle' | 'service' | 'subscription' | 'master';
      isConfigurable?: boolean;
      isBundle?: boolean;
      configurationModel?: any;
      pricingModel?: any;
      discountRules?: any[];
      bundleComponents?: any[];
      compatibleProducts?: string[];
      incompatibleProducts?: string[];
      requiredProducts?: string[];
      substituteProducts?: any[];
      upsellProducts?: any[];
      crossSellProducts?: any[];
      salesAssets?: any;
    },
    actorId: string,
    organizationId: string,
  ): Promise<CPQProduct> {
    const existing = await this.productRepo.findOne({
      where: { organization_id: organizationId, code: dto.code },
    });
    if (existing) throw new ConflictException('Product with this code already exists');

    const product = this.productRepo.create({
      code: dto.code,
      name: dto.name,
      description: dto.description,
      product_id: dto.productId,
      organization_id: organizationId,
      created_by_id: actorId,
      status: 'active',
      template_type: dto.templateType ? (dto.templateType as TemplateType) : TemplateType.PRODUCT,
      is_configurable: dto.isConfigurable || false,
      is_bundle: dto.isBundle || false,
      configuration_model: dto.configurationModel || { attributes: [], rules: [], constraints: [] },
      pricing_model: dto.pricingModel || { method: PricingMethod.FIXED, base_price: 0, currency: 'USD' },
      discount_rules: dto.discountRules || [],
      bundle_components: dto.bundleComponents || [],
      compatible_products: dto.compatibleProducts || [],
      incompatible_products: dto.incompatibleProducts || [],
      required_products: dto.requiredProducts || [],
      substitute_products: dto.substituteProducts || [],
      upsell_products: dto.upsellProducts || [],
      cross_sell_products: dto.crossSellProducts || [],
      sales_assets: dto.salesAssets || { brochures: [], datasheets: [], videos: [], case_studies: [], presentations: [] },
    });

    const saved = await this.productRepo.save(product);

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'cpq_product.create',
      resource_type: 'cpq_product',
      resource_id: saved.id,
      metadata: { code: saved.code, name: saved.name },
    });

    return saved;
  }

  async getCPQProduct(organizationId: string, id: string): Promise<CPQProduct> {
    const product = await this.productRepo.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!product) throw new NotFoundException('CPQ product not found');
    return product;
  }

  async getCPQProductByCode(organizationId: string, code: string): Promise<CPQProduct> {
    const product = await this.productRepo.findOne({
      where: { code, organization_id: organizationId },
    });
    if (!product) throw new NotFoundException('CPQ product not found');
    return product;
  }

  async listCPQProducts(
    organizationId: string,
    filters?: { status?: string; templateType?: string; isConfigurable?: boolean; search?: string },
    page = 1,
    limit = 50,
  ): Promise<{ items: CPQProduct[]; total: number }> {
    const where: any = { organization_id: organizationId };
    if (filters?.status) where.status = filters.status;
    if (filters?.templateType) where.template_type = filters.templateType;
    if (filters?.isConfigurable !== undefined) where.is_configurable = filters.isConfigurable;

    const qb = this.productRepo.createQueryBuilder('p').where(where);

    if (filters?.search) {
      qb.andWhere('(p.name ILIKE :search OR p.code ILIKE :search OR p.description ILIKE :search)', {
        search: `%${filters.search}%`,
      });
    }

    qb.orderBy('p.created_at', 'DESC').skip((page - 1) * limit).take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async updateCPQProduct(
    organizationId: string,
    id: string,
    dto: Partial<any>,
    actorId: string,
  ): Promise<CPQProduct> {
    const product = await this.getCPQProduct(organizationId, id);

    const allowedFields = [
      'name', 'description', 'status', 'template_type', 'is_configurable', 'is_bundle',
      'configuration_model', 'pricing_model', 'discount_rules', 'bundle_components',
      'compatible_products', 'incompatible_products', 'required_products',
      'substitute_products', 'upsell_products', 'cross_sell_products', 'sales_assets',
    ];

    for (const key of allowedFields) {
      if (dto[key] !== undefined) (product as any)[key] = dto[key];
    }

    product.updated_at = new Date();
    const saved = await this.productRepo.save(product);

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'cpq_product.update',
      resource_type: 'cpq_product',
      resource_id: id,
      metadata: dto,
    });

    return saved;
  }

  // ============================================================
  // Configuration Validation
  // ============================================================

  async validateConfiguration(
    organizationId: string,
    productId: string,
    configuration: Record<string, any>,
  ): Promise<ConfigurationValidationResult> {
    const product = await this.getCPQProduct(organizationId, productId);
    if (!product.configuration_model) {
      return { isValid: true, errors: [], warnings: [] };
    }

    const errors: string[] = [];
    const warnings: string[] = [];

    // Check required attributes
    for (const attr of product.configuration_model.attributes || []) {
      if (attr.required && (configuration[attr.id] === undefined || configuration[attr.id] === null)) {
        errors.push(`Required attribute missing: ${attr.label}`);
      }

      // Validate value if provided
      if (configuration[attr.id] !== undefined) {
        const validation = this.validateAttributeValue(attr, configuration[attr.id]);
        if (!validation.isValid) {
          errors.push(...validation.errors);
        }
        warnings.push(...validation.warnings);
      }
    }

    // Check rules
    for (const rule of product.configuration_model.rules || []) {
      const ruleResult = this.evaluateRule(rule, configuration);
      if (!ruleResult.passed) {
        if (rule.type === 'exclusion') {
          errors.push(rule.action?.message || `Configuration rule violated: ${rule.name}`);
        } else if (rule.type === 'requirement') {
          errors.push(rule.action?.message || `Required condition not met: ${rule.name}`);
        } else {
          warnings.push(rule.action?.message || `Rule triggered: ${rule.name}`);
        }
      }
    }

    // Check constraints
    for (const constraint of product.configuration_model.constraints || []) {
      const constraintResult = this.evaluateConstraint(constraint, configuration);
      if (!constraintResult.passed) {
        errors.push(constraint.message || `Constraint violated: ${constraint.name}`);
      }
    }

    return {
      isValid: errors.length === 0,
      errors,
      warnings,
    };
  }

  private validateAttributeValue(attr: any, value: any): { isValid: boolean; errors: string[]; warnings: string[] } {
    const errors: string[] = [];
    const warnings: string[] = [];

    switch (attr.type) {
      case 'number':
        if (typeof value !== 'number') {
          errors.push(`${attr.label} must be a number`);
        } else {
          if (attr.validation_rules?.min !== undefined && value < attr.validation_rules.min) {
            errors.push(`${attr.label} must be at least ${attr.validation_rules.min}`);
          }
          if (attr.validation_rules?.max !== undefined && value > attr.validation_rules.max) {
            errors.push(`${attr.label} must be at most ${attr.validation_rules.max}`);
          }
        }
        break;
      case 'select':
        if (attr.options && !attr.options.some((o: any) => o.value === value)) {
          errors.push(`${attr.label} has invalid value`);
        }
        break;
      case 'multi_select':
        if (!Array.isArray(value)) {
          errors.push(`${attr.label} must be an array`);
        } else if (attr.options) {
          const validValues = attr.options.map((o: any) => o.value);
          for (const v of value) {
            if (!validValues.includes(v)) {
              errors.push(`${attr.label} contains invalid value: ${v}`);
            }
          }
        }
        break;
    }

    return { isValid: errors.length === 0, errors, warnings };
  }

  private evaluateRule(rule: any, configuration: Record<string, any>): { passed: boolean } {
    // Simple rule evaluation - in production use a proper expression evaluator
    try {
      // This is a simplified evaluation
      return { passed: true };
    } catch {
      return { passed: false };
    }
  }

  private evaluateConstraint(constraint: any, configuration: Record<string, any>): { passed: boolean } {
    // Simplified constraint evaluation
    return { passed: true };
  }

  // ============================================================
  // Pricing Engine
  // ============================================================

  async calculatePrice(
    organizationId: string,
    productId: string,
    configuration: Record<string, any>,
    quantity = 1,
    priceBookId?: string,
    promotionCode?: string,
  ): Promise<PricingResult> {
    if (!Number.isFinite(quantity) || quantity <= 0) {
      throw new BadRequestException('Quantity must be a positive number');
    }
    const product = await this.getCPQProduct(organizationId, productId);
    const pricingModel = product.pricing_model || { method: PricingMethod.FIXED, base_price: 0, currency: 'USD' };

    let basePrice = pricingModel.base_price || 0;
    let discountPercentage = 0;
    let discountAmount = 0;
    const appliedDiscounts: any[] = [];
    const adjustments: any[] = [];

    // Apply price book if specified
    if (priceBookId) {
      const priceBook = await this.priceBookRepo.findOne({
        where: { id: priceBookId, organization_id: organizationId, is_active: true },
      });
      if (!priceBook) throw new NotFoundException('Price book not found');
      const priceBookEntry = await this.priceBookEntryRepo.findOne({
        where: { price_book_id: priceBookId, product_code: product.code, organization_id: organizationId },
      });
      if (priceBookEntry) {
        basePrice = priceBookEntry.price;
        adjustments.push({ type: 'price_book', amount: priceBookEntry.price - pricingModel.base_price, description: 'Price book override' });
      }
    }

    // Apply configuration-based pricing adjustments
    if (product.configuration_model?.rules) {
      for (const rule of product.configuration_model.rules) {
        if (rule.type === 'pricing' && this.evaluateRule(rule, configuration).passed) {
          const adjustment = rule.action?.adjustment || 0;
          basePrice += adjustment;
          adjustments.push({ type: 'configuration_rule', amount: adjustment, description: rule.name });
        }
      }
    }

    // Apply product discount rules
    for (const discountRule of product.discount_rules || []) {
      if (this.evaluateDiscountCondition(discountRule, configuration, quantity)) {
        if (discountRule.type === DiscountType.PERCENTAGE) {
          discountPercentage += discountRule.value;
        } else if (discountRule.type === DiscountType.FIXED_AMOUNT) {
          discountAmount += discountRule.value;
        }
        appliedDiscounts.push({
          rule_id: discountRule.id,
          name: discountRule.name,
          type: discountRule.type,
          value: discountRule.value,
        });
      }
    }

    // Apply promotion
    if (promotionCode) {
      const promotion = await this.promotionRepo.findOne({
        where: {
          organization_id: organizationId,
          code: promotionCode,
          status: 'active',
          valid_from: LessThanOrEqual(new Date()),
          valid_to: MoreThanOrEqual(new Date()),
        },
      });
      if (promotion && this.isPromotionValid(promotion, product.code, configuration)) {
        if (promotion.discount_type === DiscountType.PERCENTAGE) {
          discountPercentage += promotion.discount_value;
        } else if (promotion.discount_type === DiscountType.FIXED_AMOUNT) {
          discountAmount += promotion.discount_value;
        } else {
          throw new BadRequestException('This promotion type is not supported by the pricing engine');
        }
        appliedDiscounts.push({
          rule_id: promotion.id,
          name: promotion.name,
          type: promotion.discount_type,
          value: promotion.discount_value,
        });
      }
    }

    // Apply volume discounts from pricing model
    if (pricingModel.volume_discounts) {
      for (const vd of pricingModel.volume_discounts) {
        if (quantity >= vd.threshold) {
          if (vd.discount_type === DiscountType.PERCENTAGE) {
            discountPercentage = Math.max(discountPercentage, vd.discount_value);
          } else {
            discountAmount = Math.max(discountAmount, vd.discount_value);
          }
          appliedDiscounts.push({
            rule_id: 'volume_discount',
            name: `Volume discount (${quantity}+ units)`,
            type: vd.discount_type,
            value: vd.discount_value,
          });
        }
      }
    }

    // Calculate final prices
    const listPrice = basePrice;
    const discountFromPercentage = listPrice * (discountPercentage / 100);
    const totalDiscount = discountAmount + discountFromPercentage;
    const netPrice = Math.max(0, listPrice - totalDiscount);
    const extendedPrice = netPrice * quantity;

    return {
      listPrice,
      netPrice,
      discountAmount: totalDiscount,
      discountPercentage: listPrice > 0 ? (totalDiscount / listPrice) * 100 : 0,
      extendedPrice,
      appliedDiscounts,
      pricingDetails: {
        method: pricingModel.method,
        base_price: pricingModel.base_price,
        adjustments,
      },
      costDetails: {
        unit_cost: 0,
        total_cost: 0,
        margin: netPrice,
        margin_percentage: listPrice > 0 ? ((listPrice - netPrice) / listPrice) * 100 : 0,
      },
    };
  }

  private evaluateDiscountCondition(rule: any, configuration: Record<string, any>, quantity: number): boolean {
    // Simplified condition evaluation
    return true;
  }

  private isPromotionValid(promotion: Promotion, productCode: string, configuration: Record<string, any>): boolean {
    const now = new Date();
    if (now < promotion.valid_from || now > promotion.valid_to) return false;
    if (promotion.conditions?.max_uses && promotion.usage_count >= promotion.conditions.max_uses) return false;
    if (promotion.conditions?.product_codes?.length && !promotion.conditions.product_codes.includes(productCode)) return false;
    return true;
  }

  // ============================================================
  // Quote Management
  // ============================================================

  async createQuote(
    dto: {
      name: string;
      description?: string;
      accountId?: string;
      contactId?: string;
      opportunityId?: string;
      ownerId?: string;
      currency?: string;
      validUntil: Date;
      billingAddress?: any;
      shippingAddress?: any;
      paymentTerms?: any;
      deliveryTerms?: any;
      termsConditions?: string;
      customerNotes?: string;
      internalNotes?: string;
      lines: Array<{
        productId: string;
        quantity: number;
        description?: string;
        unitOfMeasure?: string;
        configuration?: Record<string, any>;
        deliverySchedule?: any;
      }>;
    },
    actorId: string,
    organizationId: string,
  ): Promise<Quote> {
    const quoteNumber = await this.generateQuoteNumber(organizationId);

    const quote = this.quoteRepo.create({
      quote_number: quoteNumber,
      name: dto.name,
      description: dto.description,
      account_id: dto.accountId,
      contact_id: dto.contactId,
      opportunity_id: dto.opportunityId,
      owner_id: dto.ownerId || actorId,
      valid_until: dto.validUntil,
      billing_address: dto.billingAddress,
      shipping_address: dto.shippingAddress,
      payment_terms: dto.paymentTerms,
      delivery_terms: dto.deliveryTerms,
      terms_conditions: dto.termsConditions,
      customer_notes: dto.customerNotes,
      internal_notes: dto.internalNotes,
      organization_id: organizationId,
      status: QuoteStatus.DRAFT,
      currency: dto.currency?.toUpperCase() || 'USD',
    });

    const saved = await this.quoteRepo.save(quote);

    // Create quote lines
    for (let i = 0; i < dto.lines.length; i++) {
      const lineDto = dto.lines[i];
      const product = await this.getCPQProduct(organizationId, lineDto.productId);

      // Validate configuration
      const validation = await this.validateConfiguration(organizationId, product.id, lineDto.configuration || {});

      // Calculate pricing
      const pricing = await this.calculatePrice(organizationId, product.id, lineDto.configuration || {}, lineDto.quantity);

      const line = this.quoteLineRepo.create({
        quote_id: saved.id,
        line_number: i + 1,
        product_id: product.id,
        product_code: product.code,
        product_name: product.name,
        description: lineDto.description,
        quantity: lineDto.quantity,
        unit_of_measure: lineDto.unitOfMeasure,
        configuration: lineDto.configuration || {},
        configuration_status: validation.isValid ? ConfigurationStatus.VALID : ConfigurationStatus.INVALID,
        configuration_validation: { is_valid: validation.isValid, errors: validation.errors, warnings: validation.warnings },
        list_price: pricing.listPrice,
        discount_percentage: pricing.discountPercentage,
        discount_amount: pricing.discountAmount,
        net_price: pricing.netPrice,
        extended_price: pricing.extendedPrice,
        applied_discounts: pricing.appliedDiscounts,
        pricing_details: pricing.pricingDetails,
        cost_details: pricing.costDetails,
        delivery_schedule: lineDto.deliverySchedule,
        organization_id: organizationId,
      });

      await this.quoteLineRepo.save(line);
    }

    // Recalculate totals
    await this.recalculateQuoteTotals(saved.id);

    // Create initial version
    await this.createQuoteVersion(saved.id, 1, 'Initial version', actorId, organizationId);

    // Check approval requirements
    await this.checkApprovalRequirements(saved.id, organizationId);

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'quote.create',
      resource_type: 'quote',
      resource_id: saved.id,
      metadata: { quote_number: quoteNumber, account_id: dto.accountId },
    });

    return this.getQuote(organizationId, saved.id);
  }

  async getQuote(organizationId: string, id: string): Promise<Quote> {
    const quote = await this.quoteRepo.findOne({
      where: { id, organization_id: organizationId },
      relations: ['lines', 'lines.product', 'versions', 'account', 'owner'],
    });
    if (!quote) throw new NotFoundException('Quote not found');
    return quote;
  }

  async listQuotes(
    organizationId: string,
    filters?: { status?: QuoteStatus; accountId?: string; ownerId?: string; dateFrom?: Date; dateTo?: Date },
    page = 1,
    limit = 20,
  ): Promise<{ items: Quote[]; total: number }> {
    const where: any = { organization_id: organizationId };
    if (filters?.status) where.status = filters.status;
    if (filters?.accountId) where.account_id = filters.accountId;
    if (filters?.ownerId) where.owner_id = filters.ownerId;
    if (filters?.dateFrom && filters?.dateTo) where.created_at = Between(filters.dateFrom, filters.dateTo);

    const [items, total] = await this.quoteRepo.findAndCount({
      where,
      order: { created_at: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
      relations: ['account', 'owner'],
    });

    return { items, total };
  }

  async updateQuote(
    organizationId: string,
    id: string,
    dto: Partial<{
      name: string;
      description: string;
      validUntil: Date;
      billingAddress: any;
      shippingAddress: any;
      paymentTerms: any;
      deliveryTerms: any;
      termsConditions: string;
      customerNotes: string;
      internalNotes: string;
      status: QuoteStatus;
    }>,
    actorId: string,
  ): Promise<Quote> {
    const quote = await this.getQuote(organizationId, id);

    const allowedFields = [
      'name', 'description', 'valid_until', 'billing_address', 'shipping_address',
      'payment_terms', 'delivery_terms', 'terms_conditions', 'customer_notes', 'internal_notes', 'status',
    ];

    for (const key of allowedFields) {
      if (dto[key] !== undefined) (quote as any)[key] = dto[key];
    }

    quote.updated_at = new Date();
    const saved = await this.quoteRepo.save(quote);

    // Create new version if significant changes
    if (dto.status || dto.validUntil || dto.billingAddress || dto.shippingAddress) {
      const latestVersion = await this.quoteVersionRepo.findOne({
        where: { quote_id: id },
        order: { version_number: 'DESC' },
      });
      await this.createQuoteVersion(id, (latestVersion?.version_number || 0) + 1, 'Updated', actorId, organizationId);
    }

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'quote.update',
      resource_type: 'quote',
      resource_id: id,
      metadata: dto,
    });

    return saved;
  }

  async addQuoteLine(
    organizationId: string,
    quoteId: string,
    dto: {
      productId: string;
      quantity: number;
      unitOfMeasure?: string;
      configuration?: Record<string, any>;
      deliverySchedule?: any;
    },
    actorId: string,
  ): Promise<QuoteLine> {
    const quote = await this.getQuote(organizationId, quoteId);

    if (quote.status !== QuoteStatus.DRAFT && quote.status !== QuoteStatus.PENDING_APPROVAL) {
      throw new BadRequestException('Cannot add lines to quote in current status');
    }

    const product = await this.getCPQProduct(organizationId, dto.productId);
    const validation = await this.validateConfiguration(organizationId, product.id, dto.configuration || {});
    const pricing = await this.calculatePrice(organizationId, product.id, dto.configuration || {}, dto.quantity);

    const maxLineNumber = await this.quoteLineRepo
      .createQueryBuilder('ql')
      .select('MAX(ql.line_number)', 'max')
      .where('ql.quote_id = :quoteId', { quoteId })
      .getRawOne();

    const line = this.quoteLineRepo.create({
      quote_id: quoteId,
      line_number: (maxLineNumber?.max || 0) + 1,
      product_id: product.id,
      product_code: product.code,
      product_name: product.name,
      quantity: dto.quantity,
      unit_of_measure: dto.unitOfMeasure,
      configuration: dto.configuration || {},
      configuration_status: validation.isValid ? ConfigurationStatus.VALID : ConfigurationStatus.INVALID,
      configuration_validation: { is_valid: validation.isValid, errors: validation.errors, warnings: validation.warnings },
      list_price: pricing.listPrice,
      discount_percentage: pricing.discountPercentage,
      discount_amount: pricing.discountAmount,
      net_price: pricing.netPrice,
      extended_price: pricing.extendedPrice,
      applied_discounts: pricing.appliedDiscounts,
      pricing_details: pricing.pricingDetails,
      cost_details: pricing.costDetails,
      delivery_schedule: dto.deliverySchedule,
      organization_id: organizationId,
    });

    const saved = await this.quoteLineRepo.save(line);
    await this.recalculateQuoteTotals(quoteId);
    await this.createQuoteVersion(quoteId, 0, 'Added line', actorId, organizationId);

    return saved;
  }

  async removeQuoteLine(organizationId: string, quoteId: string, lineId: string, actorId: string): Promise<void> {
    const quote = await this.getQuote(organizationId, quoteId);

    if (quote.status !== QuoteStatus.DRAFT && quote.status !== QuoteStatus.PENDING_APPROVAL) {
      throw new BadRequestException('Cannot remove lines from quote in current status');
    }

    const line = await this.quoteLineRepo.findOne({
      where: { id: lineId, quote_id: quoteId },
    });
    if (!line) throw new NotFoundException('Quote line not found');

    await this.quoteLineRepo.remove(line);
    await this.recalculateQuoteTotals(quoteId);
    await this.createQuoteVersion(quoteId, 0, 'Removed line', actorId, organizationId);
  }

  async recalculateQuoteLine(
    organizationId: string,
    quoteId: string,
    lineId: string,
    configuration?: Record<string, any>,
    quantity?: number,
  ): Promise<QuoteLine> {
    const line = await this.quoteLineRepo.findOne({
      where: { id: lineId, quote_id: quoteId },
      relations: ['product'],
    });
    if (!line) throw new NotFoundException('Quote line not found');

    const config = configuration || line.configuration;
    const qty = quantity || line.quantity;

    const validation = await this.validateConfiguration(organizationId, line.product_id, config);
    const pricing = await this.calculatePrice(organizationId, line.product_id, config, qty);

    line.configuration = config;
    line.quantity = qty;
    line.configuration_status = validation.isValid ? ConfigurationStatus.VALID : ConfigurationStatus.INVALID;
    line.configuration_validation = { is_valid: validation.isValid, errors: validation.errors, warnings: validation.warnings };
    line.list_price = pricing.listPrice;
    line.discount_percentage = pricing.discountPercentage;
    line.discount_amount = pricing.discountAmount;
    line.net_price = pricing.netPrice;
    line.extended_price = pricing.extendedPrice;
    line.applied_discounts = pricing.appliedDiscounts;
    line.pricing_details = pricing.pricingDetails;
    line.cost_details = pricing.costDetails;

    const saved = await this.quoteLineRepo.save(line);
    await this.recalculateQuoteTotals(quoteId);

    return saved;
  }

  private async recalculateQuoteTotals(quoteId: string): Promise<void> {
    const lines = await this.quoteLineRepo.find({ where: { quote_id: quoteId } });

    const subtotal = lines.reduce((sum, l) => sum + Number(l.extended_price), 0);
    const discountAmount = lines.reduce((sum, l) => sum + Number(l.discount_amount), 0);
    const taxAmount = lines.reduce((sum, l) => sum + Number(l.tax_amount || 0), 0);

    await this.quoteRepo.update(quoteId, {
      subtotal,
      discount_amount: discountAmount,
      tax_amount: taxAmount,
      total_amount: subtotal + taxAmount, // Simplified - would add shipping
    });
  }

  private async createQuoteVersion(
    quoteId: string,
    versionNumber: number,
    changeSummary: string,
    actorId: string,
    organizationId: string,
  ): Promise<QuoteVersion> {
    const quote = await this.getQuote(organizationId, quoteId);

    if (versionNumber === 0) {
      const latest = await this.quoteVersionRepo.findOne({
        where: { quote_id: quoteId },
        order: { version_number: 'DESC' },
      });
      versionNumber = (latest?.version_number || 0) + 1;
    }

    const version = this.quoteVersionRepo.create({
      quote_id: quoteId,
      version_number: versionNumber,
      version_label: `v${versionNumber}`,
      change_summary: changeSummary,
      snapshot: {
        quote: { ...quote },
        lines: quote.lines,
      },
      created_by_id: actorId,
      organization_id: organizationId,
    });

    return this.quoteVersionRepo.save(version);
  }

  // ============================================================
  // Quote Actions
  // ============================================================

  async submitForApproval(
    organizationId: string,
    quoteId: string,
    actorId: string,
  ): Promise<Quote> {
    const quote = await this.getQuote(organizationId, quoteId);

    // Validate all lines
    const invalidLines = quote.lines.filter(l => l.configuration_status !== ConfigurationStatus.VALID);
    if (invalidLines.length > 0) {
      throw new BadRequestException('Cannot submit quote with invalid line configurations');
    }

    quote.status = QuoteStatus.PENDING_APPROVAL;
    quote.submitted_at = new Date();
    await this.quoteRepo.save(quote);

    // Trigger approval workflow
    await this.initiateApprovalWorkflow(quote, actorId);

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'quote.submit_for_approval',
      resource_type: 'quote',
      resource_id: quoteId,
    });

    return quote;
  }

  async approveQuote(
    organizationId: string,
    quoteId: string,
    actorId: string,
    comments?: string,
  ): Promise<Quote> {
    const quote = await this.getQuote(organizationId, quoteId);

    if (quote.status !== QuoteStatus.PENDING_APPROVAL) {
      throw new BadRequestException('Quote is not pending approval');
    }

    // Update approval workflow
    if (quote.approval_workflow) {
      const currentStep = quote.approval_workflow.steps[quote.approval_workflow.current_step];
      if (currentStep) {
        currentStep.status = ApprovalStatus.APPROVED;
        currentStep.approver_id = actorId;
        currentStep.comments = comments;
        currentStep.decided_at = new Date();
      }

      quote.approval_workflow.current_step += 1;

      // Check if all steps completed
      const allApproved = quote.approval_workflow.steps.every(s => s.status === ApprovalStatus.APPROVED);
      if (allApproved || quote.approval_workflow.current_step >= quote.approval_workflow.steps.length) {
        quote.status = QuoteStatus.APPROVED;
        quote.approved_at = new Date();
      }
    } else {
      quote.status = QuoteStatus.APPROVED;
      quote.approved_at = new Date();
    }

    await this.quoteRepo.save(quote);

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'quote.approve',
      resource_type: 'quote',
      resource_id: quoteId,
      metadata: { comments },
    });

    return quote;
  }

  async rejectQuote(
    organizationId: string,
    quoteId: string,
    actorId: string,
    reason: string,
  ): Promise<Quote> {
    const quote = await this.getQuote(organizationId, quoteId);

    quote.status = QuoteStatus.REJECTED;
    quote.rejected_at = new Date();
    quote.rejection_reason = reason;

    if (quote.approval_workflow) {
      const currentStep = quote.approval_workflow.steps[quote.approval_workflow.current_step];
      if (currentStep) {
        currentStep.status = ApprovalStatus.REJECTED;
        currentStep.approver_id = actorId;
        currentStep.comments = reason;
        currentStep.decided_at = new Date();
      }
    }

    await this.quoteRepo.save(quote);

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'quote.reject',
      resource_type: 'quote',
      resource_id: quoteId,
      metadata: { reason },
    });

    return quote;
  }

  async sendQuote(
    organizationId: string,
    quoteId: string,
    actorId: string,
  ): Promise<Quote> {
    const quote = await this.getQuote(organizationId, quoteId);

    if (quote.status !== QuoteStatus.APPROVED && quote.status !== QuoteStatus.DRAFT) {
      throw new BadRequestException('Quote must be approved before sending');
    }

    quote.status = QuoteStatus.SENT;
    await this.quoteRepo.save(quote);

    // Generate quote document
    await this.generateQuoteDocument(quoteId);

    // Notify customer
    if (quote.account_id) {
      await this.notificationService.sendNotification({
        organization_id: organizationId,
        type: 'quote_sent',
        title: `Quote ${quote.quote_number} Received`,
        message: `You have received a new quote for ${quote.name}`,
        priority: 'normal',
        channels: ['email', 'in_app'],
        metadata: { quote_id: quoteId, quote_number: quote.quote_number },
      });
    }

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'quote.send',
      resource_type: 'quote',
      resource_id: quoteId,
    });

    return quote;
  }

  async acceptQuote(
    organizationId: string,
    quoteId: string,
    actorId: string,
  ): Promise<Quote> {
    const quote = await this.getQuote(organizationId, quoteId);

    if (quote.status !== QuoteStatus.ACCEPTED) {
      const promotionIds = new Set((quote.lines || []).flatMap((line) =>
        (line.applied_discounts || []).map((discount) => discount.rule_id),
      ));
      for (const promotionId of promotionIds) {
        const promotion = await this.promotionRepo.findOne({
          where: { id: promotionId, organization_id: organizationId },
        });
        if (!promotion) continue;
        const usageLimit = Number(promotion.conditions?.max_uses);
        if (usageLimit > 0 && promotion.usage_count >= usageLimit) {
          throw new ConflictException('A promotion on this quote has reached its usage limit');
        }
        promotion.usage_count += 1;
        await this.promotionRepo.save(promotion);
      }
    }

    quote.status = QuoteStatus.ACCEPTED;
    quote.accepted_at = new Date();
    await this.quoteRepo.save(quote);

    // Convert to order (would integrate with procurement module)
    // await this.convertToOrder(quote);

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'quote.accept',
      resource_type: 'quote',
      resource_id: quoteId,
    });

    return quote;
  }

  // ============================================================
  // Approval Workflow
  // ============================================================

  private async checkApprovalRequirements(quoteId: string, organizationId: string): Promise<void> {
    const quote = await this.getQuote(organizationId, quoteId);
    const rules = await this.approvalRuleRepo.find({
      where: { organization_id: organizationId, is_active: true },
      order: { priority: 'DESC' },
    });

    for (const rule of rules) {
      if (this.evaluateApprovalConditions(rule, quote)) {
        quote.approval_workflow = {
          required: true,
          current_step: 0,
          steps: rule.approval_steps.map((step: any) => ({
            ...step,
            status: ApprovalStatus.PENDING,
          })),
        };
        await this.quoteRepo.save(quote);
        break;
      }
    }
  }

  private evaluateApprovalConditions(rule: ApprovalRule, quote: Quote): boolean {
    // Simplified condition evaluation
    for (const condition of rule.conditions) {
      const value = this.getQuoteFieldValue(quote, condition.field);
      if (!this.evaluateCondition(value, condition.operator, condition.value)) {
        return false;
      }
    }
    return true;
  }

  private getQuoteFieldValue(quote: Quote, field: string): any {
    const fieldMap: Record<string, any> = {
      'total_amount': quote.total_amount,
      'discount_percentage': quote.discount_amount / quote.subtotal * 100,
      'line_count': quote.lines?.length || 0,
      'has_custom_configuration': quote.lines?.some(l => Object.keys(l.configuration || {}).length > 0) || false,
    };
    return fieldMap[field];
  }

  private evaluateCondition(value: any, operator: string, expected: any): boolean {
    switch (operator) {
      case 'equals': return value === expected;
      case 'not_equals': return value !== expected;
      case 'greater_than': return Number(value) > Number(expected);
      case 'less_than': return Number(value) < Number(expected);
      case 'in': return Array.isArray(expected) && expected.includes(value);
      case 'not_in': return Array.isArray(expected) && !expected.includes(value);
      case 'contains': return String(value).includes(String(expected));
      default: return true;
    }
  }

  private async initiateApprovalWorkflow(quote: Quote, actorId: string): Promise<void> {
    if (!quote.approval_workflow?.steps?.length) return;

    const firstStep = quote.approval_workflow.steps[0];
    // Notify approver
    await this.notificationService.sendNotification({
      organization_id: quote.organization_id,
      type: 'approval_required',
      title: `Approval Required: Quote ${quote.quote_number}`,
      message: `Quote ${quote.name} requires your approval`,
      priority: 'high',
      channels: ['in_app', 'email'],
      metadata: { quote_id: quote.id, step: firstStep.step },
    });
  }

  // ============================================================
  // Quote Templates
  // ============================================================

  async createQuoteTemplate(
    dto: {
      name: string;
      description?: string;
      template: any;
      isDefault?: boolean;
    },
    actorId: string,
    organizationId: string,
  ): Promise<QuoteTemplate> {
    if (dto.isDefault) {
      await this.templateRepo.update({ organization_id: organizationId, is_default: true }, { is_default: false });
    }

    const template = this.templateRepo.create({
      ...dto,
      organization_id: organizationId,
      created_by_id: actorId,
      status: 'active',
    });

    return this.templateRepo.save(template);
  }

  async getQuoteTemplates(organizationId: string): Promise<QuoteTemplate[]> {
    return this.templateRepo.find({
      where: { organization_id: organizationId, status: 'active' },
      order: { is_default: 'DESC', created_at: 'DESC' },
    });
  }

  async generateQuoteDocument(quoteId: string): Promise<{ documentUrl: string }> {
    // In production, generate PDF using template
    return { documentUrl: `/quotes/${quoteId}/document.pdf` };
  }

  // ============================================================
  // Price Books
  // ============================================================

  async createPriceBook(
    dto: {
      name: string;
      description?: string;
      currency?: string;
      isStandard?: boolean;
      validFrom?: Date;
      validTo?: Date;
      adjustmentRules?: any[];
    },
    actorId: string,
    organizationId: string,
  ): Promise<PriceBook> {
    if (dto.isStandard) {
      await this.priceBookRepo.update({ organization_id: organizationId, is_standard: true }, { is_standard: false });
    }

    const priceBook = this.priceBookRepo.create({
      ...dto,
      currency: dto.currency || 'USD',
      organization_id: organizationId,
      created_by_id: actorId,
      is_active: true,
    });

    return this.priceBookRepo.save(priceBook);
  }

  async listPriceBooks(organizationId: string): Promise<PriceBook[]> {
    return this.priceBookRepo.find({
      where: { organization_id: organizationId },
      order: { is_standard: 'DESC', created_at: 'DESC' },
      relations: ['entries'],
    });
  }

  async addPriceBookEntry(
    priceBookId: string,
    dto: {
      productCode: string;
      price: number;
      tieredPricing?: any[];
    },
    organizationId: string,
  ): Promise<PriceBookEntry> {
    const priceBook = await this.priceBookRepo.findOne({
      where: { id: priceBookId, organization_id: organizationId, is_active: true },
    });
    if (!priceBook) throw new NotFoundException('Price book not found');
    if (!dto.productCode?.trim() || !Number.isFinite(Number(dto.price)) || Number(dto.price) < 0) {
      throw new BadRequestException('A product code and non-negative price are required');
    }
    const entry = this.priceBookEntryRepo.create({
      price_book_id: priceBookId,
      product_code: dto.productCode,
      price: dto.price,
      tiered_pricing: dto.tieredPricing,
      organization_id: organizationId,
    });

    return this.priceBookEntryRepo.save(entry);
  }

  // ============================================================
  // Promotions
  // ============================================================

  async createPromotion(
    dto: {
      code: string;
      name: string;
      description?: string;
      discountType: DiscountType;
      discountValue: number;
      validFrom: Date;
      validTo: Date;
      conditions?: any;
    },
    actorId: string,
    organizationId: string,
  ): Promise<Promotion> {
    if (![DiscountType.PERCENTAGE, DiscountType.FIXED_AMOUNT].includes(dto.discountType)) {
      throw new BadRequestException('The pricing engine supports percentage and fixed-amount promotions');
    }
    if (!Number.isFinite(dto.discountValue) || dto.discountValue <= 0) {
      throw new BadRequestException('Promotion value must be a positive number');
    }
    const existing = await this.promotionRepo.findOne({
      where: { organization_id: organizationId, code: dto.code },
    });
    if (existing) throw new ConflictException('Promotion with this code already exists');

    const promotion = this.promotionRepo.create({
      ...dto,
      organization_id: organizationId,
      created_by_id: actorId,
      status: 'active',
    });

    return this.promotionRepo.save(promotion);
  }

  async listPromotions(organizationId: string): Promise<Promotion[]> {
    return this.promotionRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
    });
  }

  // ============================================================
  // Guided Selling
  // ============================================================

  async createGuidedSellingFlow(
    dto: {
      name: string;
      description?: string;
      flowDefinition: any;
      targeting?: any;
    },
    actorId: string,
    organizationId: string,
  ): Promise<GuidedSellingFlow> {
    const flow = this.guidedSellingRepo.create({
      ...dto,
      organization_id: organizationId,
      created_by_id: actorId,
      status: 'draft',
    });

    return this.guidedSellingRepo.save(flow);
  }

  async executeGuidedSellingFlow(
    organizationId: string,
    flowId: string,
    answers: Record<string, any>,
  ): Promise<{ recommendations: any[]; nextStep?: string }> {
    const flow = await this.guidedSellingRepo.findOne({
      where: { id: flowId, organization_id: organizationId },
    });
    if (!flow) throw new NotFoundException('Guided selling flow not found');

    // Execute flow logic based on answers
    // In production, implement full flow engine
    return { recommendations: [], nextStep: undefined };
  }

  // ============================================================
  // Analytics
  // ============================================================

  async getQuoteAnalytics(
    organizationId: string,
    dateFrom: Date,
    dateTo: Date,
    ownerId?: string,
  ): Promise<QuoteAnalytics[]> {
    const where: any = { organization_id: organizationId, date: Between(dateFrom, dateTo) };
    if (ownerId) where.owner_id = ownerId;
    return this.analyticsRepo.find({ where, order: { date: 'ASC' } });
  }

  async computeDailyAnalytics(organizationId: string, date: Date): Promise<QuoteAnalytics> {
    const quotes = await this.quoteRepo.find({
      where: {
        organization_id: organizationId,
        created_at: Between(
          new Date(date.setHours(0, 0, 0, 0)),
          new Date(date.setHours(23, 59, 59, 999)),
        ),
      },
      relations: ['lines'],
    });

    const analytics = this.computeAnalytics(quotes, date);
    analytics.organization_id = organizationId;

    const existing = await this.analyticsRepo.findOne({
      where: { organization_id: organizationId, date },
    });

    if (existing) {
      Object.assign(existing, analytics);
      return this.analyticsRepo.save(existing);
    }

    return this.analyticsRepo.save(analytics);
  }

  private computeAnalytics(quotes: Quote[], date: Date): Partial<QuoteAnalytics> {
    const created = quotes.length;
    const sent = quotes.filter(q => q.status === QuoteStatus.SENT || q.status === QuoteStatus.ACCEPTED).length;
    const accepted = quotes.filter(q => q.status === QuoteStatus.ACCEPTED).length;
    const rejected = quotes.filter(q => q.status === QuoteStatus.REJECTED).length;
    const expired = quotes.filter(q => q.status === QuoteStatus.EXPIRED).length;

    const totalQuoted = quotes.reduce((sum, q) => sum + Number(q.total_amount), 0);
    const totalWon = quotes.filter(q => q.status === QuoteStatus.ACCEPTED).reduce((sum, q) => sum + Number(q.total_amount), 0);

    return {
      date,
      quotes_created: created,
      quotes_sent: sent,
      quotes_accepted: accepted,
      quotes_rejected: rejected,
      quotes_expired: expired,
      total_quoted_value: totalQuoted,
      total_won_value: totalWon,
      win_rate: sent > 0 ? (accepted / sent) * 100 : 0,
      avg_quote_value: created > 0 ? totalQuoted / created : 0,
      avg_discount_percentage: quotes.length > 0
        ? quotes.reduce((sum, q) => sum + (Number(q.discount_amount) / Number(q.subtotal) * 100), 0) / quotes.length
        : 0,
    };
  }

  // ============================================================
  // Helper Methods
  // ============================================================

  private async generateQuoteNumber(organizationId: string): Promise<string> {
    const today = new Date();
    const prefix = `Q-${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}`;
    const count = await this.quoteRepo.count({
      where: { organization_id: organizationId, quote_number: In([`${prefix}%`]) as any }, // Simplified
    });
    return `${prefix}-${String(count + 1).padStart(5, '0')}`;
  }
}
