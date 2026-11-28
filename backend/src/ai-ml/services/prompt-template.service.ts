import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In } from 'typeorm';
import { InjectDataSource } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import {
  PromptTemplate,
  PromptCategory,
  PromptStatus,
  PromptTemplateRenderRequest,
  PromptTemplateRenderResult,
  PromptTemplateVersion,
} from '../entities/prompt-template.entity';

@Injectable()
export class PromptTemplateService {
  private readonly logger = new Logger(PromptTemplateService.name);
  private systemTemplates: Map<string, PromptTemplate> = new Map();

  constructor(
    @InjectRepository(PromptTemplate)
    private readonly templateRepo: Repository<PromptTemplate>,
    @InjectDataSource() private readonly ds: DataSource,
    private readonly config: ConfigService,
  ) {
    this.initializeSystemTemplates();
  }

  private initializeSystemTemplates() {
    // Procurement templates
    this.registerSystemTemplate({
      name: 'RFQ Creation',
      category: PromptCategory.PROCUREMENT,
      template: `Create a comprehensive Request for Quote (RFQ) for the following procurement need:

**Product/Service:** {{product_name}}
**Category:** {{category}}
**Quantity:** {{quantity}} {{unit}}
**Delivery Location:** {{delivery_location}}
**Required Delivery Date:** {{delivery_date}}
**Budget Range:** {{budget_min}} - {{budget_max}} {{currency}}
**Quality Requirements:** {{quality_requirements}}
**Technical Specifications:** {{technical_specifications}}
**Packaging Requirements:** {{packaging_requirements}}
**Payment Terms:** {{payment_terms}}
**Evaluation Criteria:** {{evaluation_criteria}}

Please structure the RFQ with:
1. Clear product/service description
2. Technical specifications table
3. Commercial terms
4. Submission requirements
5. Evaluation methodology
6. Timeline and milestones`,
      variables: [
        { name: 'product_name', type: 'string', description: 'Name of product/service', required: true },
        { name: 'category', type: 'string', description: 'Product category', required: true },
        { name: 'quantity', type: 'number', description: 'Quantity needed', required: true },
        { name: 'unit', type: 'string', description: 'Unit of measure', required: true },
        { name: 'delivery_location', type: 'string', description: 'Delivery address', required: true },
        { name: 'delivery_date', type: 'string', description: 'Required delivery date', required: true },
        { name: 'budget_min', type: 'number', description: 'Minimum budget', required: false },
        { name: 'budget_max', type: 'number', description: 'Maximum budget', required: false },
        { name: 'currency', type: 'string', description: 'Currency code', required: true, default: 'INR' },
        { name: 'quality_requirements', type: 'string', description: 'Quality standards', required: false },
        { name: 'technical_specifications', type: 'string', description: 'Technical specs', required: false },
        { name: 'packaging_requirements', type: 'string', description: 'Packaging details', required: false },
        { name: 'payment_terms', type: 'string', description: 'Payment terms', required: false },
        { name: 'evaluation_criteria', type: 'string', description: 'Evaluation criteria', required: false },
      ],
    });

    this.registerSystemTemplate({
      name: 'Quote Comparison',
      category: PromptCategory.PROCUREMENT,
      template: `Compare the following supplier quotes for {{product_name}}:

**Quotes to Compare:**
{{#each quotes}}
**Supplier {{@index}}: {{this.supplier_name}}
- Price: {{this.price}} {{currency}} per {{unit}}
- Total: {{this.total}} {{currency}}
- Lead Time: {{this.lead_time}} days
- MOQ: {{this.moq}} {{unit}}
- Payment Terms: {{this.payment_terms}}
- Warranty: {{this.warranty}}
- Certifications: {{this.certifications}}
- Notes: {{this.notes}}
{{/each}}

**Evaluation Criteria:**
{{#each criteria}}
- {{this.name}} (Weight: {{this.weight}}%)
{{/each}}

Provide:
1. Side-by-side comparison table
2. Weighted scoring analysis
3. Total cost of ownership (including shipping, duties, etc.)
4. Risk assessment for each supplier
5. Recommendation with justification`,
      variables: [
        { name: 'product_name', type: 'string', description: 'Product name', required: true },
        { name: 'currency', type: 'string', description: 'Currency', required: true, default: 'INR' },
        { name: 'quotes', type: 'array', description: 'Array of quote objects', required: true },
        { name: 'criteria', type: 'array', description: 'Evaluation criteria', required: true },
      ],
    });

    this.registerSystemTemplate({
      name: 'Supplier Risk Assessment',
      category: PromptCategory.RISK_ASSESSMENT,
      template: `Perform a comprehensive risk assessment for supplier: {{supplier_name}}

**Supplier Information:**
- Company: {{supplier_name}}
- Location: {{supplier_location}}
- Industry: {{supplier_industry}}
- Years in Business: {{years_in_business}}
- Annual Revenue: {{annual_revenue}}
- Employee Count: {{employee_count}}
- Key Customers: {{key_customers}}
- Certifications: {{certifications}}

**Assessment Areas:**
1. **Financial Risk** - Creditworthiness, revenue stability, debt levels
2. **Operational Risk** - Capacity, quality systems, delivery reliability
3. **Supply Chain Risk** - Single source dependencies, geographic concentration
4. **Compliance Risk** - Regulatory compliance, certifications, audits
5. **Reputational Risk** - ESG practices, labor standards, environmental impact
6. **Cybersecurity Risk** - Data protection, IT security, IP protection
7. **Geopolitical Risk** - Country risk, trade restrictions, sanctions

**Recent Performance Data:**
- On-time Delivery Rate: {{on_time_delivery}}%
- Defect Rate: {{defect_rate}}%
- Quality Complaints: {{quality_complaints}} (last 12 months)
- Financial Disputes: {{financial_disputes}} (last 12 months)

Provide:
1. Risk score for each category (1-10)
2. Overall risk rating (Low/Medium/High/Critical)
3. Key risk drivers
4. Mitigation recommendations
5. Monitoring plan`,
      variables: [
        { name: 'supplier_name', type: 'string', description: 'Supplier name', required: true },
        { name: 'supplier_location', type: 'string', description: 'Location', required: true },
        { name: 'supplier_industry', type: 'string', description: 'Industry', required: true },
        { name: 'years_in_business', type: 'number', description: 'Years in business', required: false },
        { name: 'annual_revenue', type: 'string', description: 'Annual revenue', required: false },
        { name: 'employee_count', type: 'number', description: 'Employee count', required: false },
        { name: 'key_customers', type: 'string', description: 'Key customers', required: false },
        { name: 'certifications', type: 'string', description: 'Certifications', required: false },
        { name: 'on_time_delivery', type: 'number', description: 'On-time delivery %', required: false },
        { name: 'defect_rate', type: 'number', description: 'Defect rate %', required: false },
        { name: 'quality_complaints', type: 'number', description: 'Quality complaints', required: false },
        { name: 'financial_disputes', type: 'number', description: 'Financial disputes', required: false },
      ],
    });

    this.registerSystemTemplate({
      name: 'Contract Review',
      category: PromptCategory.CONTRACT_REVIEW,
      template: `Review the following contract for risks, obligations, and compliance issues:

**Contract Type:** {{contract_type}}
**Parties:** {{party_a}} (Buyer) vs {{party_b}} (Supplier)
**Contract Value:** {{contract_value}} {{currency}}
**Term:** {{contract_term}}
**Jurisdiction:** {{jurisdiction}}

**Key Clauses to Analyze:**
{{#each clauses}}
- **{{this.title}}**: {{this.content}}
{{/each}}

**Focus Areas:**
1. **Commercial Terms** - Price, payment terms, penalties, incentives
2. **Delivery & Performance** - Timelines, SLAs, acceptance criteria
3. **Quality & Warranty** - Specifications, inspection, remedies
4. **IP & Confidentiality** - Ownership, license grants, protection
5. **Liability & Indemnification** - Caps, exclusions, mutual indemnity
6. **Termination** - Causes, notice, effects, transition
7. **Dispute Resolution** - Mediation, arbitration, governing law
8. **Compliance** - Regulatory, ESG, data protection, export controls
9. **Force Majeure** - Definition, notification, mitigation
10. **Change Management** - Amendments, variations, change orders

Provide:
1. Risk rating for each clause (Low/Medium/High/Critical)
2. Specific concerns and red flags
3. Suggested modifications
4. Negotiation priorities
5. Compliance checklist`,
      variables: [
        { name: 'contract_type', type: 'string', description: 'Contract type', required: true },
        { name: 'party_a', type: 'string', description: 'Buyer name', required: true },
        { name: 'party_b', type: 'string', description: 'Supplier name', required: true },
        { name: 'contract_value', type: 'string', description: 'Contract value', required: true },
        { name: 'currency', type: 'string', description: 'Currency', required: true, default: 'INR' },
        { name: 'contract_term', type: 'string', description: 'Contract term', required: true },
        { name: 'jurisdiction', type: 'string', description: 'Governing law jurisdiction', required: true },
        { name: 'clauses', type: 'array', description: 'Contract clauses', required: true },
      ],
    });

    this.registerSystemTemplate({
      name: 'Invoice Data Extraction',
      category: PromptCategory.INVOICE_EXTRACTION,
      template: `Extract structured data from the following invoice:

**Invoice Text/Content:**
{{invoice_content}}

Extract the following fields (return as JSON):
{
  "invoice_number": "",
  "invoice_date": "",
  "due_date": "",
  "supplier_name": "",
  "supplier_address": "",
  "supplier_tax_id": "",
  "buyer_name": "",
  "buyer_address": "",
  "buyer_tax_id": "",
  "currency": "",
  "line_items": [
    {
      "description": "",
      "quantity": 0,
      "unit": "",
      "unit_price": 0,
      "total_price": 0,
      "tax_rate": 0,
      "tax_amount": 0
    }
  ],
  "subtotal": 0,
  "total_tax": 0,
  "total_amount": 0,
  "payment_terms": "",
  "bank_details": {},
  "po_number": "",
  "notes": ""
}

If any field is not found, use null. Validate that line items sum to subtotal.`,
      variables: [
        { name: 'invoice_content', type: 'string', description: 'Invoice text content', required: true },
      ],
    });

    this.registerSystemTemplate({
      name: 'Demand Forecast Prompt',
      category: PromptCategory.DEMAND_FORECASTING,
      template: `Generate a demand forecast for the following product:

**Product:** {{product_name}}
**SKU:** {{sku}}
**Category:** {{category}}
**Historical Period:** {{historical_months}} months
**Forecast Horizon:** {{forecast_months}} months

**Historical Data:**
{{#each historical_data}}
- {{this.month}}: {{this.quantity}} units ({{this.revenue}} {{currency}})
{{/each}}

**Context:**
- Seasonality: {{seasonality}}
- Market Trends: {{market_trends}}
- Promotions Planned: {{promotions}}
- New Competitors: {{new_competitors}}
- Economic Indicators: {{economic_indicators}}

Provide:
1. Point forecast for each month
2. 80% and 95% confidence intervals
3. Seasonal decomposition
4. Trend analysis
5. Key drivers and assumptions
6. Scenario analysis (best/base/worst case)
7. Recommended safety stock levels`,
      variables: [
        { name: 'product_name', type: 'string', description: 'Product name', required: true },
        { name: 'sku', type: 'string', description: 'SKU', required: true },
        { name: 'category', type: 'string', description: 'Category', required: true },
        { name: 'historical_months', type: 'number', description: 'Months of history', required: true, default: 24 },
        { name: 'forecast_months', type: 'number', description: 'Months to forecast', required: true, default: 12 },
        { name: 'historical_data', type: 'array', description: 'Historical data points', required: true },
        { name: 'currency', type: 'string', description: 'Currency', required: true, default: 'INR' },
        { name: 'seasonality', type: 'string', description: 'Seasonality pattern', required: false },
        { name: 'market_trends', type: 'string', description: 'Market trends', required: false },
        { name: 'promotions', type: 'string', description: 'Planned promotions', required: false },
        { name: 'new_competitors', type: 'string', description: 'New competitors', required: false },
        { name: 'economic_indicators', type: 'string', description: 'Economic indicators', required: false },
      ],
    });

    this.registerSystemTemplate({
      name: 'ESG Supplier Assessment',
      category: PromptCategory.ESG_REPORTING,
      template: `Assess the ESG (Environmental, Social, Governance) performance of supplier: {{supplier_name}}

**Supplier Profile:**
- Name: {{supplier_name}}
- Industry: {{industry}}
- Location: {{location}}
- Size: {{size}} employees
- Revenue: {{revenue}}

**Environmental Factors:**
- Carbon Emissions (Scope 1+2): {{scope12_emissions}} tCO2e
- Carbon Emissions (Scope 3): {{scope3_emissions}} tCO2e
- Energy Consumption: {{energy_consumption}} MWh
- Renewable Energy %: {{renewable_pct}}%
- Water Usage: {{water_usage}} m³
- Waste Generated: {{waste_generated}} tons
- Waste Recycled %: {{waste_recycled_pct}}%
- Environmental Certifications: {{env_certifications}}
- Environmental Incidents: {{env_incidents}} (last 3 years)

**Social Factors:**
- Employee Turnover: {{turnover_rate}}%
- Lost Time Injury Rate: {{ltir}}
- Diversity % (Women in Leadership): {{diversity_pct}}%
- Training Hours per Employee: {{training_hours}}
- Living Wage Compliance: {{living_wage}}
- Child/Forced Labor Policy: {{labor_policy}}
- Community Engagement: {{community_engagement}}

**Governance Factors:**
- Board Independence: {{board_independence}}%
- Anti-Corruption Policy: {{anti_corruption}}
- Data Privacy Compliance: {{data_privacy}}
- Whistleblower Protection: {{whistleblower}}
- ESG Reporting: {{esg_reporting}}
- Supply Chain ESG Requirements: {{supply_chain_esg}}

Provide:
1. ESG Score (0-100) for E, S, G dimensions
2. Overall ESG Rating (AAA to CCC)
3. Benchmark vs industry peers
4. Key strengths and improvement areas
5. Material ESG risks
6. Engagement recommendations`,
      variables: [
        { name: 'supplier_name', type: 'string', description: 'Supplier name', required: true },
        { name: 'industry', type: 'string', description: 'Industry', required: true },
        { name: 'location', type: 'string', description: 'Location', required: true },
        { name: 'size', type: 'number', description: 'Employee count', required: true },
        { name: 'revenue', type: 'string', description: 'Revenue', required: true },
        { name: 'scope12_emissions', type: 'number', description: 'Scope 1+2 emissions', required: false },
        { name: 'scope3_emissions', type: 'number', description: 'Scope 3 emissions', required: false },
        { name: 'energy_consumption', type: 'number', description: 'Energy consumption', required: false },
        { name: 'renewable_pct', type: 'number', description: 'Renewable %', required: false },
        { name: 'water_usage', type: 'number', description: 'Water usage', required: false },
        { name: 'waste_generated', type: 'number', description: 'Waste generated', required: false },
        { name: 'waste_recycled_pct', type: 'number', description: 'Waste recycled %', required: false },
        { name: 'env_certifications', type: 'string', description: 'Environmental certifications', required: false },
        { name: 'env_incidents', type: 'number', description: 'Environmental incidents', required: false },
        { name: 'turnover_rate', type: 'number', description: 'Turnover rate', required: false },
        { name: 'ltir', type: 'number', description: 'LTIR', required: false },
        { name: 'diversity_pct', type: 'number', description: 'Diversity %', required: false },
        { name: 'training_hours', type: 'number', description: 'Training hours', required: false },
        { name: 'living_wage', type: 'boolean', description: 'Living wage compliance', required: false },
        { name: 'labor_policy', type: 'string', description: 'Labor policy', required: false },
        { name: 'community_engagement', type: 'string', description: 'Community engagement', required: false },
        { name: 'board_independence', type: 'number', description: 'Board independence %', required: false },
        { name: 'anti_corruption', type: 'boolean', description: 'Anti-corruption policy', required: false },
        { name: 'data_privacy', type: 'boolean', description: 'Data privacy compliance', required: false },
        { name: 'whistleblower', type: 'boolean', description: 'Whistleblower protection', required: false },
        { name: 'esg_reporting', type: 'boolean', description: 'ESG reporting', required: false },
        { name: 'supply_chain_esg', type: 'boolean', description: 'Supply chain ESG requirements', required: false },
      ],
    });
  }

