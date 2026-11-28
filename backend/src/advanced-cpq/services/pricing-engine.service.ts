import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource, In } from 'typeorm';
import { PricingRule, PricingRuleType, PricingRuleScope, PricingOperator } from '../entities/pricing-rule.entity';
import { Quote } from '../entities/quote.entity';
import { QuoteLine } from '../entities/quote-line.entity';
import { CpqDiscount, DiscountStatus, DiscountScope } from '../entities/cpq-discount.entity';
import { ProductConfiguration } from '../entities/product-configuration.entity';

export interface PricingContext {
  organizationId: string;
  customerId: string;
  customerSegments?: string[];
  region?: string;
  channel?: string;
  currency?: string;
  exchangeRate?: number;
  date?: Date;
}

export interface LinePricingInput {
  productId?: string;
  productSku?: string;
  productName: string;
  productCategory?: string;
  quantity: number;
  unitOfMeasure: string;
  listPrice: number;
  costPrice?: number;
  configurationId?: string;
  configurationData?: Record<string, any>;
  existingDiscounts?: Array<{ type: string; value: number }>;
}

export interface PricingResult {
  unitPrice: number;
  netUnitPrice: number;
  discountAmount: number;
  discountPercentage: number;
  taxRate: number;
  taxAmount: number;
  lineSubtotal: number;
  lineTotal: number;
  marginAmount: number;
  marginPercentage: number;
  appliedRules: Array<{
    ruleId: string;
    ruleName: string;
    ruleType: string;
    discountApplied: number;
    discountType: string;
  }>;
  appliedDiscounts: Array<{
    discountId: string;
    discountCode: string;
    discountType: string;
    value: number;
    amount: number;
  }>;
  warnings: string[];
  errors: string[];
}

export interface QuotePricingResult {
  subtotal: number;
  totalDiscount: number;
  totalTax: number;
  totalShipping: number;
  totalAmount: number;
  totalMargin: number;
  totalMarginPercentage: number;
  lineResults: Map<string, PricingResult>;
  appliedRules: Array<{
    ruleId: string;
    ruleName: string;
    ruleType: string;
    linesAffected: number;
    totalDiscount: number;
  }>;
  appliedDiscounts: Array<{
    discountId: string;
    discountCode: string;
    totalAmount: number;
  }>;
}

