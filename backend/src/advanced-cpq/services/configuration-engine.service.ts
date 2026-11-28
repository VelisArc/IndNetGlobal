import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { ProductConfiguration, ConfigurationStatus, ConfigurationType } from '../entities/product-configuration.entity';
import { ConfigurationRule, ConfigurationRuleType } from '../entities/configuration-rule.entity';
import { Product } from '../../catalog/entities/product.entity';

export interface ConfigurationInput {
  organizationId: string;
  productId: string;
  selectedAttributes: Record<string, any>;
  quantity?: number;
  targetPrice?: number;
  targetMargin?: number;
}

export interface ConfigurationResult {
  configurationId: string;
  productId: string;
  productName: string;
  selectedAttributes: Record<string, any>;
  resolvedAttributes: Record<string, any>;
  price: number;
  cost: number;
  margin: number;
  marginPercentage: number;
  isValid: boolean;
  validationErrors: string[];
  validationWarnings: string[];
  priceBreakdown: any;
  compatibleProducts: string[];
  recommendedOptions: Array<{ attributeId: string; value: any; reason: string }>;
  configurationSummary: string;
}

export interface ConfigurationValidationResult {
  valid: boolean;
  errors: Array<{ attributeId: string; message: string; severity: 'error' | 'warning' }>;
  warnings: Array<{ attributeId: string; message: string }>;
  missingRequired: string[];
  incompatibleSelections: Array<{ source: string; target: string; message: string }>;
}