  private registerSystemTemplate(template: Pick<PromptTemplate, 'name' | 'category' | 'template' | 'variables'> & Partial<PromptTemplate>) {
    const key = `${template.category}:${template.name}`;
    const now = new Date();
    this.systemTemplates.set(key, {
      ...template,
      id: template.id || `system:${key}`,
      organization_id: template.organization_id || '',
      organization: template.organization,
      created_by: template.created_by || '',
      creator: template.creator,
      description: template.description || `Built-in ${template.category} prompt`,
      status: template.status || PromptStatus.PUBLISHED,
      is_system: true,
      is_public: true,
      example_inputs: template.example_inputs || [],
      example_outputs: template.example_outputs || [],
      recommended_model: template.recommended_model || null,
      recommended_temperature: template.recommended_temperature ?? null,
      recommended_max_tokens: template.recommended_max_tokens ?? null,
      metadata: template.metadata || {},
      tags: template.tags || [],
      version: template.version || 1,
      parent_template_id: template.parent_template_id || null,
      usage_count: template.usage_count || 0,
      avg_rating: template.avg_rating ?? null,
      rating_count: template.rating_count || 0,
      last_used_at: template.last_used_at || null,
      created_at: template.created_at || now,
      updated_at: template.updated_at || now,
    } as PromptTemplate);
  }