@Injectable()
export class PricingEngineService {
  private readonly logger = new Logger(PricingEngineService.name);

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    @InjectRepository(PricingRule)
    private readonly pricingRuleRepo: Repository<PricingRule>,
    @InjectRepository(CpqDiscount)
    private readonly discountRepo: Repository<CpqDiscount>,
  ) {}

  async calculateLinePrice(
    input: LinePricingInput,
    context: PricingContext,
    quoteId?: string,
  ): Promise<PricingResult> {
    const result: PricingResult = {
      unitPrice: input.listPrice,
      netUnitPrice: input.listPrice,
      discountAmount: 0,
      discountPercentage: 0,
      taxRate: 0,
      taxAmount: 0,
      lineSubtotal: 0,
      lineTotal: 0,
      marginAmount: 0,
      marginPercentage: 0,
      appliedRules: [],
      appliedDiscounts: [],
      warnings: [],
      errors: [],
    };

    try {
      let currentPrice = input.listPrice;
      let totalDiscount = 0;

      // Apply pricing rules
      const rules = await this.getApplicablePricingRules(input, context);
      for (const rule of rules) {
        const ruleResult = await this.applyPricingRule(rule, currentPrice, input, context);
        if (ruleResult.discountApplied > 0) {
          currentPrice = ruleResult.newPrice;
          totalDiscount += ruleResult.discountApplied;
          result.appliedRules.push({
            ruleId: rule.id,
            ruleName: rule.name,
            ruleType: rule.type,
            discountApplied: ruleResult.discountApplied,
            discountType: ruleResult.discountType,
          });
        }
      }

      // Apply discounts
      const discounts = await this.getApplicableDiscounts(input, context, quoteId);
      for (const discount of discounts) {
        const discountResult = this.applyDiscount(discount, currentPrice, input.quantity);
        if (discountResult.amount > 0) {
          currentPrice = discountResult.newUnitPrice;
          totalDiscount += discountResult.amount;
          result.appliedDiscounts.push({
            discountId: discount.id,
            discountCode: discount.discount_code,
            discountType: discount.discount_type,
            value: discount.discount_percentage || discount.discount_amount || 0,
            amount: discountResult.amount,
          });
        }
      }

      result.unitPrice = input.listPrice;
      result.netUnitPrice = currentPrice;
      result.discountAmount = totalDiscount;
      result.discountPercentage = input.listPrice > 0 ? (totalDiscount / (input.listPrice * input.quantity)) * 100 : 0;

      // Calculate line totals
      result.lineSubtotal = currentPrice * input.quantity;
      result.taxAmount = result.lineSubtotal * (result.taxRate / 100);
      result.lineTotal = result.lineSubtotal + result.taxAmount;

      // Calculate margin
      if (input.costPrice) {
        result.marginAmount = (currentPrice - input.costPrice) * input.quantity;
        result.marginPercentage = currentPrice > 0 ? ((currentPrice - input.costPrice) / currentPrice) * 100 : 0;
      }

      return result;
    } catch (error) {
      this.logger.error(`Pricing calculation failed: ${error.message}`, error.stack);
      result.errors.push(`Pricing calculation failed: ${error.message}`);
      return result;
    }
  }

  async calculateQuotePrice(
    lines: LinePricingInput[],
    context: PricingContext,
    quoteId?: string,
  ): Promise<QuotePricingResult> {
    const result: QuotePricingResult = {
      subtotal: 0,
      totalDiscount: 0,
      totalTax: 0,
      totalShipping: 0,
      totalAmount: 0,
      totalMargin: 0,
      totalMarginPercentage: 0,
      lineResults: new Map(),
      appliedRules: [],
      appliedDiscounts: [],
    };

    const ruleUsage = new Map<string, { rule: any; linesAffected: number; totalDiscount: number }>();
    const discountUsage = new Map<string, { discount: any; totalAmount: number }>();

    for (const line of lines) {
      const lineResult = await this.calculateLinePrice(line, context, quoteId);
      result.lineResults.set(line.productId || line.productSku || `line_${Date.now()}`, lineResult);

      result.subtotal += lineResult.lineSubtotal;
      result.totalDiscount += lineResult.discountAmount * line.quantity;
      result.totalTax += lineResult.taxAmount;
      result.totalMargin += lineResult.marginAmount;

      // Aggregate rule usage
      for (const rule of lineResult.appliedRules) {
        const existing = ruleUsage.get(rule.ruleId) || { rule, linesAffected: 0, totalDiscount: 0 };
        existing.linesAffected++;
        existing.totalDiscount += rule.discountApplied * line.quantity;
        ruleUsage.set(rule.ruleId, existing);
      }

      // Aggregate discount usage
      for (const discount of lineResult.appliedDiscounts) {
        const existing = discountUsage.get(discount.discountId) || { discount, totalAmount: 0 };
        existing.totalAmount += discount.amount;
        discountUsage.set(discount.discountId, existing);
      }
    }

    result.appliedRules = Array.from(ruleUsage.values()).map((u) => ({
      ruleId: u.rule.ruleId,
      ruleName: u.rule.ruleName,
      ruleType: u.rule.ruleType,
      linesAffected: u.linesAffected,
      totalDiscount: u.totalDiscount,
    }));

    result.appliedDiscounts = Array.from(discountUsage.values()).map((u) => ({
      discountId: u.discount.discountId,
      discountCode: u.discount.discountCode,
      totalAmount: u.totalAmount,
    }));

    result.totalAmount = result.subtotal - result.totalDiscount + result.totalTax + result.totalShipping;
    result.totalMarginPercentage = result.subtotal > 0 ? (result.totalMargin / result.subtotal) * 100 : 0;

    return result;
  }

  async applyConfigurationPricing(
    configurationId: string,
    selectedAttributes: Record<string, any>,
    context: PricingContext,
  ): Promise<{ price: number; cost: number; priceBreakdown: any }> {
    const config = await this.ds.getRepository(ProductConfiguration).findOne({
      where: { id: configurationId },
    });

    if (!config) {
      throw new Error(`Configuration ${configurationId} not found`);
    }

    let price = config.base_price;
    let cost = config.base_cost;
    const priceBreakdown = { base: config.base_price, adjustments: [] };

    if (config.pricing_model.type === 'attribute_based' && config.pricing_model.attribute_rules) {
      for (const rule of config.pricing_model.attribute_rules) {
        const attrValue = selectedAttributes[rule.attribute_id];
        if (attrValue !== undefined && attrValue !== null && this.evaluateAttributeRuleCondition(attrValue, rule.condition)) {
          const adjustment = rule.price_adjustment_type === 'percentage'
            ? price * (rule.price_adjustment / 100)
            : rule.price_adjustment;
          price += adjustment;
          priceBreakdown.adjustments.push({
            attribute: rule.attribute_id,
            value: attrValue,
            adjustment,
            type: rule.price_adjustment_type,
          });
        }
      }
    } else if (config.pricing_model.type === 'formula' && config.pricing_model.formula) {
      // Evaluate formula with selected attributes
      const formulaPrice = this.evaluateFormula(config.pricing_model.formula, selectedAttributes);
      price = formulaPrice;
      priceBreakdown.adjustments.push({
        type: 'formula',
        formula: config.pricing_model.formula,
        result: formulaPrice,
      });
    } else if (config.pricing_model.type === 'lookup_table' && config.pricing_model.lookup_table) {
      for (const entry of config.pricing_model.lookup_table) {
        if (this.matchConditions(selectedAttributes, entry.conditions)) {
          price = entry.price;
          priceBreakdown.adjustments.push({
            type: 'lookup_table',
            matched_conditions: entry.conditions,
            price: entry.price,
          });
          break;
        }
      }
    }

    // Apply cost model similarly
    if (config.cost_model) {
      if (config.cost_model.type === 'attribute_based' && config.cost_model.attribute_rules) {
        for (const rule of config.cost_model.attribute_rules) {
          const attrValue = selectedAttributes[rule.attribute_id];
          if (attrValue !== undefined && attrValue !== null && this.evaluateAttributeRuleCondition(attrValue, rule.condition)) {
            const adjustment = rule.cost_adjustment_type === 'percentage'
              ? cost * (rule.cost_adjustment / 100)
              : rule.cost_adjustment;
            cost += adjustment;
          }
        }
      } else if (config.cost_model.type === 'formula' && config.cost_model.formula) {
        cost = this.evaluateFormula(config.cost_model.formula, selectedAttributes);
      }
    }

    return { price, cost, priceBreakdown };
  }

  private async getApplicablePricingRules(
    input: LinePricingInput,
    context: PricingContext,
  ): Promise<PricingRule[]> {
    const date = context.date || new Date();
    const query = this.pricingRuleRepo
      .createQueryBuilder('rule')
      .where('rule.organization_id = :orgId', { orgId: context.organizationId })
      .andWhere('rule.is_active = true')
      .andWhere('rule.valid_from <= :date', { date })
      .andWhere('(rule.valid_until IS NULL OR rule.valid_until >= :date)', { date })
      .orderBy('rule.priority', 'ASC');

    // Scope filtering
    const scopeConditions = [];
    scopeConditions.push(`rule.scope = '${PricingRuleScope.GLOBAL}'`);

    if (input.productCategory) {
      scopeConditions.push(`(rule.scope = '${PricingRuleScope.CATEGORY}' AND rule.scope_value = :category)`);
      query.setParameter('category', input.productCategory);
    }
    if (input.productId) {
      scopeConditions.push(`(rule.scope = '${PricingRuleScope.PRODUCT}' AND rule.scope_value = :productId)`);
      query.setParameter('productId', input.productId);
    }
    scopeConditions.push(`(rule.scope = '${PricingRuleScope.CUSTOMER}' AND rule.scope_value = :customerId)`);
    query.setParameter('customerId', context.customerId);

    if (context.customerSegments?.length) {
      for (const segment of context.customerSegments) {
        scopeConditions.push(`(rule.scope = '${PricingRuleScope.CUSTOMER_GROUP}' AND rule.scope_value = :segment${segment})`);
        query.setParameter(`segment${segment}`, segment);
      }
    }
    if (context.region) {
      scopeConditions.push(`(rule.scope = '${PricingRuleScope.REGION}' AND rule.scope_value = :region)`);
      query.setParameter('region', context.region);
    }
    if (context.channel) {
      scopeConditions.push(`(rule.scope = '${PricingRuleScope.CHANNEL}' AND rule.scope_value = :channel)`);
      query.setParameter('channel', context.channel);
    }

    query.andWhere(`(${scopeConditions.join(' OR ')})`);

    // Quantity conditions
    query.andWhere(`(rule.minimum_quantity IS NULL OR rule.minimum_quantity <= :quantity)`, { quantity: input.quantity });
    query.andWhere(`(rule.maximum_quantity IS NULL OR rule.maximum_quantity >= :quantity)`, { quantity: input.quantity });

    const rules = await query.getMany();

    // Filter by conditions
    return rules.filter((rule) => this.evaluateRuleConditions(rule, input, context));
  }

  private async getApplicableDiscounts(
    input: LinePricingInput,
    context: PricingContext,
    quoteId?: string,
  ): Promise<CpqDiscount[]> {
    const date = context.date || new Date();
    const query = this.discountRepo
      .createQueryBuilder('discount')
      .where('discount.organization_id = :orgId', { orgId: context.organizationId })
      .andWhere('discount.status IN (:...statuses)', {
        statuses: [DiscountStatus.ACTIVE, DiscountStatus.APPROVED],
      })
      .andWhere('discount.valid_from <= :date', { date })
      .andWhere('(discount.valid_until IS NULL OR discount.valid_until >= :date)', { date })
      .andWhere('(discount.usage_limit IS NULL OR discount.usage_count < discount.usage_limit)')
      .orderBy('discount.priority', 'ASC');

    // Scope filtering
    const scopeConditions = [];
    scopeConditions.push(`discount.scope = '${DiscountScope.GLOBAL}'`);

    scopeConditions.push(`(discount.scope = '${DiscountScope.CUSTOMER}' AND discount.scope_value = :customerId)`);
    query.setParameter('customerId', context.customerId);

    if (context.customerSegments?.length) {
      for (const segment of context.customerSegments) {
        scopeConditions.push(`(discount.scope = '${DiscountScope.CUSTOMER_GROUP}' AND discount.scope_value = :segment${segment})`);
        query.setParameter(`segment${segment}`, segment);
      }
    }
    if (input.productId) {
      scopeConditions.push(`(discount.scope = '${DiscountScope.PRODUCT}' AND discount.scope_value = :productId)`);
      query.setParameter('productId', input.productId);
    }
    if (input.productCategory) {
      scopeConditions.push(`(discount.scope = '${DiscountScope.PRODUCT_CATEGORY}' AND discount.scope_value = :category)`);
      query.setParameter('category', input.productCategory);
    }
    if (context.region) {
      scopeConditions.push(`(discount.scope = '${DiscountScope.REGION}' AND discount.scope_value = :region)`);
      query.setParameter('region', context.region);
    }
    if (context.channel) {
      scopeConditions.push(`(discount.scope = '${DiscountScope.CHANNEL}' AND discount.scope_value = :channel)`);
      query.setParameter('channel', context.channel);
    }

    query.andWhere(`(${scopeConditions.join(' OR ')})`);

    // Check stackable discounts
    const discounts = await query.getMany();

    // Filter by conditions
    return discounts.filter((discount) => {
      if (discount.minimum_order_value && input.listPrice * input.quantity < discount.minimum_order_value) {
        return false;
      }
      if (discount.product_categories?.length && input.productCategory && !discount.product_categories.includes(input.productCategory)) {
        return false;
      }
      if (discount.product_ids?.length && input.productId && !discount.product_ids.includes(input.productId)) {
        return false;
      }
      if (discount.excluded_product_ids?.length && input.productId && discount.excluded_product_ids.includes(input.productId)) {
        return false;
      }
      if (discount.applicable_days?.length) {
        const day = new Date().toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
        if (!discount.applicable_days.includes(day)) {
          return false;
        }
      }
      return true;
    });
  }

  private async applyPricingRule(
    rule: PricingRule,
    currentPrice: number,
    input: LinePricingInput,
    context: PricingContext,
  ): Promise<{ newPrice: number; discountApplied: number; discountType: string }> {
    let newPrice = currentPrice;
    let totalDiscount = 0;
    let discountType = 'percentage';

    for (const action of rule.actions) {
      switch (action.type) {
        case 'percentage_discount':
          const pctDiscount = currentPrice * (action.value / 100);
          newPrice -= pctDiscount;
          totalDiscount += pctDiscount;
          discountType = 'percentage';
          break;
        case 'fixed_discount':
          newPrice -= action.value;
          totalDiscount += action.value;
          discountType = 'fixed';
          break;
        case 'set_price':
          totalDiscount += currentPrice - action.value;
          newPrice = action.value;
          discountType = 'fixed';
          break;
        case 'markup':
          const markup = currentPrice * (action.value / 100);
          newPrice += markup;
          totalDiscount -= markup; // Negative discount
          discountType = 'markup';
          break;
        case 'margin':
          if (input.costPrice) {
            const targetPrice = input.costPrice / (1 - action.value / 100);
            totalDiscount += currentPrice - targetPrice;
            newPrice = targetPrice;
            discountType = 'margin';
          }
          break;
        case 'free_quantity':
          // Handled at quote level
          break;
      }
    }

    // Apply maximum limits
    if (rule.maximum_discount_percentage && totalDiscount > 0) {
      const maxDiscount = currentPrice * (rule.maximum_discount_percentage / 100);
      if (totalDiscount > maxDiscount) {
        totalDiscount = maxDiscount;
        newPrice = currentPrice - maxDiscount;
      }
    }
    if (rule.maximum_discount_amount && totalDiscount > rule.maximum_discount_amount) {
      totalDiscount = rule.maximum_discount_amount;
      newPrice = currentPrice - rule.maximum_discount_amount;
    }

    return { newPrice: Math.max(0, newPrice), discountApplied: totalDiscount, discountType };
  }

  private applyDiscount(
    discount: CpqDiscount,
    currentPrice: number,
    quantity: number,
  ): { newUnitPrice: number; amount: number } {
    let discountAmount = 0;
    let newUnitPrice = currentPrice;

    if (discount.discount_type === 'percentage' && discount.discount_percentage) {
      discountAmount = currentPrice * (discount.discount_percentage / 100) * quantity;
      newUnitPrice = currentPrice * (1 - discount.discount_percentage / 100);
    } else if (discount.discount_type === 'fixed' && discount.discount_amount) {
      discountAmount = Math.min(discount.discount_amount, currentPrice * quantity);
      newUnitPrice = Math.max(0, currentPrice - discount.discount_amount / quantity);
    }

    // Apply maximum limits
    if (discount.maximum_discount_amount && discountAmount > discount.maximum_discount_amount) {
      discountAmount = discount.maximum_discount_amount;
      newUnitPrice = Math.max(0, currentPrice - discount.maximum_discount_amount / quantity);
    }
    if (discount.maximum_discount_percentage && discount.discount_percentage > discount.maximum_discount_percentage) {
      discountAmount = currentPrice * (discount.maximum_discount_percentage / 100) * quantity;
      newUnitPrice = currentPrice * (1 - discount.maximum_discount_percentage / 100);
    }

    return { newUnitPrice, amount: discountAmount };
  }

  private evaluateRuleConditions(rule: PricingRule, input: LinePricingInput, context: PricingContext): boolean {
    if (!rule.conditions?.length) return true;

    for (const condition of rule.conditions) {
      let fieldValue: any;
      switch (condition.field) {
        case 'quantity':
          fieldValue = input.quantity;
          break;
        case 'list_price':
          fieldValue = input.listPrice;
          break;
        case 'product_category':
          fieldValue = input.productCategory;
          break;
        case 'customer_segment':
          fieldValue = context.customerSegments;
          break;
        case 'region':
          fieldValue = context.region;
          break;
        case 'channel':
          fieldValue = context.channel;
          break;
        default:
          continue;
      }

      if (!this.evaluateCondition(fieldValue, condition.operator, condition.value)) {
        return false;
      }
    }
    return true;
  }

  private evaluateCondition(value: any, operator: PricingOperator, expected: any): boolean {
    if (Array.isArray(value)) {
      return value.some((v) => this.evaluateSingleCondition(v, operator, expected));
    }
    return this.evaluateSingleCondition(value, operator, expected);
  }

  private evaluateAttributeRuleCondition(value: any, condition: string): boolean {
    const expression = /^\s*value\s*(===|==|!==|!=|>=|<=|>|<|contains)\s*(.*?)\s*$/i.exec(condition);
    if (!expression) return String(value) === condition.trim();

    const [, operator, token] = expression;
    let expected: any = token.trim();
    if (expected.startsWith('"') && expected.endsWith('"')) {
      try {
        expected = JSON.parse(expected);
      } catch {
        return false;
      }
    } else if (expected.startsWith("'") && expected.endsWith("'")) {
      expected = expected.slice(1, -1).replace(/\\'/g, "'");
    } else if (expected === 'true' || expected === 'false') {
      expected = expected === 'true';
    } else if (expected === 'null') {
      expected = null;
    } else if (expected !== '' && Number.isFinite(Number(expected))) {
      expected = Number(expected);
    }

    switch (operator.toLowerCase()) {
      case '===':
      case '==':
        return value === expected;
      case '!==':
      case '!=':
        return value !== expected;
      case '>':
        return Number(value) > Number(expected);
      case '>=':
        return Number(value) >= Number(expected);
      case '<':
        return Number(value) < Number(expected);
      case '<=':
        return Number(value) <= Number(expected);
      case 'contains':
        return Array.isArray(value)
          ? value.includes(expected)
          : String(value).includes(String(expected));
      default:
        return false;
    }
  }

  private evaluateSingleCondition(value: any, operator: PricingOperator, expected: any): boolean {
    switch (operator) {
      case PricingOperator.EQUALS:
        return value === expected;
      case PricingOperator.NOT_EQUALS:
        return value !== expected;
      case PricingOperator.GREATER_THAN:
        return Number(value) > Number(expected);
      case PricingOperator.GREATER_THAN_OR_EQUAL:
        return Number(value) >= Number(expected);
      case PricingOperator.LESS_THAN:
        return Number(value) < Number(expected);
      case PricingOperator.LESS_THAN_OR_EQUAL:
        return Number(value) <= Number(expected);
      case PricingOperator.IN:
        return Array.isArray(expected) && expected.includes(value);
      case PricingOperator.NOT_IN:
        return Array.isArray(expected) && !expected.includes(value);
      case PricingOperator.CONTAINS:
        return String(value).includes(String(expected));
      case PricingOperator.BETWEEN:
        return Array.isArray(expected) && expected.length === 2 && Number(value) >= Number(expected[0]) && Number(value) <= Number(expected[1]);
      default:
        return false;
    }
  }

  private matchConditions(attributes: Record<string, any>, conditions: Record<string, any>): boolean {
    for (const [key, expectedValue] of Object.entries(conditions)) {
      const actualValue = attributes[key];
      if (Array.isArray(expectedValue)) {
        if (!expectedValue.includes(actualValue)) return false;
      } else if (actualValue !== expectedValue) {
        return false;
      }
    }
    return true;
  }

  private evaluateFormula(formula: string, variables: Record<string, any>): number {
    // Simple formula evaluator - in production use a proper expression parser
    try {
      const sanitized = formula.replace(/[^0-9+\-*/().\s\w]/g, '');
      let result = sanitized;
      for (const [key, value] of Object.entries(variables)) {
        result = result.replace(new RegExp(`\\b${key}\\b`, 'g'), String(value));
      }
      return new Function(`return ${result}`)();
    } catch {
      return 0;
    }
  }

  async createPricingRule(data: Partial<PricingRule>): Promise<PricingRule> {
    const rule = this.pricingRuleRepo.create(data);
    return this.pricingRuleRepo.save(rule);
  }

  async updatePricingRule(id: string, data: Partial<PricingRule>): Promise<PricingRule | null> {
    await this.pricingRuleRepo.update(id, data);
    return this.pricingRuleRepo.findOne({ where: { id } });
  }

  async getPricingRules(organizationId: string, filters?: { type?: string; isActive?: boolean }): Promise<PricingRule[]> {
    const query = this.pricingRuleRepo.createQueryBuilder('rule').where('rule.organization_id = :orgId', { orgId: organizationId });
    if (filters?.type) query.andWhere('rule.type = :type', { type: filters.type });
    if (filters?.isActive !== undefined) query.andWhere('rule.is_active = :isActive', { isActive: filters.isActive });
    return query.orderBy('rule.priority', 'ASC').getMany();
  }

  async createDiscount(data: Partial<CpqDiscount>): Promise<CpqDiscount> {
    const discount = this.discountRepo.create(data);
    return this.discountRepo.save(discount);
  }

  async updateDiscount(id: string, data: Partial<CpqDiscount>): Promise<CpqDiscount | null> {
    await this.discountRepo.update(id, data);
    return this.discountRepo.findOne({ where: { id } });
  }

  async getDiscounts(organizationId: string, filters?: { type?: string; status?: string }): Promise<CpqDiscount[]> {
    const query = this.discountRepo.createQueryBuilder('discount').where('discount.organization_id = :orgId', { orgId: organizationId });
    if (filters?.type) query.andWhere('discount.type = :type', { type: filters.type });
    if (filters?.status) query.andWhere('discount.status = :status', { status: filters.status });
    return query.orderBy('discount.priority', 'ASC').getMany();
  }

  async validateConfiguration(configurationId: string, selectedAttributes: Record<string, any>): Promise<{ valid: boolean; errors: string[]; warnings: string[] }> {
    const config = await this.ds.getRepository(ProductConfiguration).findOne({
      where: { id: configurationId },
      relations: ['rules'],
    });

    if (!config) {
      return { valid: false, errors: ['Configuration not found'], warnings: [] };
    }

    const errors: string[] = [];
    const warnings: string[] = [];

    // Check required attributes
    for (const attr of config.configuration_schema.attributes) {
      if (attr.required && (selectedAttributes[attr.id] === undefined || selectedAttributes[attr.id] === '')) {
        errors.push(`Required attribute '${attr.label}' is missing`);
      }
      // Validate attribute value
      if (selectedAttributes[attr.id] !== undefined && attr.validation) {
        const val = selectedAttributes[attr.id];
        if (attr.validation.min !== undefined && Number(val) < attr.validation.min) {
          errors.push(`Attribute '${attr.label}' must be at least ${attr.validation.min}`);
        }
        if (attr.validation.max !== undefined && Number(val) > attr.validation.max) {
          errors.push(`Attribute '${attr.label}' must be at most ${attr.validation.max}`);
        }
        if (attr.validation.pattern && !new RegExp(attr.validation.pattern).test(String(val))) {
          errors.push(`Attribute '${attr.label}' has invalid format`);
        }
      }
    }

    // Evaluate compatibility rules
    for (const rule of config.compatibility_rules || []) {
      const sourceVal = selectedAttributes[rule.source_attribute];
      if (rule.source_values.includes(sourceVal)) {
        const targetVal = selectedAttributes[rule.target_attribute];
        const isViolation = rule.type === 'require' && !rule.target_values.includes(targetVal);
        const isExclusion = rule.type === 'exclude' && rule.target_values.includes(targetVal);
        const isLimit = rule.type === 'limit' && rule.target_values.includes(targetVal);

        if (isViolation || isExclusion || isLimit) {
          const message = rule.message || `Configuration rule violated for ${rule.source_attribute} (${rule.type})`;
          if (rule.severity === 'error') {
            errors.push(message);
          } else {
            warnings.push(message);
          }
        }
      }
    }

    // Evaluate configuration rules
    for (const rule of config.rules || []) {
      if (!rule.is_active) continue;
      const sourceVal = selectedAttributes[rule.source_attribute];
      if (rule.source_values.includes(sourceVal) || rule.applies_to_all_values) {
        if (rule.action.type === 'message' && rule.action.parameters.severity === 'error') {
          errors.push(rule.action.message || `Rule violated: ${rule.name}`);
        } else if (rule.action.type === 'message') {
          warnings.push(rule.action.message || `Rule triggered: ${rule.name}`);
        }
      }
    }

    return { valid: errors.length === 0, errors, warnings };
  }
}
