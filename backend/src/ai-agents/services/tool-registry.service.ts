import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AgentToolEntity, ToolCategory, ToolRiskLevel } from '../entities/agent-tool.entity';
import { EventEmitter2 } from '@nestjs/event-emitter';

interface ToolHandler {
  (params: Record<string, any>, context: { organizationId: string; userId: string }): Promise<any>;
}

interface RegisteredTool {
  definition: AgentToolEntity;
  handler: ToolHandler;
}

@Injectable()
export class ToolRegistryService implements OnModuleInit {
  private readonly logger = new Logger(ToolRegistryService.name);
  private tools = new Map<string, RegisteredTool>();
  private handlers = new Map<string, ToolHandler>();

  constructor(
    @InjectRepository(AgentToolEntity)
    private readonly toolRepo: Repository<AgentToolEntity>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.loadToolsFromDatabase();
    this.registerBuiltInTools();
    this.logger.log(`Tool registry initialized with ${this.tools.size} tools`);
  }

  private async loadToolsFromDatabase(): Promise<void> {
    const tools = await this.toolRepo.find({
      where: { is_active: true },
    });

    for (const tool of tools) {
      this.tools.set(tool.name, {
        definition: tool,
        handler: this.getDefaultHandler(tool),
      });
    }
  }

  private registerBuiltInTools(): void {
    // Register core procurement tools
    this.registerTool({
      name: 'search_products',
      display_name: 'Search Products',
      description: 'Search for products in the catalog',
      category: ToolCategory.DATA_QUERY,
      risk_level: ToolRiskLevel.LOW,
      parameters_schema: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Search query', required: true },
          category_id: { type: 'string', description: 'Category filter', required: false },
          min_price: { type: 'number', description: 'Minimum price', required: false },
          max_price: { type: 'number', description: 'maximum price', required: false },
          location: { type: 'string', description: 'Location filter', required: false },
          limit: { type: 'number', description: 'Max results', default: 20 },
        },
        required: ['query'],
      },
      handler: async (params) => {
        // In real implementation, call product search API
        return { products: [], total: 0, message: 'Product search executed' };
      },
    });

    this.registerTool({
      name: 'search_suppliers',
      display_name: 'Search Suppliers',
      description: 'Search for suppliers in the network',
      category: ToolCategory.DATA_QUERY,
      risk_level: ToolRiskLevel.LOW,
      parameters_schema: {
        type: 'object',
        properties: {
          category: { type: 'string', description: 'Product category', required: false },
          location: { type: 'string', description: 'Geographic location', required: false },
          min_rating: { type: 'number', description: 'Minimum rating', required: false },
          certifications: { type: 'array', items: { type: 'string' }, description: 'Required certifications', required: false },
          verified_only: { type: 'boolean', default: true },
          limit: { type: 'number', default: 20 },
        },
        required: [],
      },
      handler: async (params) => {
        return { suppliers: [], total: 0, message: 'Supplier search executed' };
      },
    });

    this.registerTool({
      name: 'create_purchase_order',
      display_name: 'Create Purchase Order',
      description: 'Create a new purchase order',
      category: ToolCategory.DATA_MUTATION,
      risk_level: ToolRiskLevel.HIGH,
      parameters_schema: {
        type: 'object',
        properties: {
          supplier_id: { type: 'string', description: 'Supplier organization ID', required: true },
          items: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                product_id: { type: 'string', required: true },
                quantity: { type: 'number', required: true },
                unit_price: { type: 'number', required: true },
                specifications: { type: 'object', required: false },
              },
              required: ['product_id', 'quantity', 'unit_price'],
            },
            required: true,
          },
          delivery_date: { type: 'string', format: 'date', description: 'Requested delivery date', required: false },
          payment_terms: { type: 'string', enum: ['net_30', 'net_60', 'net_90', 'cod', 'advance'], required: false },
          notes: { type: 'string', required: false },
        },
        required: ['supplier_id', 'items'],
      },
      requires_approval: true,
      handler: async (params) => {
        return { po_id: `po_${Date.now()}`, status: 'draft', message: 'Purchase order created' };
      },
    });

    this.registerTool({
      name: 'compare_quotes',
      display_name: 'Compare Quotes',
      description: 'Compare multiple quotes for the same requirement',
      category: ToolCategory.ANALYSIS,
      risk_level: ToolRiskLevel.LOW,
      parameters_schema: {
        type: 'object',
        properties: {
          quote_ids: { type: 'array', items: { type: 'string' }, description: 'Quote IDs to compare', required: true },
          criteria: {
            type: 'array',
            items: { type: 'string', enum: ['price', 'delivery_time', 'quality', 'payment_terms', 'supplier_rating'] },
            description: 'Comparison criteria',
            required: false,
          },
        },
        required: ['quote_ids'],
      },
      handler: async (params) => {
        return { comparison: {}, recommendation: '', message: 'Quotes compared' };
      },
    });

    this.registerTool({
      name: 'match_suppliers',
      display_name: 'Match Suppliers',
      description: 'Find best matching suppliers for a requirement',
      category: ToolCategory.ANALYSIS,
      risk_level: ToolRiskLevel.LOW,
      parameters_schema: {
        type: 'object',
        properties: {
          requirements: {
            type: 'object',
            properties: {
              category: { type: 'string', required: true },
              specifications: { type: 'object', required: false },
              quantity: { type: 'number', required: false },
              location: { type: 'string', required: false },
              budget_range: { type: 'object', properties: { min: { type: 'number' }, max: { type: 'number' } }, required: false },
              certifications_required: { type: 'array', items: { type: 'string' }, required: false },
            },
            required: ['category'],
          },
          weights: {
            type: 'object',
            properties: {
              price: { type: 'number', default: 0.4 },
              quality: { type: 'number', default: 0.3 },
              delivery: { type: 'number', default: 0.2 },
              rating: { type: 'number', default: 0.1 },
            },
            required: false,
          },
          limit: { type: 'number', default: 10 },
        },
        required: ['requirements'],
      },
      handler: async (params) => {
        return { matches: [], message: 'Supplier matching completed' };
      },
    });

    this.registerTool({
      name: 'analyze_risk',
      display_name: 'Analyze Risk',
      description: 'Analyze risk for a supplier, order, or transaction',
      category: ToolCategory.ANALYSIS,
      risk_level: ToolRiskLevel.LOW,
      parameters_schema: {
        type: 'object',
        properties: {
          entity_type: { type: 'string', enum: ['supplier', 'order', 'transaction', 'contract'], required: true },
          entity_id: { type: 'string', required: true },
          risk_factors: {
            type: 'array',
            items: { type: 'string', enum: ['financial', 'operational', 'compliance', 'reputation', 'geopolitical', 'cybersecurity'] },
            required: false,
          },
        },
        required: ['entity_type', 'entity_id'],
      },
      handler: async (params) => {
        return { risk_score: 0.3, risk_level: 'low', factors: [], message: 'Risk analysis completed' };
      },
    });

    this.registerTool({
      name: 'negotiate_terms',
      display_name: 'Negotiate Terms',
      description: 'Negotiate better terms with a supplier',
      category: ToolCategory.COMMUNICATION,
      risk_level: ToolRiskLevel.MEDIUM,
      parameters_schema: {
        type: 'object',
        properties: {
          quote_id: { type: 'string', required: true },
          target_price: { type: 'number', required: true },
          target_terms: {
            type: 'object',
            properties: {
              payment_terms: { type: 'string', required: false },
              delivery_time: { type: 'number', required: false },
              warranty_period: { type: 'number', required: false },
            },
            required: false,
          },
          max_rounds: { type: 'number', default: 3 },
          strategy: { type: 'string', enum: ['aggressive', 'collaborative', 'competitive'], default: 'collaborative' },
        },
        required: ['quote_id', 'target_price'],
      },
      requires_approval: true,
      handler: async (params) => {
        return { negotiation_id: `neg_${Date.now()}`, status: 'initiated', message: 'Negotiation started' };
      },
    });

    this.registerTool({
      name: 'optimize_inventory',
      display_name: 'Optimize Inventory',
      description: 'Optimize inventory levels and reorder points',
      category: ToolCategory.ANALYSIS,
      risk_level: ToolRiskLevel.LOW,
      parameters_schema: {
        type: 'object',
        properties: {
          warehouse_id: { type: 'string', required: false },
          product_ids: { type: 'array', items: { type: 'string' }, required: false },
          optimization_goals: {
            type: 'array',
            items: { type: 'string', enum: ['minimize_cost', 'minimize_stockouts', 'maximize_turnover', 'balance'] },
            default: ['balance'],
          },
          forecast_horizon_days: { type: 'number', default: 90 },
        },
        required: [],
      },
      handler: async (params) => {
        return { recommendations: [], message: 'Inventory optimization completed' };
      },
    });

    this.registerTool({
      name: 'forecast_demand',
      display_name: 'Forecast Demand',
      description: 'Forecast demand for products',
      category: ToolCategory.ANALYSIS,
      risk_level: ToolRiskLevel.LOW,
      parameters_schema: {
        type: 'object',
        properties: {
          product_ids: { type: 'array', items: { type: 'string' }, required: true },
          horizon_days: { type: 'number', default: 90 },
          method: { type: 'string', enum: ['prophet', 'arima', 'lstm', 'ensemble'], default: 'ensemble' },
          include_seasonality: { type: 'boolean', default: true },
          confidence_interval: { type: 'number', default: 0.95 },
        },
        required: ['product_ids'],
      },
      handler: async (params) => {
        return { forecasts: [], message: 'Demand forecast completed' };
      },
    });

    this.registerTool({
      name: 'send_notification',
      display_name: 'Send Notification',
      description: 'Send notification to users or channels',
      category: ToolCategory.COMMUNICATION,
      risk_level: ToolRiskLevel.LOW,
      parameters_schema: {
        type: 'object',
        properties: {
          recipients: { type: 'array', items: { type: 'string' }, description: 'User IDs or channel IDs', required: true },
          subject: { type: 'string', required: true },
          message: { type: 'string', required: true },
          priority: { type: 'string', enum: ['low', 'normal', 'high', 'urgent'], default: 'normal' },
          channels: { type: 'array', items: { type: 'string', enum: ['in_app', 'email', 'sms', 'push'] }, default: ['in_app'] },
        },
        required: ['recipients', 'subject', 'message'],
      },
      handler: async (params) => {
        return { notification_ids: [], message: 'Notifications sent' };
      },
    });

    this.registerTool({
      name: 'generate_report',
      display_name: 'Generate Report',
      description: 'Generate procurement or analytics report',
      category: ToolCategory.DATA_QUERY,
      risk_level: ToolRiskLevel.LOW,
      parameters_schema: {
        type: 'object',
        properties: {
          report_type: { type: 'string', enum: ['spend_analysis', 'supplier_performance', 'inventory_status', 'order_tracking', 'custom'], required: true },
          filters: { type: 'object', required: false },
          date_range: {
            type: 'object',
            properties: {
              start: { type: 'string', format: 'date', required: true },
              end: { type: 'string', format: 'date', required: true },
            },
            required: true,
          },
          format: { type: 'string', enum: ['pdf', 'excel', 'csv', 'json'], default: 'pdf' },
        },
        required: ['report_type', 'date_range'],
      },
      handler: async (params) => {
        return { report_id: `rpt_${Date.now()}`, download_url: '', message: 'Report generated' };
      },
    });

    this.registerTool({
      name: 'create_contract',
      display_name: 'Create Contract',
      description: 'Create a new contract from template',
      category: ToolCategory.DATA_MUTATION,
      risk_level: ToolRiskLevel.HIGH,
      parameters_schema: {
        type: 'object',
        properties: {
          template_id: { type: 'string', required: true },
          counterparty_id: { type: 'string', required: true },
          variables: { type: 'object', description: 'Template variables', required: true },
          effective_date: { type: 'string', format: 'date', required: false },
          expiration_date: { type: 'string', format: 'date', required: false },
        },
        required: ['template_id', 'counterparty_id', 'variables'],
      },
      requires_approval: true,
      handler: async (params) => {
        return { contract_id: `ctr_${Date.now()}`, status: 'draft', message: 'Contract created' };
      },
    });
  }

  registerTool(definition: Partial<AgentToolEntity> & { handler: ToolHandler }): void {
    const { handler, ...toolDef } = definition;

    const tool = this.toolRepo.create({
      ...toolDef,
      is_active: true,
      version: 1,
    } as AgentToolEntity);

    this.tools.set(tool.name, {
      definition: tool,
      handler,
    });

    this.handlers.set(tool.name, handler);
    this.logger.log(`Registered tool: ${tool.name}`);
  }

  async registerToolPersistent(definition: Partial<AgentToolEntity> & { handler: ToolHandler }): Promise<AgentToolEntity> {
    const { handler, ...toolDef } = definition;

    const tool = await this.toolRepo.save(this.toolRepo.create({
      ...toolDef,
      is_active: true,
      version: 1,
    } as AgentToolEntity));

    this.tools.set(tool.name, {
      definition: tool,
      handler,
    });

    this.handlers.set(tool.name, handler);
    this.logger.log(`Registered persistent tool: ${tool.name}`);

    return tool;
  }

  getTool(name: string): AgentToolEntity | null {
    return this.tools.get(name)?.definition || null;
  }

  getToolDefinition(name: string): RegisteredTool | null {
    return this.tools.get(name) || null;
  }

  getAllTools(): AgentToolEntity[] {
    return Array.from(this.tools.values()).map(t => t.definition);
  }

  getToolsByCategory(category: ToolCategory): AgentToolEntity[] {
    return this.getAllTools().filter(t => t.category === category);
  }

  async executeTool(
    name: string,
    parameters: Record<string, any>,
    context: { organizationId: string; userId: string }
  ): Promise<any> {
    const registeredTool = this.tools.get(name);
    if (!registeredTool) {
      throw new Error(`Tool ${name} not found`);
    }

    const tool = registeredTool.definition;

    // Validate parameters
    this.validateParameters(tool.parameters_schema, parameters);

    // Check rate limits
    await this.checkRateLimits(tool, context);

    // Execute handler
    try {
      this.logger.debug(`Executing tool: ${name}`);
      const result = await registeredTool.handler(parameters, context);

      // Emit event
      this.eventEmitter.emit('ai-agent.tool.executed', {
        toolName: name,
        organizationId: context.organizationId,
        userId: context.userId,
        success: true,
      });

      return result;
    } catch (error) {
      this.eventEmitter.emit('ai-agent.tool.executed', {
        toolName: name,
        organizationId: context.organizationId,
        userId: context.userId,
        success: false,
        error: error.message,
      });
      throw error;
    }
  }

  private validateParameters(schema: any, parameters: Record<string, any>): void {
    if (!schema) return;

    // Check required fields
    for (const required of schema.required || []) {
      if (!(required in parameters)) {
        throw new Error(`Missing required parameter: ${required}`);
      }
    }

    // Type validation (simplified)
    for (const [key, value] of Object.entries(parameters)) {
      const propSchema = schema.properties?.[key];
      if (propSchema) {
        if (propSchema.type === 'number' && typeof value !== 'number') {
          throw new Error(`Parameter ${key} must be a number`);
        }
        if (propSchema.type === 'string' && typeof value !== 'string') {
          throw new Error(`Parameter ${key} must be a string`);
        }
        if (propSchema.type === 'boolean' && typeof value !== 'boolean') {
          throw new Error(`Parameter ${key} must be a boolean`);
        }
        if (propSchema.type === 'array' && !Array.isArray(value)) {
          throw new Error(`Parameter ${key} must be an array`);
        }
        if (propSchema.enum && !propSchema.enum.includes(value)) {
          throw new Error(`Parameter ${key} must be one of: ${propSchema.enum.join(', ')}`);
        }
      }
    }
  }

  private async checkRateLimits(tool: AgentToolEntity, context: { organizationId: string; userId: string }): Promise<void> {
    if (!tool.rate_limits) return;

    // In real implementation, check against Redis or database
    // For now, just log
    this.logger.debug(`Rate limit check for ${tool.name} (org: ${context.organizationId})`);
  }

  private getDefaultHandler(tool: AgentToolEntity): ToolHandler {
    return async (params, context) => {
      this.logger.warn(`Using default handler for ${tool.name}`);
      return { message: `Tool ${tool.name} executed with default handler`, params };
    };
  }

  async updateTool(name: string, updates: Partial<AgentToolEntity>): Promise<AgentToolEntity | null> {
    const tool = this.tools.get(name);
    if (!tool) return null;

    Object.assign(tool.definition, updates, { version: tool.definition.version + 1 });
    await this.toolRepo.save(tool.definition);
    return tool.definition;
  }

  async deactivateTool(name: string): Promise<boolean> {
    const tool = this.tools.get(name);
    if (!tool) return false;

    tool.definition.is_active = false;
    tool.definition.deprecated_at = new Date();
    await this.toolRepo.save(tool.definition);
    this.tools.delete(name);
    this.handlers.delete(name);
    return true;
  }

  async getToolUsageStats(name: string): Promise<{
    total_calls: number;
    successful_calls: number;
    failed_calls: number;
    avg_execution_time_ms: number;
    last_used: Date | null;
  }> {
    // In real implementation, query from metrics/analytics
    return {
      total_calls: 0,
      successful_calls: 0,
      failed_calls: 0,
      avg_execution_time_ms: 0,
      last_used: null,
    };
  }
}