  async createTemplate(
    organizationId: string,
    createdBy: string,
    data: {
      name: string;
      description?: string;
      category: PromptCategory;
      template: string;
      variables: PromptTemplate['variables'];
      example_inputs?: Record<string, any>[];
      example_outputs?: string[];
      recommended_model?: string;
      recommended_temperature?: number;
      recommended_max_tokens?: number;
      metadata?: Record<string, any>;
      tags?: string[];
      is_public?: boolean;
    },
  ): Promise<PromptTemplate> {
    const template = this.templateRepo.create({
      organization_id: organizationId,
      created_by: createdBy,
      name: data.name,
      description: data.description,
      category: data.category,
      status: PromptStatus.DRAFT,
      is_system: false,
      is_public: data.is_public || false,
      template: data.template,
      variables: data.variables,
      example_inputs: data.example_inputs,
      example_outputs: data.example_outputs,
      recommended_model: data.recommended_model,
      recommended_temperature: data.recommended_temperature,
      recommended_max_tokens: data.recommended_max_tokens,
      metadata: data.metadata,
      tags: data.tags,
      version: 1,
    });

    return this.templateRepo.save(template);
  }

  async getTemplate(organizationId: string, templateId: string): Promise<PromptTemplate> {
    const template = await this.templateRepo.findOne({
      where: { id: templateId, organization_id: organizationId },
    });
    if (!template) {
      // Check system templates
      const systemKey = `${templateId}`;
      // In practice, would search by name/category
      throw new NotFoundException('Template not found');
    }
    return template;
  }