@Injectable()
export class ConfigurationEngineService {
  private readonly logger = new Logger(ConfigurationEngineService.name);

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    @InjectRepository(ProductConfiguration)
    private readonly configRepo: Repository<ProductConfiguration>,
    @InjectRepository(ConfigurationRule)
    private readonly ruleRepo: Repository<ConfigurationRule>,
  ) {}

  async getConfiguration(productId: string, organizationId: string): Promise<ProductConfiguration | null> {
    return this.configRepo.findOne({
      where: {
        product_id: productId,
        organization_id: organizationId,
        is_active: true,
        status: ConfigurationStatus.ACTIVE,
      },
      relations: ['rules'],
      order: { version: 'DESC' },
    });
  }

  async getConfigurationById(configurationId: string, organizationId: string): Promise<ProductConfiguration | null> {
    return this.configRepo.findOne({
      where: { id: configurationId, organization_id: organizationId },
      relations: ['rules', 'product'],
    });
  }

  async validateConfiguration(
    configurationId: string,
    organizationId: string,
    selectedAttributes: Record<string, any>,
  ): Promise<ConfigurationValidationResult> {
    const config = await this.getConfigurationById(configurationId, organizationId);
    if (!config) {
      return {
        valid: false,
        errors: [{ attributeId: '', message: 'Configuration not found', severity: 'error' }],
        warnings: [],
        missingRequired: [],
        incompatibleSelections: [],
      };
    }

    return this.performValidation(config, selectedAttributes);
  }

  async configureProduct(input: ConfigurationInput): Promise<ConfigurationResult> {
    const config = await this.getConfiguration(input.productId, input.organizationId);
    if (!config) {
      throw new NotFoundException(`No active configuration found for product ${input.productId}`);
    }

    // Start with default values
    const resolvedAttributes = { ...config.default_values, ...input.selectedAttributes };

    // Apply configuration rules to resolve dependencies
    const resolved = await this.resolveDependencies(config, resolvedAttributes);

    // Validate
    const validation = await this.validateConfiguration(config.id, input.organizationId, resolved);

    // Calculate price
    const pricing = await this.calculatePrice(config, resolved);

    // Get compatible products
    const compatibleProducts = await this.findCompatibleProducts(config, resolved);

    // Get recommendations
    const recommendedOptions = await this.getRecommendations(config, resolved);

    // Generate summary
    const summary = this.generateSummary(config, resolved);

    return {
      configurationId: config.id,
      productId: config.product_id,
      productName: config.product?.name || config.name,
      selectedAttributes: input.selectedAttributes,
      resolvedAttributes: resolved,
      price: pricing.price,
      cost: pricing.cost,
      margin: pricing.price - pricing.cost,
      marginPercentage: pricing.price > 0 ? ((pricing.price - pricing.cost) / pricing.price) * 100 : 0,
      isValid: validation.valid,
      validationErrors: validation.errors.map((e) => e.message),
      validationWarnings: validation.warnings.map((w) => w.message),
      priceBreakdown: pricing.priceBreakdown,
      compatibleProducts,
      recommendedOptions,
      configurationSummary: summary,
    };
  }

  async optimizeConfiguration(
    configurationId: string,
    organizationId: string,
    objectives: {
      targetPrice?: number;
      targetMargin?: number;
      targetCost?: number;
      prioritizeAttributes?: string[];
    },
    currentAttributes: Record<string, any>,
  ): Promise<{ optimizedAttributes: Record<string, any>; price: number; cost: number; margin: number }> {
    const config = await this.getConfigurationById(configurationId, organizationId);
    if (!config) {
      throw new NotFoundException(`Configuration ${configurationId} not found`);
    }

    // Get all configurable attributes with their price/cost impact
    const attributeImpacts = this.calculateAttributeImpacts(config);

    // Simple optimization - try to meet target price/margin
    let optimized = { ...currentAttributes };
    let currentPrice = (await this.calculatePrice(config, optimized)).price;
    let currentCost = (await this.calculatePrice(config, optimized)).cost;

    // If target price specified, adjust attributes
    if (objectives.targetPrice && currentPrice > objectives.targetPrice) {
      // Sort attributes by price impact (descending) and try to reduce
      const sortedAttrs = attributeImpacts
        .filter((a) => a.priceImpact > 0 && !objectives.prioritizeAttributes?.includes(a.attributeId))
        .sort((a, b) => b.priceImpact - a.priceImpact);

      for (const attr of sortedAttrs) {
        if (currentPrice <= objectives.targetPrice) break;
        // Try cheaper option
        const cheaperOption = this.findCheaperOption(config, attr.attributeId, optimized[attr.attributeId]);
        if (cheaperOption) {
          optimized[attr.attributeId] = cheaperOption.value;
          const newPricing = await this.calculatePrice(config, optimized);
          currentPrice = newPricing.price;
          currentCost = newPricing.cost;
        }
      }
    }

    // If target margin specified
    if (objectives.targetMargin) {
      const currentMargin = currentPrice > 0 ? (currentPrice - currentCost) / currentPrice * 100 : 0;
      if (currentMargin < objectives.targetMargin) {
        // Try to increase price or reduce cost
        const sortedAttrs = attributeImpacts
          .filter((a) => a.marginImpact > 0)
          .sort((a, b) => b.marginImpact - a.marginImpact);

        for (const attr of sortedAttrs) {
          const newMargin = currentPrice > 0 ? (currentPrice - currentCost) / currentPrice * 100 : 0;
          if (newMargin >= objectives.targetMargin) break;

          const betterOption = this.findBetterMarginOption(config, attr.attributeId, optimized[attr.attributeId]);
          if (betterOption) {
            optimized[attr.attributeId] = betterOption.value;
            const newPricing = await this.calculatePrice(config, optimized);
            currentPrice = newPricing.price;
            currentCost = newPricing.cost;
          }
        }
      }
    }

    return {
      optimizedAttributes: optimized,
      price: currentPrice,
      cost: currentCost,
      margin: currentPrice - currentCost,
    };
  }

  async getConfigurationOptions(configurationId: string, organizationId: string, attributeId?: string): Promise<any> {
    const config = await this.getConfigurationById(configurationId, organizationId);
    if (!config) return {};

    if (attributeId) {
      const attr = config.configuration_schema.attributes.find((a) => a.id === attributeId);
      if (!attr) return {};

      // Apply dependency rules to filter options
      let options = attr.options || [];
      for (const rule of config.rules || []) {
        if (rule.type === ConfigurationRuleType.DEPENDENCY && rule.target_attribute === attributeId) {
          const sourceVal = config.default_values?.[rule.source_attribute];
          if (sourceVal && rule.source_values.includes(sourceVal)) {
            options = options.filter((opt: any) => rule.target_values.includes(opt.value));
          }
        }
      }
      return { attribute: attr, options };
    }

    return { attributes: config.configuration_schema.attributes, groups: config.configuration_schema.groups };
  }

  async createConfiguration(data: Partial<ProductConfiguration>): Promise<ProductConfiguration> {
    const config = this.configRepo.create(data);
    return this.configRepo.save(config);
  }

  async updateConfiguration(id: string, organizationId: string, data: Partial<ProductConfiguration>): Promise<ProductConfiguration | null> {
    const existing = await this.getConfigurationById(id, organizationId);
    if (!existing) return null;
    const { id: _id, organization_id: _organizationId, ...safeData } = data;
    await this.configRepo.update({ id, organization_id: organizationId }, safeData);
    return this.getConfigurationById(id, organizationId);
  }

  async createRule(configurationId: string, organizationId: string, data: Partial<ConfigurationRule>): Promise<ConfigurationRule> {
    const configuration = await this.getConfigurationById(configurationId, organizationId);
    if (!configuration) throw new NotFoundException('Configuration not found');
    const rule = this.ruleRepo.create({ ...data, configuration_id: configurationId });
    return this.ruleRepo.save(rule);
  }

  async updateRule(id: string, organizationId: string, data: Partial<ConfigurationRule>): Promise<ConfigurationRule | null> {
    const existing = await this.ruleRepo.findOne({
      where: { id, configuration: { organization_id: organizationId } },
    });
    if (!existing) return null;
    const { id: _id, configuration_id: _configurationId, ...safeData } = data;
    Object.assign(existing, safeData);
    return this.ruleRepo.save(existing);
  }

  async getRules(configurationId: string, organizationId: string): Promise<ConfigurationRule[]> {
    const configuration = await this.getConfigurationById(configurationId, organizationId);
    if (!configuration) return [];
    return this.ruleRepo.find({
      where: { configuration_id: configurationId, is_active: true },
      order: { priority: 'ASC' },
    });
  }

  private async performValidation(
    config: ProductConfiguration,
    selectedAttributes: Record<string, any>,
  ): Promise<ConfigurationValidationResult> {
    const errors: ConfigurationValidationResult['errors'] = [];
    const warnings: ConfigurationValidationResult['warnings'] = [];
    const missingRequired: string[] = [];
    const incompatibleSelections: ConfigurationValidationResult['incompatibleSelections'] = [];

    // Check required attributes
    for (const attr of config.configuration_schema.attributes) {
      if (attr.required && (selectedAttributes[attr.id] === undefined || selectedAttributes[attr.id] === '')) {
        missingRequired.push(attr.id);
        errors.push({ attributeId: attr.id, message: `Required attribute '${attr.label}' is missing`, severity: 'error' });
      }

      // Validate attribute value
      if (selectedAttributes[attr.id] !== undefined && attr.validation) {
        const val = selectedAttributes[attr.id];
        if (attr.validation.min !== undefined && Number(val) < attr.validation.min) {
          errors.push({ attributeId: attr.id, message: `Value must be at least ${attr.validation.min}`, severity: 'error' });
        }
        if (attr.validation.max !== undefined && Number(val) > attr.validation.max) {
          errors.push({ attributeId: attr.id, message: `Value must be at most ${attr.validation.max}`, severity: 'error' });
        }
        if (attr.validation.pattern && !new RegExp(attr.validation.pattern).test(String(val))) {
          errors.push({ attributeId: attr.id, message: `Invalid format`, severity: 'error' });
        }
      }
    }

    // Check dependencies
    for (const attr of config.configuration_schema.attributes) {
      if (attr.validation?.depends_on) {
        for (const dep of attr.validation.depends_on) {
          const depValue = selectedAttributes[dep.attribute_id];
          if (depValue !== dep.value && selectedAttributes[attr.id] !== undefined) {
            warnings.push({ attributeId: attr.id, message: `This attribute depends on ${dep.attribute_id} = ${dep.value}` });
          }
        }
      }
    }

    // Evaluate compatibility rules
    for (const rule of config.compatibility_rules || []) {
      const sourceVal = selectedAttributes[rule.source_attribute];
      if (sourceVal && rule.source_values.includes(sourceVal)) {
        const targetVal = selectedAttributes[rule.target_attribute];
        if (rule.type === 'require' && (!targetVal || !rule.target_values.includes(targetVal))) {
          errors.push({ attributeId: rule.target_attribute, message: rule.message || `Requires ${rule.target_attribute} to be one of: ${rule.target_values.join(', ')}`, severity: 'error' });
          incompatibleSelections.push({ source: rule.source_attribute, target: rule.target_attribute, message: rule.message || `Incompatible selection` });
        }
        if (rule.type === 'exclude' && targetVal && rule.target_values.includes(targetVal)) {
          errors.push({ attributeId: rule.target_attribute, message: rule.message || `Cannot combine with ${rule.source_attribute} = ${sourceVal}`, severity: 'error' });
          incompatibleSelections.push({ source: rule.source_attribute, target: rule.target_attribute, message: rule.message || `Exclusion rule violated` });
        }
        if (rule.type === 'recommend' && targetVal && !rule.target_values.includes(targetVal)) {
          warnings.push({ attributeId: rule.target_attribute, message: rule.message || `Recommended: ${rule.target_values.join(', ')} for ${rule.source_attribute} = ${sourceVal}` });
        }
      }
    }

    // Evaluate configuration rules
    for (const rule of config.rules || []) {
      if (!rule.is_active) continue;
      const sourceVal = selectedAttributes[rule.source_attribute];
      if (sourceVal && (rule.source_values.includes(sourceVal) || rule.applies_to_all_values)) {
        if (rule.action.type === 'message') {
          const severity = rule.action.parameters.severity || 'info';
          if (severity === 'error') {
            errors.push({ attributeId: rule.target_attribute || rule.source_attribute, message: rule.action.message || `Rule: ${rule.name}`, severity: 'error' });
          } else {
            warnings.push({ attributeId: rule.target_attribute || rule.source_attribute, message: rule.action.message || `Rule: ${rule.name}` });
          }
        }
      }
    }

    return {
      valid: errors.length === 0,
      errors,
      warnings,
      missingRequired,
      incompatibleSelections,
    };
  }

  private async resolveDependencies(
    config: ProductConfiguration,
    attributes: Record<string, any>,
  ): Promise<Record<string, any>> {
    let resolved = { ...attributes };
    let changed = true;
    let iterations = 0;

    // Iteratively resolve dependencies until stable
    while (changed && iterations < 10) {
      changed = false;
      iterations++;

      for (const rule of config.rules || []) {
        if (!rule.is_active) continue;
        if (rule.type !== ConfigurationRuleType.DEPENDENCY) continue;

        const sourceVal = resolved[rule.source_attribute];
        if (sourceVal && rule.source_values.includes(sourceVal)) {
          // Apply action
          switch (rule.action.type) {
            case 'set_value':
              if (rule.target_attribute && resolved[rule.target_attribute] !== rule.action.parameters.value) {
                resolved[rule.target_attribute] = rule.action.parameters.value;
                changed = true;
              }
              break;
            case 'set_options':
              // Options filtering handled in getConfigurationOptions
              break;
            case 'show':
            case 'hide':
            case 'enable':
            case 'disable':
              // UI hints
              break;
          }
        } else if (rule.inverse_action && rule.target_attribute) {
          // Apply inverse action when condition not met
          switch (rule.inverse_action.type) {
            case 'set_value':
              if (resolved[rule.target_attribute] !== rule.inverse_action.parameters.value) {
                resolved[rule.target_attribute] = rule.inverse_action.parameters.value;
                changed = true;
              }
              break;
          }
        }
      }

      // Apply default values for unset attributes
      for (const attr of config.configuration_schema.attributes) {
        if (resolved[attr.id] === undefined && attr.default_value !== undefined) {
          resolved[attr.id] = attr.default_value;
          changed = true;
        }
      }
    }

    return resolved;
  }

  private async calculatePrice(config: ProductConfiguration, attributes: Record<string, any>): Promise<{ price: number; cost: number; priceBreakdown: any }> {
    let price = config.base_price;
    let cost = config.base_cost;
    const priceBreakdown = { base: config.base_price, adjustments: [] };

    if (config.pricing_model.type === 'attribute_based' && config.pricing_model.attribute_rules) {
      for (const rule of config.pricing_model.attribute_rules) {
        const attrValue = attributes[rule.attribute_id];
        if (attrValue && this.evaluateCondition(attrValue, rule.condition)) {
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
      const formulaPrice = this.evaluateFormula(config.pricing_model.formula, attributes);
      priceBreakdown.adjustments.push({ type: 'formula', formula: config.pricing_model.formula, result: formulaPrice });
      price = formulaPrice;
    } else if (config.pricing_model.type === 'lookup_table' && config.pricing_model.lookup_table) {
      for (const entry of config.pricing_model.lookup_table) {
        if (this.matchConditions(attributes, entry.conditions)) {
          price = entry.price;
          priceBreakdown.adjustments.push({ type: 'lookup_table', matched_conditions: entry.conditions, price: entry.price });
          break;
        }
      }
    }

    // Cost calculation
    if (config.cost_model) {
      if (config.cost_model.type === 'attribute_based' && config.cost_model.attribute_rules) {
        for (const rule of config.cost_model.attribute_rules) {
          const attrValue = attributes[rule.attribute_id];
          if (attrValue && this.evaluateCondition(attrValue, rule.condition)) {
            const adjustment = rule.cost_adjustment_type === 'percentage'
              ? cost * (rule.cost_adjustment / 100)
              : rule.cost_adjustment;
            cost += adjustment;
          }
        }
      } else if (config.cost_model.type === 'formula' && config.cost_model.formula) {
        cost = this.evaluateFormula(config.cost_model.formula, attributes);
      }
    }

    return { price, cost, priceBreakdown };
  }

  private calculateAttributeImpacts(config: ProductConfiguration): Array<{
    attributeId: string;
    priceImpact: number;
    costImpact: number;
    marginImpact: number;
  }> {
    const impacts: Array<{ attributeId: string; priceImpact: number; costImpact: number; marginImpact: number }> = [];

    for (const attr of config.configuration_schema.attributes) {
      if (attr.type !== 'select' && attr.type !== 'multi_select') continue;

      let maxPriceImpact = 0;
      let maxCostImpact = 0;

      for (const option of attr.options || []) {
        const priceAdj = option.price_adjustment || 0;
        const costAdj = option.cost_adjustment || 0;
        maxPriceImpact = Math.max(maxPriceImpact, Math.abs(priceAdj));
        maxCostImpact = Math.max(maxCostImpact, Math.abs(costAdj));
      }

      // Also check pricing model rules
      if (config.pricing_model.attribute_rules) {
        for (const rule of config.pricing_model.attribute_rules) {
          if (rule.attribute_id === attr.id) {
            const impact = rule.price_adjustment_type === 'percentage'
              ? config.base_price * (Math.abs(rule.price_adjustment) / 100)
              : Math.abs(rule.price_adjustment);
            maxPriceImpact = Math.max(maxPriceImpact, impact);
          }
        }
      }

      impacts.push({
        attributeId: attr.id,
        priceImpact: maxPriceImpact,
        costImpact: maxCostImpact,
        marginImpact: maxPriceImpact - maxCostImpact,
      });
    }

    return impacts;
  }

  private findCheaperOption(config: ProductConfiguration, attributeId: string, currentValue: any): { value: any; priceDiff: number } | null {
    const attr = config.configuration_schema.attributes.find((a) => a.id === attributeId);
    if (!attr || !attr.options) return null;

    let bestOption = null;
    let bestPriceDiff = 0;

    for (const option of attr.options) {
      if (option.value === currentValue) continue;
      const priceDiff = (option.price_adjustment || 0) - (attr.options.find((o: any) => o.value === currentValue)?.price_adjustment || 0);
      if (priceDiff < bestPriceDiff) {
        bestPriceDiff = priceDiff;
        bestOption = option;
      }
    }

    return bestOption ? { value: bestOption.value, priceDiff: bestPriceDiff } : null;
  }

  private findBetterMarginOption(config: ProductConfiguration, attributeId: string, currentValue: any): { value: any; marginDiff: number } | null {
    const attr = config.configuration_schema.attributes.find((a) => a.id === attributeId);
    if (!attr || !attr.options) return null;

    let bestOption = null;
    let bestMarginDiff = 0;

    for (const option of attr.options) {
      if (option.value === currentValue) continue;
      const priceDiff = (option.price_adjustment || 0) - (attr.options.find((o: any) => o.value === currentValue)?.price_adjustment || 0);
      const costDiff = (option.cost_adjustment || 0) - (attr.options.find((o: any) => o.value === currentValue)?.cost_adjustment || 0);
      const marginDiff = priceDiff - costDiff;
      if (marginDiff > bestMarginDiff) {
        bestMarginDiff = marginDiff;
        bestOption = option;
      }
    }

    return bestOption ? { value: bestOption.value, marginDiff: bestMarginDiff } : null;
  }

  private async findCompatibleProducts(config: ProductConfiguration, attributes: Record<string, any>): Promise<string[]> {
    // Find other configurations that are compatible
    const compatible = await this.configRepo
      .createQueryBuilder('c')
      .where('c.organization_id = :orgId', { orgId: config.organization_id })
      .andWhere('c.id != :id', { id: config.id })
      .andWhere('c.is_active = true')
      .andWhere('c.status = :status', { status: ConfigurationStatus.ACTIVE })
      .limit(10)
      .getMany();

    return compatible.map((c) => c.product_id);
  }

  private async getRecommendations(config: ProductConfiguration, attributes: Record<string, any>): Promise<Array<{ attributeId: string; value: any; reason: string }>> {
    const recommendations: Array<{ attributeId: string; value: any; reason: string }> = [];

    for (const rule of config.compatibility_rules || []) {
      if (rule.type === 'recommend') {
        const sourceVal = attributes[rule.source_attribute];
        if (sourceVal && rule.source_values.includes(sourceVal)) {
          const targetVal = attributes[rule.target_attribute];
          if (!targetVal || !rule.target_values.includes(targetVal)) {
            recommendations.push({
              attributeId: rule.target_attribute,
              value: rule.target_values[0],
              reason: rule.message || `Recommended for ${rule.source_attribute} = ${sourceVal}`,
            });
          }
        }
      }
    }

    return recommendations;
  }

  private generateSummary(config: ProductConfiguration, attributes: Record<string, any>): string {
    const selected = Object.entries(attributes)
      .filter(([key]) => config.configuration_schema.attributes.some((a) => a.id === key))
      .map(([key, value]) => {
        const attr = config.configuration_schema.attributes.find((a) => a.id === key);
        const option = attr?.options?.find((o: any) => o.value === value);
        return `${attr?.label || key}: ${option?.label || value}`;
      })
      .join(', ');

    return `${config.name}${selected ? ` - ${selected}` : ''}`;
  }

  private evaluateCondition(value: any, condition: string): boolean {
    try {
      return new Function('value', `return ${condition.replace(/\bvalue\b/g, 'value')}`)(value);
    } catch {
      return false;
    }
  }

  private matchConditions(attributes: Record<string, any>, conditions: Record<string, any>): boolean {
    for (const [key, expected] of Object.entries(conditions)) {
      const actual = attributes[key];
      if (Array.isArray(expected)) {
        if (!expected.includes(actual)) return false;
      } else if (actual !== expected) {
        return false;
      }
    }
    return true;
  }

  private evaluateFormula(formula: string, variables: Record<string, any>): number {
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
}
