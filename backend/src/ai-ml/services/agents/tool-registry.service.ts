import { Injectable, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AiAgentEntity } from '../../entities/agent/ai-agent.entity';

export interface ToolDefinition {
  name: string;
  description: string;
  parameters: {
    type: 'object';
    properties: Record<string, any>;
    required: string[];
  };
  category: string;
  riskLevel: 'low' | 'medium' | 'high';
  estimatedCost: number;
  requiresApproval: boolean;
  rateLimit?: { requests: number; windowMs: number };
  handler: ToolHandler;
  metadata?: Record<string, any>;
}

export type ToolHandler = (parameters: Record<string, any>, context: ToolContext) => Promise<ToolResult>;

export interface ToolContext {
  organizationId: string;
  userId: string;
  executionId: string;
  agentId: string;
  metadata?: Record<string, any>;
}

export interface ToolResult {
  success: boolean;
  result?: any;
  error?: string;
  tokensUsed?: number;
  metadata?: Record<string, any>;
}

export interface RegisteredTool {
  definition: ToolDefinition;
  agentIds: string[];
  global: boolean;
  enabled: boolean;
  usageCount: number;
  lastUsed: Date;
  avgDurationMs: number;
  successRate: number;
}

@Injectable()
export class ToolRegistryService implements OnModuleInit {
  private tools: Map<string, RegisteredTool> = new Map();
  private agentToolMap: Map<string, Set<string>> = new Map();

  constructor(
    @InjectRepository(AiAgentEntity)
    private readonly agentRepository: Repository<AiAgentEntity>,
  ) {}

  async onModuleInit() {
    await this.registerCoreTools();
    await this.loadAgentTools();
  }