  async listTemplates(
    organizationId: string,
    options: { category?: PromptCategory; status?: PromptStatus; is_system?: boolean; tags?: string[]; page?: number; limit?: number } = {},
  ): Promise<{ items: PromptTemplate[]; total: number }> {
    const qb = this.templateRepo
      .createQueryBuilder('t')
      .where('t.organization_id = :orgId', { orgId: organizationId });

    if (options.category) qb.andWhere('t.category = :category', { category: options.category });
    if (options.status) qb.andWhere('t.status = :status', { status: options.status });
    if (options.is_system !== undefined) qb.andWhere('t.is_system = :isSystem', { isSystem: options.is_system });
    if (options.tags && options.tags.length > 0) qb.andWhere('t.tags && :tags', { tags: options.tags });

    qb.orderBy('t.updated_at', 'DESC')
      .skip((options.page - 1 || 0) * (options.limit || 20))
      .take(options.limit || 20);

    const [items, total] = await qb.getManyAndCount();

    // Add system templates if requested
    if (options.is_system !== false) {
      const systemItems = Array.from(this.systemTemplates.values())
        .filter(t => !options.category || t.category === options.category)
        .slice(0, options.limit || 20);
      return { items: [...systemItems, ...items], total: total + systemItems.length };
    }

    return { items, total };
  }

  async updateTemplate(
    organizationId: string,
    templateId: string,
    data: Partial<PromptTemplate>,
    updatedBy: string,
  ): Promise<PromptTemplate> {
    const template = await this.getTemplate(organizationId, templateId);

    if (template.is_system) {
      throw new ForbiddenException('Cannot modify system templates');
    }

    const allowedFields = [
      'name', 'description', 'category', 'status', 'template', 'variables',
      'example_inputs', 'example_outputs', 'recommended_model',
      'recommended_temperature', 'recommended_max_tokens', 'metadata',
      'tags', 'is_public',
    ];

    for (const key of allowedFields) {
      if (data[key] !== undefined) {
        (template as any)[key] = data[key];
      }
    }

    template.version += 1;
    template.updated_at = new Date();

    return this.templateRepo.save(template);
  }

  async deleteTemplate(organizationId: string, templateId: string): Promise<void> {
    const template = await this.getTemplate(organizationId, templateId);
    if (template.is_system) {
      throw new ForbiddenException('Cannot delete system templates');
    }
    await this.templateRepo.remove(template);
  }

  async renderTemplate(request: PromptTemplateRenderRequest): Promise<PromptTemplateRenderResult> {
    const template = await this.getTemplate(request.organization_id, request.template_id);

    let rendered = template.template;
    const missingVariables: string[] = [];
    const invalidVariables: Array<{ name: string; error: string }> = [];

    // Check required variables
    for (const variable of template.variables) {
      const value = request.variables[variable.name];
      const placeholder = `{{${variable.name}}}`;

      if (variable.required && (value === undefined || value === null || value === '')) {
        missingVariables.push(variable.name);
        continue;
      }

      if (value !== undefined && value !== null) {
        // Validate type
        const typeValid = this.validateType(value, variable.type);
        if (!typeValid) {
          invalidVariables.push({ name: variable.name, error: `Expected type ${variable.type}` });
          continue;
        }

        // Validate enum
        if (variable.enum && !variable.enum.includes(value)) {
          invalidVariables.push({ name: variable.name, error: `Value must be one of: ${variable.enum.join(', ')}` });
          continue;
        }

        // Validate min/max
        if (variable.validation) {
          if (variable.validation.min !== undefined && Number(value) < variable.validation.min) {
            invalidVariables.push({ name: variable.name, error: `Value must be >= ${variable.validation.min}` });
            continue;
          }
          if (variable.validation.max !== undefined && Number(value) > variable.validation.max) {
            invalidVariables.push({ name: variable.name, error: `Value must be <= ${variable.validation.max}` });
            continue;
          }
          if (variable.validation.pattern && !new RegExp(variable.validation.pattern).test(String(value))) {
            invalidVariables.push({ name: variable.name, error: `Value does not match pattern` });
            continue;
          }
        }

        rendered = rendered.replace(new RegExp(placeholder, 'g'), String(value));
      } else if (!variable.required) {
        // Replace optional variable with empty string
        rendered = rendered.replace(new RegExp(placeholder, 'g'), '');
      }
    }

    // Handle Handlebars-style loops and conditionals (simplified)
    rendered = this.processHandlebars(rendered, request.variables);

    return {
      rendered_prompt: rendered,
      missing_variables: missingVariables,
      invalid_variables: invalidVariables,
    };
  }