  private async registerCoreTools() {
    // Procurement Tools
    this.registerTool({
      name: 'create_purchase_order',
      description: 'Create a new purchase order with line items, supplier, and delivery details',
      parameters: {
        type: 'object',
        properties: {
          supplierId: { type: 'string', description: 'Supplier organization ID' },
          lineItems: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                productId: { type: 'string' },
                quantity: { type: 'number' },
                unitPrice: { type: 'number' },
                taxRate: { type: 'number' },
                description: { type: 'string' },
              },
              required: ['productId', 'quantity', 'unitPrice'],
            },
          },
          deliveryDate: { type: 'string', format: 'date' },
          paymentTerms: { type: 'string', enum: ['net_15', 'net_30', 'net_45', 'net_60', 'cod'] },
          notes: { type: 'string' },
        },
        required: ['supplierId', 'lineItems'],
      },
      category: 'procurement',
      riskLevel: 'high',
      estimatedCost: 1000,
      requiresApproval: true,
      handler: async (params, ctx) => {
        // Integration with procurement module
        return { success: true, result: { poId: `po_${Date.now()}`, status: 'created' } };
      },
    });

    this.registerTool({
      name: 'send_rfq',
      description: 'Send a Request for Quote to one or more suppliers',
      parameters: {
        type: 'object',
        properties: {
          productIds: { type: 'array', items: { type: 'string' } },
          supplierIds: { type: 'array', items: { type: 'string' } },
          quantity: { type: 'number' },
          requiredBy: { type: 'string', format: 'date' },
          specifications: { type: 'object' },
          message: { type: 'string' },
        },
        required: ['productIds', 'supplierIds', 'quantity'],
      },
      category: 'procurement',
      riskLevel: 'medium',
      estimatedCost: 500,
      requiresApproval: false,
      handler: async (params, ctx) => {
        return { success: true, result: { rfqId: `rfq_${Date.now()}`, sentTo: params.supplierIds.length } };
      },
    });

    this.registerTool({
      name: 'analyze_quote',
      description: 'Analyze supplier quotes and compare against requirements',
      parameters: {
        type: 'object',
        properties: {
          quoteIds: { type: 'array', items: { type: 'string' } },
          criteria: {
            type: 'array',
            items: { type: 'string', enum: ['price', 'delivery', 'quality', 'payment_terms', 'total_cost'] },
          },
          weights: { type: 'object' },
        },
        required: ['quoteIds'],
      },
      category: 'procurement',
      riskLevel: 'low',
      estimatedCost: 200,
      requiresApproval: false,
      handler: async (params, ctx) => {
        return { success: true, result: { analysis: 'comparison_matrix', recommendedQuote: params.quoteIds[0] } };
      },
    });

    // Inventory Tools
    this.registerTool({
      name: 'check_stock',
      description: 'Check current stock levels for products across warehouses',
      parameters: {
        type: 'object',
        properties: {
          productIds: { type: 'array', items: { type: 'string' } },
          warehouseIds: { type: 'array', items: { type: 'string' } },
          includeReserved: { type: 'boolean', default: true },
          includeIncoming: { type: 'boolean', default: true },
        },
        required: ['productIds'],
      },
      category: 'inventory',
      riskLevel: 'low',
      estimatedCost: 50,
      requiresApproval: false,
      handler: async (params, ctx) => {
        return { success: true, result: { stockLevels: [] } };
      },
    });

    this.registerTool({
      name: 'create_stock_transfer',
      description: 'Create a stock transfer between warehouses',
      parameters: {
        type: 'object',
        properties: {
          fromWarehouseId: { type: 'string' },
          toWarehouseId: { type: 'string' },
          items: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                productId: { type: 'string' },
                quantity: { type: 'number' },
                lotId: { type: 'string' },
              },
              required: ['productId', 'quantity'],
            },
          },
          priority: { type: 'string', enum: ['normal', 'urgent', 'emergency'] },
        },
        required: ['fromWarehouseId', 'toWarehouseId', 'items'],
      },
      category: 'inventory',
      riskLevel: 'medium',
      estimatedCost: 300,
      requiresApproval: false,
      handler: async (params, ctx) => {
        return { success: true, result: { transferId: `transfer_${Date.now()}` } };
      },
    });

    this.registerTool({
      name: 'initiate_replenishment',
      description: 'Initiate automated replenishment based on reorder points',
      parameters: {
        type: 'object',
        properties: {
          warehouseId: { type: 'string' },
          productIds: { type: 'array', items: { type: 'string' } },
          autoApprove: { type: 'boolean', default: false },
        },
        required: ['warehouseId'],
      },
      category: 'inventory',
      riskLevel: 'medium',
      estimatedCost: 400,
      requiresApproval: true,
      handler: async (params, ctx) => {
        return { success: true, result: { replenishmentOrders: [] } };
      },
    });

    // Financial Tools
    this.registerTool({
      name: 'create_invoice',
      description: 'Create a new invoice for a purchase order or supplier',
      parameters: {
        type: 'object',
        properties: {
          supplierId: { type: 'string' },
          poId: { type: 'string' },
          lineItems: { type: 'array' },
          invoiceDate: { type: 'string', format: 'date' },
          dueDate: { type: 'string', format: 'date' },
          taxRate: { type: 'number' },
        },
        required: ['supplierId', 'lineItems'],
      },
      category: 'financial',
      riskLevel: 'high',
      estimatedCost: 500,
      requiresApproval: true,
      handler: async (params, ctx) => {
        return { success: true, result: { invoiceId: `inv_${Date.now()}` } };
      },
    });

    this.registerTool({
      name: 'process_payment',
      description: 'Process a payment to a supplier',
      parameters: {
        type: 'object',
        properties: {
          invoiceId: { type: 'string' },
          amount: { type: 'number' },
          method: { type: 'string', enum: ['bank_transfer', 'upi', 'card', 'cheque', 'razorpay'] },
          reference: { type: 'string' },
          bankAccountId: { type: 'string' },
        },
        required: ['invoiceId', 'amount', 'method'],
      },
      category: 'financial',
      riskLevel: 'high',
      estimatedCost: 1000,
      requiresApproval: true,
      handler: async (params, ctx) => {
        return { success: true, result: { paymentId: `pay_${Date.now()}`, status: 'processing' } };
      },
    });

    this.registerTool({
      name: 'get_financial_report',
      description: 'Generate financial reports (P&L, balance sheet, cash flow, aging)',
      parameters: {
        type: 'object',
        properties: {
          reportType: { type: 'string', enum: ['pnl', 'balance_sheet', 'cash_flow', 'aging', 'budget_variance'] },
          period: { type: 'string', enum: ['monthly', 'quarterly', 'yearly', 'custom'] },
          startDate: { type: 'string', format: 'date' },
          endDate: { type: 'string', format: 'date' },
          format: { type: 'string', enum: ['json', 'pdf', 'excel'] },
        },
        required: ['reportType'],
      },
      category: 'financial',
      riskLevel: 'low',
      estimatedCost: 100,
      requiresApproval: false,
      handler: async (params, ctx) => {
        return { success: true, result: { reportUrl: '/reports/generated.pdf' } };
      },
    });

    // Analytics Tools
    this.registerTool({
      name: 'generate_forecast',
      description: 'Generate demand forecast using AI models',
      parameters: {
        type: 'object',
        properties: {
          productIds: { type: 'array', items: { type: 'string' } },
          horizonDays: { type: 'number', minimum: 7, maximum: 365 },
          method: { type: 'string', enum: ['arima', 'prophet', 'lstm', 'xgboost', 'auto'] },
          includeSeasonality: { type: 'boolean', default: true },
          confidenceLevel: { type: 'number', minimum: 0.8, maximum: 0.99 },
        },
        required: ['productIds', 'horizonDays'],
      },
      category: 'analytics',
      riskLevel: 'low',
      estimatedCost: 200,
      requiresApproval: false,
      handler: async (params, ctx) => {
        return { success: true, result: { forecastId: `fc_${Date.now()}`, predictions: [] } };
      },
    });

    this.registerTool({
      name: 'assess_supplier_risk',
      description: 'Assess supplier risk across financial, operational, compliance, and geopolitical dimensions',
      parameters: {
        type: 'object',
        properties: {
          supplierIds: { type: 'array', items: { type: 'string' } },
          includeFinancial: { type: 'boolean', default: true },
          includeOperational: { type: 'boolean', default: true },
          includeCompliance: { type: 'boolean', default: true },
          includeGeopolitical: { type: 'boolean', default: true },
        },
        required: ['supplierIds'],
      },
      category: 'analytics',
      riskLevel: 'low',
      estimatedCost: 300,
      requiresApproval: false,
      handler: async (params, ctx) => {
        return { success: true, result: { assessments: [] } };
      },
    });

    this.registerTool({
      name: 'optimize_inventory',
      description: 'Optimize inventory levels using AI-driven recommendations',
      parameters: {
        type: 'object',
        properties: {
          warehouseId: { type: 'string' },
          productIds: { type: 'array', items: { type: 'string' } },
          serviceLevelTarget: { type: 'number', minimum: 0.9, maximum: 0.999 },
          holdingCostRate: { type: 'number' },
          orderingCost: { type: 'number' },
        },
        required: ['warehouseId'],
      },
      category: 'analytics',
      riskLevel: 'medium',
      estimatedCost: 400,
      requiresApproval: false,
      handler: async (params, ctx) => {
        return { success: true, result: { recommendations: [] } };
      },
    });

    // Document Intelligence Tools
    this.registerTool({
      name: 'extract_document_data',
      description: 'Extract structured data from documents (invoices, quotes, contracts, POs)',
      parameters: {
        type: 'object',
        properties: {
          documentId: { type: 'string' },
          documentType: { type: 'string', enum: ['invoice', 'quote', 'contract', 'po', 'delivery_note', 'certificate'] },
          fieldsToExtract: { type: 'array', items: { type: 'string' } },
          useCustomModel: { type: 'string' },
        },
        required: ['documentId', 'documentType'],
      },
      category: 'document_intelligence',
      riskLevel: 'low',
      estimatedCost: 150,
      requiresApproval: false,
      handler: async (params, ctx) => {
        return { success: true, result: { extractedData: {} } };
      },
    });

    this.registerTool({
      name: 'verify_document',
      description: 'Verify document authenticity and compliance',
      parameters: {
        type: 'object',
        properties: {
          documentId: { type: 'string' },
          checks: {
            type: 'array',
            items: { type: 'string', enum: ['signature', 'tax_compliance', 'company_registration', 'bank_details', 'three_way_match'] },
          },
        },
        required: ['documentId'],
      },
      category: 'document_intelligence',
      riskLevel: 'medium',
      estimatedCost: 250,
      requiresApproval: false,
      handler: async (params, ctx) => {
        return { success: true, result: { verificationResults: {} } };
      },
    });

    // Communication Tools
    this.registerTool({
      name: 'send_notification',
      description: 'Send notification to users via email, in-app, or push',
      parameters: {
        type: 'object',
        properties: {
          recipientIds: { type: 'array', items: { type: 'string' } },
          channel: { type: 'string', enum: ['email', 'in_app', 'push', 'sms', 'whatsapp'] },
          subject: { type: 'string' },
          body: { type: 'string' },
          priority: { type: 'string', enum: ['low', 'normal', 'high', 'urgent'] },
          templateId: { type: 'string' },
          templateData: { type: 'object' },
        },
        required: ['recipientIds', 'channel', 'subject', 'body'],
      },
      category: 'communication',
      riskLevel: 'low',
      estimatedCost: 10,
      requiresApproval: false,
      handler: async (params, ctx) => {
        return { success: true, result: { notificationIds: [] } };
      },
    });

    this.registerTool({
      name: 'create_chat_thread',
      description: 'Create a new chat thread with suppliers or team members',
      parameters: {
        type: 'object',
        properties: {
          participantIds: { type: 'array', items: { type: 'string' } },
          subject: { type: 'string' },
          initialMessage: { type: 'string' },
          contextType: { type: 'string', enum: ['inquiry', 'quote', 'order', 'dispute', 'general'] },
          contextId: { type: 'string' },
        },
        required: ['participantIds', 'subject', 'initialMessage'],
      },
      category: 'communication',
      riskLevel: 'low',
      estimatedCost: 20,
      requiresApproval: false,
      handler: async (params, ctx) => {
        return { success: true, result: { threadId: `chat_${Date.now()}` } };
      },
    });

    // Knowledge Base Tools
    this.registerTool({
      name: 'query_knowledge_base',
      description: 'Query organizational knowledge base for policies, procedures, and historical data',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string' },
          knowledgeBaseIds: { type: 'array', items: { type: 'string' } },
          topK: { type: 'number', default: 5 },
          threshold: { type: 'number', default: 0.7 },
        },
        required: ['query'],
      },
      category: 'knowledge',
      riskLevel: 'low',
      estimatedCost: 50,
      requiresApproval: false,
      handler: async (params, ctx) => {
        return { success: true, result: { results: [] } };
      },
    });

    this.registerTool({
      name: 'add_to_knowledge_base',
      description: 'Add document or information to knowledge base',
      parameters: {
        type: 'object',
        properties: {
          knowledgeBaseId: { type: 'string' },
          title: { type: 'string' },
          content: { type: 'string' },
          sourceType: { type: 'string', enum: ['document', 'policy', 'procedure', 'faq', 'meeting_notes'] },
          tags: { type: 'array', items: { type: 'string' } },
          metadata: { type: 'object' },
        },
        required: ['knowledgeBaseId', 'title', 'content'],
      },
      category: 'knowledge',
      riskLevel: 'low',
      estimatedCost: 100,
      requiresApproval: false,
      handler: async (params, ctx) => {
        return { success: true, result: { documentId: `doc_${Date.now()}` } };
      },
    });

    // Web Search & External API Tools
    this.registerTool({
      name: 'search_web',
      description: 'Search the web for current information, market prices, supplier info',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string' },
          numResults: { type: 'number', default: 10 },
          sources: { type: 'array', items: { type: 'string' } },
          recencyDays: { type: 'number', default: 30 },
        },
        required: ['query'],
      },
      category: 'external',
      riskLevel: 'low',
      estimatedCost: 10,
      requiresApproval: false,
      handler: async (params, ctx) => {
        return { success: true, result: { results: [] } };
      },
    });

    this.registerTool({
      name: 'get_market_price',
      description: 'Get current market price for commodities, raw materials, or finished goods',
      parameters: {
        type: 'object',
        properties: {
          commodity: { type: 'string' },
          grade: { type: 'string' },
          region: { type: 'string' },
          currency: { type: 'string', default: 'INR' },
        },
        required: ['commodity'],
      },
      category: 'external',
      riskLevel: 'low',
      estimatedCost: 50,
      requiresApproval: false,
      handler: async (params, ctx) => {
        return { success: true, result: { price: 0, currency: 'INR', source: 'market_data', timestamp: new Date() } };
      },
    });

    // Utility Tools
    this.registerTool({
      name: 'calculate',
      description: 'Perform mathematical calculations, financial formulas, unit conversions',
      parameters: {
        type: 'object',
        properties: {
          expression: { type: 'string' },
          variables: { type: 'object' },
          precision: { type: 'number', default: 2 },
        },
        required: ['expression'],
      },
      category: 'utility',
      riskLevel: 'low',
      estimatedCost: 1,
      requiresApproval: false,
      handler: async (params, ctx) => {
        try {
          // Safe evaluation - in production use a proper math parser
          const result = eval(params.expression.replace(/[^0-9+\-*/().\s]/g, ''));
          return { success: true, result: { value: Number(result.toFixed(params.precision)) } };
        } catch (e) {
          return { success: false, error: 'Invalid expression' };
        }
      },
    });

    this.registerTool({
      name: 'format_date',
      description: 'Format dates, calculate durations, handle timezones',
      parameters: {
        type: 'object',
        properties: {
          date: { type: 'string' },
          format: { type: 'string' },
          timezone: { type: 'string', default: 'UTC' },
          operation: { type: 'string', enum: ['format', 'add_days', 'diff_days', 'start_of_month', 'end_of_month'] },
          value: { type: 'number' },
        },
        required: ['date', 'operation'],
      },
      category: 'utility',
      riskLevel: 'low',
      estimatedCost: 1,
      requiresApproval: false,
      handler: async (params, ctx) => {
        const date = new Date(params.date);
        let result: any;
        switch (params.operation) {
          case 'format': result = date.toLocaleDateString('en-IN', { dateStyle: 'full' }); break;
          case 'add_days': result = new Date(date.getTime() + (params.value || 0) * 86400000).toISOString(); break;
          case 'diff_days': result = Math.floor((Date.now() - date.getTime()) / 86400000); break;
          case 'start_of_month': result = new Date(date.getFullYear(), date.getMonth(), 1).toISOString(); break;
          case 'end_of_month': result = new Date(date.getFullYear(), date.getMonth() + 1, 0).toISOString(); break;
        }
        return { success: true, result: { value: result } };
      },
    });

    this.registerTool({
      name: 'generate_report',
      description: 'Generate formatted reports from data',
      parameters: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          data: { type: 'array' },
          template: { type: 'string', enum: ['table', 'summary', 'detailed', 'dashboard'] },
          format: { type: 'string', enum: ['markdown', 'html', 'pdf', 'excel'] },
          sections: { type: 'array' },
        },
        required: ['title', 'data'],
      },
      category: 'utility',
      riskLevel: 'low',
      estimatedCost: 50,
      requiresApproval: false,
      handler: async (params, ctx) => {
        return { success: true, result: { report: 'Generated report content' } };
      },
    });
  }

  registerTool(tool: ToolDefinition) {
    const registered: RegisteredTool = {
      definition: tool,
      agentIds: [],
      global: true,
      enabled: true,
      usageCount: 0,
      lastUsed: new Date(),
      avgDurationMs: 0,
      successRate: 1,
    };
    this.tools.set(tool.name, registered);
  }

  private async loadAgentTools() {
    const agents = await this.agentRepository.find();
    for (const agent of agents) {
      if (agent.tools && Array.isArray(agent.tools)) {
        const toolNames = agent.tools.map(t => t.name);
        this.agentToolMap.set(agent.id, new Set(toolNames));
        for (const toolName of toolNames) {
          const tool = this.tools.get(toolName);
          if (tool) {
            tool.agentIds.push(agent.id);
          }
        }
      }
    }
  }

  getTool(name: string): RegisteredTool | undefined {
    return this.tools.get(name);
  }

  getAllTools(): RegisteredTool[] {
    return Array.from(this.tools.values()).filter(t => t.enabled);
  }

  getAvailableTools(agentId: string): string[] {
    const agentTools = this.agentToolMap.get(agentId);
    if (!agentTools) return Array.from(this.tools.keys()).filter(t => this.tools.get(t)!.global);

    return Array.from(this.tools.entries())
      .filter(([name, tool]) => tool.enabled && (tool.global || agentTools.has(name)))
      .map(([name]) => name);
  }

  getToolDefinitions(agentId: string): any[] {
    return this.getAvailableTools(agentId)
      .map(name => this.tools.get(name)!.definition)
      .map(def => ({
        type: 'function',
        function: {
          name: def.name,
          description: def.description,
          parameters: def.parameters,
        },
      }));
  }

  async executeTool(name: string, parameters: Record<string, any>, context: ToolContext): Promise<ToolResult> {
    const tool = this.tools.get(name);
    if (!tool || !tool.enabled) {
      return { success: false, error: `Tool ${name} not found or disabled` };
    }

    const startTime = Date.now();
    try {
      const result = await tool.definition.handler(parameters, context);
      const duration = Date.now() - startTime;

      // Update stats
      tool.usageCount++;
      tool.lastUsed = new Date();
      tool.avgDurationMs = (tool.avgDurationMs * (tool.usageCount - 1) + duration) / tool.usageCount;
      tool.successRate = (tool.successRate * (tool.usageCount - 1) + (result.success ? 1 : 0)) / tool.usageCount;

      return result;
    } catch (error) {
      const duration = Date.now() - startTime;
      tool.usageCount++;
      tool.avgDurationMs = (tool.avgDurationMs * (tool.usageCount - 1) + duration) / tool.usageCount;
      tool.successRate = (tool.successRate * (tool.usageCount - 1) + 0) / tool.usageCount;

      return { success: false, error: error.message };
    }
  }

  async registerAgentTool(agentId: string, toolName: string, config?: any) {
    const tool = this.tools.get(toolName);
    if (!tool) throw new Error(`Tool ${toolName} not registered`);

    const agentTools = this.agentToolMap.get(agentId) || new Set();
    agentTools.add(toolName);
    this.agentToolMap.set(agentId, agentTools);

    if (!tool.agentIds.includes(agentId)) {
      tool.agentIds.push(agentId);
    }
  }

  async unregisterAgentTool(agentId: string, toolName: string) {
    const agentTools = this.agentToolMap.get(agentId);
    if (agentTools) {
      agentTools.delete(toolName);
    }

    const tool = this.tools.get(toolName);
    if (tool) {
      tool.agentIds = tool.agentIds.filter(id => id !== agentId);
    }
  }

  getToolStats(): any[] {
    return Array.from(this.tools.entries()).map(([name, tool]) => ({
      name,
      category: tool.definition.category,
      usageCount: tool.usageCount,
      successRate: tool.successRate,
      avgDurationMs: tool.avgDurationMs,
      lastUsed: tool.lastUsed,
      enabled: tool.enabled,
    }));
  }
}