  private validateType(value: any, type: string): boolean {
    switch (type) {
      case 'string': return typeof value === 'string';
      case 'number': return typeof value === 'number' && !isNaN(value);
      case 'boolean': return typeof value === 'boolean';
      case 'array': return Array.isArray(value);
      case 'object': return typeof value === 'object' && value !== null && !Array.isArray(value);
      default: return true;
    }
  }

  private processHandlebars(template: string, variables: Record<string, any>): string {
    // Simple {{#each}} and {{#if}} processing
    let result = template;

    // Process {{#each array}}...{{/each}}
    const eachRegex = /\{\{#each\s+(\w+)\}\}([\s\S]*?)\{\{\/each\}\}/g;
    result = result.replace(eachRegex, (match, arrayName, block) => {
      const array = variables[arrayName];
      if (!Array.isArray(array)) return '';
      return array.map((item, index) => {
        let blockResult = block;
        // Replace {{this}} with item
        if (typeof item === 'object') {
          for (const [key, value] of Object.entries(item)) {
            blockResult = blockResult.replace(new RegExp(`\\{\\{this\\.${key}\\}\\}`, 'g'), String(value));
          }
        } else {
          blockResult = blockResult.replace(/\{\{this\}\}/g, String(item));
        }
        blockResult = blockResult.replace(/\{\{@index\}\}/g, String(index));
        return blockResult;
      }).join('');
    });

    // Process {{#if condition}}...{{/if}}
    const ifRegex = /\{\{#if\s+(\w+)\}\}([\s\S]*?)\{\{\/if\}\}/g;
    result = result.replace(ifRegex, (match, conditionName, block) => {
      const condition = variables[conditionName];
      return condition ? block : '';
    });

    return result;
  }

  async createVersion(
    organizationId: string,
    templateId: string,
    data: { template: string; variables: PromptTemplate['variables']; changelog: string },
    updatedBy: string,
  ): Promise<PromptTemplateVersion> {
    const template = await this.getTemplate(organizationId, templateId);

    // Store current version as history
    // In production, would save to a versions table

    template.template = data.template;
    template.variables = data.variables;
    template.version += 1;
    template.updated_at = new Date();

    await this.templateRepo.save(template);

    return {
      version: template.version,
      template: data.template,
      variables: data.variables,
      created_at: new Date(),
      created_by: updatedBy,
      changelog: data.changelog,
    };
  }

  async getVersions(organizationId: string, templateId: string): Promise<PromptTemplateVersion[]> {
    // In production, fetch from versions table
    return [];
  }

  async rateTemplate(organizationId: string, templateId: string, rating: number, userId: string): Promise<PromptTemplate> {
    const template = await this.getTemplate(organizationId, templateId);

    if (rating < 1 || rating > 5) {
      throw new BadRequestException('Rating must be between 1 and 5');
    }

    const totalRating = template.avg_rating * template.rating_count + rating;
    template.rating_count += 1;
    template.avg_rating = Math.round((totalRating / template.rating_count) * 100) / 100;

    return this.templateRepo.save(template);
  }

  async publishTemplate(organizationId: string, templateId: string): Promise<PromptTemplate> {
    const template = await this.getTemplate(organizationId, templateId);
    template.status = PromptStatus.PUBLISHED;
    return this.templateRepo.save(template);
  }

  async getTemplateStats(organizationId: string): Promise<{
    total: number;
    by_category: Record<string, number>;
    by_status: Record<string, number>;
    system_templates: number;
    avg_rating: number;
  }> {
    const templates = await this.templateRepo.find({
      where: { organization_id: organizationId },
    });

    const stats = {
      total: templates.length,
      by_category: {} as Record<string, number>,
      by_status: {} as Record<string, number>,
      system_templates: this.systemTemplates.size,
      avg_rating: 0,
    };

    let ratingSum = 0;
    let ratingCount = 0;

    for (const t of templates) {
      stats.by_category[t.category] = (stats.by_category[t.category] || 0) + 1;
      stats.by_status[t.status] = (stats.by_status[t.status] || 0) + 1;
      if (t.avg_rating) {
        ratingSum += t.avg_rating * t.rating_count;
        ratingCount += t.rating_count;
      }
    }

    stats.avg_rating = ratingCount > 0 ? Math.round((ratingSum / ratingCount) * 100) / 100 : 0;

    return stats;
  }
}
