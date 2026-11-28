import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { randomUUID } from 'crypto';
import { AiConversationEntity, ConversationType } from '../entities/ai-conversation.entity';
import { AiMessageEntity, MessageRole, MessageType } from '../entities/ai-message.entity';
import { AiWorkflowEntity, WorkflowStatus } from '../entities/ai-workflow.entity';
import { AiWorkflowStepEntity, WorkflowStepType, WorkflowStepStatus } from '../entities/ai-workflow-step.entity';
import { AiInsightEntity, InsightType, InsightSeverity, InsightStatus } from '../entities/ai-insight.entity';
import { LlmIntegrationService, LlmRequest } from './llm-integration.service';
import { QuoteParsingService } from './quote-parsing.service';
import { SupplierMatchingService } from './supplier-matching.service';
import { BomAnalysisService } from './bom-analysis.service';
import { WorkflowGenerationService } from './workflow-generation.service';
import { FraudDetectionService } from './fraud-detection.service';
import { PredictiveAnalyticsService } from './predictive-analytics.service';
import { NegotiationService } from './negotiation.service';
import { DocumentProcessingService } from './document-processing.service';
import { Quote } from '../../procurement/entities/quote.entity';
import { QuoteRequest } from '../../procurement/entities/quote-request.entity';
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';
import { Blueprint } from '../../procurement/entities/blueprint.entity';
import { BlueprintItem } from '../../procurement/entities/blueprint-item.entity';
import { InventoryItem, Warehouse } from '../../inventory/entities';
import { PurchaseOrder } from '../../procurement/entities/purchase-order.entity';
import { Shipment } from '../../shipment/entities/shipment.entity';
import { NotificationService } from '../../notifications/services/notification.service';
import { AuditService } from '../../audit/audit.service';

interface OrchestratorResponse {
  content: string;
  structured_data?: Record<string, any>;
  tool_calls?: any[];
  tool_results?: any[];
  token_count: number;
  metadata?: Record<string, any>;
}

interface ToolCall {
  name: string;
  arguments: Record<string, any>;
}

interface ToolResult {
  tool_call_id: string;
  name: string;
  result: any;
}

@Injectable()
export class AiAssistantOrchestrator {
  private readonly logger = new Logger(AiAssistantOrchestrator.name);

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    @InjectRepository(AiConversationEntity)
    private readonly conversationRepo: Repository<AiConversationEntity>,
    @InjectRepository(AiMessageEntity)
    private readonly messageRepo: Repository<AiMessageEntity>,
    @InjectRepository(AiWorkflowEntity)
    private readonly workflowRepo: Repository<AiWorkflowEntity>,
    @InjectRepository(AiWorkflowStepEntity)
    private readonly workflowStepRepo: Repository<AiWorkflowStepEntity>,
    @InjectRepository(AiInsightEntity)
    private readonly insightRepo: Repository<AiInsightEntity>,
    private readonly llmService: LlmIntegrationService,
    private readonly quoteParsing: QuoteParsingService,
    private readonly supplierMatching: SupplierMatchingService,
    private readonly bomAnalysis: BomAnalysisService,
    private readonly workflowGeneration: WorkflowGenerationService,
    private readonly fraudDetection: FraudDetectionService,
    private readonly predictiveAnalytics: PredictiveAnalyticsService,
    private readonly negotiation: NegotiationService,
    private readonly documentProcessing: DocumentProcessingService,
    private readonly notificationService: NotificationService,
    private readonly auditService: AuditService,
  ) {}

  async processMessage(
    conversation: AiConversationEntity,
    userMessage: string,
  ): Promise<OrchestratorResponse> {
    // Get conversation history
    const messages = await this.messageRepo.find({
      where: { conversation_id: conversation.id },
      order: { created_at: 'ASC' },
      take: 20, // Last 20 messages for context
    });

    // Build context based on conversation type
    const context = await this.buildContext(conversation);

    // Prepare system prompt based on conversation type
    const systemPrompt = this.getSystemPrompt(conversation.type, context);

    // Prepare messages for LLM
    const llmMessages = [
      { role: 'system', content: systemPrompt },
      ...messages.map((m) => ({ role: m.role, content: m.content })),
      { role: 'user', content: userMessage },
    ];

    // Get available tools based on assistant capabilities
    const tools = this.getAvailableTools(conversation.assistant);

    // Call LLM
    const modelConfig = await this.getDefaultModel(conversation.assistant_id, 'chat');
    if (!modelConfig) {
      throw new Error('No default model configured for chat');
    }

    const request: LlmRequest = {
      model: modelConfig.model_id,
      messages: llmMessages,
      temperature: 0.7,
      max_tokens: 4096,
      tools,
      tool_choice: 'auto',
    };

    const response = await this.llmService.chatCompletion(modelConfig, request);

    // Handle tool calls
    let toolResults: ToolResult[] = [];
    if (response.tool_calls && response.tool_calls.length > 0) {
      toolResults = await this.executeToolCalls(response.tool_calls, conversation);

      // If there were tool calls, make a follow-up call with results
      const followUpMessages = [
        ...llmMessages,
        { role: 'assistant', content: response.content, tool_calls: response.tool_calls },
        ...toolResults.map((tr) => ({
          role: 'tool',
          content: JSON.stringify(tr.result),
          tool_call_id: tr.tool_call_id,
        })),
      ];

      const followUpRequest: LlmRequest = {
        model: modelConfig.model_id,
        messages: followUpMessages,
        temperature: 0.7,
        max_tokens: 4096,
      };

      const followUpResponse = await this.llmService.chatCompletion(modelConfig, followUpRequest);
      return {
        content: followUpResponse.content,
        tool_calls: response.tool_calls,
        tool_results: toolResults,
        token_count: followUpResponse.usage.total_tokens,
        metadata: { model: modelConfig.model_id, provider: modelConfig.provider },
      };
    }

    return {
      content: response.content,
      token_count: response.usage.total_tokens,
      metadata: { model: modelConfig.model_id, provider: modelConfig.provider },
    };
  }

  private getSystemPrompt(type: ConversationType, context: any): string {
    const basePrompt = `You are an AI Assistant for IndNetGlobal, a B2B procurement and supply chain platform.
You help users with procurement, supplier management, inventory, logistics, and business operations.
You have access to tools for data analysis, supplier matching, quote parsing, BOM analysis, workflow generation, and more.
Always be professional, concise, and actionable.`;

    const typePrompts: Record<ConversationType, string> = {
      [ConversationType.CHAT]: `${basePrompt}
You are in general chat mode. Help the user with any questions about their procurement operations, platform features, or business insights.`,
      [ConversationType.QUOTE_ANALYSIS]: `${basePrompt}
You are analyzing supplier quotes. Help the user compare quotes, extract key terms, identify risks, and make recommendations.
Focus on: pricing, lead times, payment terms, quality requirements, warranties, and total cost of ownership.`,
      [ConversationType.SUPPLIER_MATCHING]: `${basePrompt}
You are helping match BOM components to suitable suppliers. Consider: capabilities, certifications, capacity, reliability, geography, pricing, and lead times.
Use the supplier_matching tool to find and rank suppliers.`,
      [ConversationType.BOM_ANALYSIS]: `${basePrompt}
You are analyzing Bills of Materials. Help identify: cost drivers, single-source risks, substitution opportunities, sourcing gaps, and optimization opportunities.
Use the bom_analysis tool for detailed analysis.`,
      [ConversationType.WORKFLOW_GENERATION]: `${basePrompt}
You are generating automated workflows for procurement, inventory, or operational processes.
Help the user define: triggers, steps, conditions, approvals, notifications, and integrations.
Use the workflow_generation tool to create executable workflows.`,
      [ConversationType.FRAUD_CHECK]: `${basePrompt}
You are performing fraud detection on supplier quotes, invoices, or transactions.
Look for: unusual pricing patterns, duplicate submissions, suspicious supplier behavior, document anomalies.
Use the fraud_detection tool for analysis.`,
      [ConversationType.NEGOTIATION]: `${basePrompt}
You are assisting with supplier negotiations. Provide: negotiation strategies, talking points, concession analysis, BATNA assessment, and counter-offer suggestions.
Use the negotiation tool for scenario modeling.`,
      [ConversationType.DOCUMENT_PROCESSING]: `${basePrompt}
You are processing procurement documents: quotes, POs, invoices, packing lists, certificates, contracts.
Extract: key data, validate compliance, identify discrepancies, and structure for system ingestion.
Use the document_processing tool.`,
      [ConversationType.PREDICTIVE_ANALYSIS]: `${basePrompt}
You are providing predictive analytics for demand forecasting, price trends, supplier risk, inventory optimization, and lead time prediction.
Use the predictive_analytics tool for data-driven forecasts.`,
      [ConversationType.GENERAL]: basePrompt,
    };

    return typePrompts[type] || basePrompt;
  }

  private getAvailableTools(assistant: any): any[] {
    const capabilities = assistant.capabilities || {};
    const tools = [];

    if (capabilities.quote_analysis) {
      tools.push({
        type: 'function',
        function: {
          name: 'analyze_quote',
          description: 'Analyze a supplier quote for pricing, terms, risks, and comparison',
          parameters: {
            type: 'object',
            properties: {
              quote_id: { type: 'string', description: 'Quote ID to analyze' },
              comparison_quotes: { type: 'array', items: { type: 'string' }, description: 'Other quote IDs to compare against' },
            },
            required: ['quote_id'],
          },
        },
      });
    }

    if (capabilities.supplier_matching) {
      tools.push({
        type: 'function',
        function: {
          name: 'match_suppliers',
          description: 'Find and rank suppliers for a component or service',
          parameters: {
            type: 'object',
            properties: {
              component_name: { type: 'string' },
              specifications: { type: 'object' },
              quantity: { type: 'number' },
              target_price: { type: 'number' },
              required_certifications: { type: 'array', items: { type: 'string' } },
              geography: { type: 'string' },
            },
            required: ['component_name'],
          },
        },
      });
    }

    if (capabilities.bom_analysis) {
      tools.push({
        type: 'function',
        function: {
          name: 'analyze_bom',
          description: 'Analyze a Bill of Materials for cost, risk, and sourcing optimization',
          parameters: {
            type: 'object',
            properties: {
              blueprint_id: { type: 'string' },
              include_supplier_matching: { type: 'boolean', default: true },
            },
            required: ['blueprint_id'],
          },
        },
      });
    }

    if (capabilities.workflow_generation) {
      tools.push({
        type: 'function',
        function: {
          name: 'generate_workflow',
          description: 'Generate an automated workflow for a business process',
          parameters: {
            type: 'object',
            properties: {
              process_name: { type: 'string' },
              description: { type: 'string' },
              trigger_type: { type: 'string', enum: ['manual', 'scheduled', 'event', 'webhook'] },
              steps: { type: 'array', items: { type: 'object' } },
            },
            required: ['process_name', 'description'],
          },
        },
      });
    }

    if (capabilities.fraud_detection) {
      tools.push({
        type: 'function',
        function: {
          name: 'check_fraud',
          description: 'Check a quote, invoice, or transaction for fraud indicators',
          parameters: {
            type: 'object',
            properties: {
              document_type: { type: 'string', enum: ['quote', 'invoice', 'po', 'payment'] },
              document_id: { type: 'string' },
              document_data: { type: 'object' },
            },
            required: ['document_type', 'document_id'],
          },
        },
      });
    }

    if (capabilities.predictive_analytics) {
      tools.push({
        type: 'function',
        function: {
          name: 'predict_demand',
          description: 'Forecast demand for a product or component',
          parameters: {
            type: 'object',
            properties: {
              product_id: { type: 'string' },
              horizon_days: { type: 'number', default: 90 },
              include_seasonality: { type: 'boolean', default: true },
            },
            required: ['product_id'],
          },
        },
      });
    }

    return tools;
  }

  private async buildContext(conversation: AiConversationEntity): Promise<any> {
    const orgId = conversation.organization_id;
    const context = conversation.context || {};

    // Fetch relevant org data based on conversation type
    switch (conversation.type) {
      case ConversationType.QUOTE_ANALYSIS:
        context.open_quotes = await this.ds
          .getRepository(Quote)
          .createQueryBuilder('q')
          .leftJoin(QuoteRequest, 'qr', 'qr.id = q.quote_request_id')
          .where('(q.organization_id = :org OR qr.buyer_org_id = :org)', { org: orgId })
          .andWhere('q.status NOT IN (:...done)', { done: ['accepted', 'rejected', 'expired', 'converted', 'cancelled'] })
          .getCount();
        break;

      case ConversationType.SUPPLIER_MATCHING:
        context.supplier_count = await this.ds
          .getRepository(SupplierProfile)
          .count({ where: { org_id: orgId, verification_status: 'verified' } });
        break;

      case ConversationType.BOM_ANALYSIS:
        context.active_blueprints = await this.ds
          .getRepository(Blueprint)
          .count({ where: { organization_id: orgId, status: 'active' } });
        break;

      case ConversationType.PREDICTIVE_ANALYSIS:
        context.low_stock_items = await this.ds
          .createQueryBuilder(InventoryItem, 'it')
          .innerJoin(Warehouse, 'w', 'w.id = it.warehouse_id')
          .where('w.organization_id = :org', { org: orgId })
          .andWhere('it.status IN (:...low)', { low: ['low_stock', 'out_of_stock'] })
          .getCount();
        break;
    }

    return context;
  }

  private async getDefaultModel(assistantId: string, modelType: string) {
    // This would be implemented to fetch the default model for the assistant
    // For now, return a mock
    return null;
  }

  private async executeToolCalls(toolCalls: any[], conversation: AiConversationEntity): Promise<ToolResult[]> {
    const results: ToolResult[] = [];

    for (const toolCall of toolCalls) {
      const { name, arguments: args } = toolCall.function;
      let result: any;

      try {
        switch (name) {
          case 'analyze_quote':
            result = await this.quoteParsing.analyzeQuote(args.quote_id, args.comparison_quotes);
            break;
          case 'match_suppliers':
            result = await this.supplierMatching.findSuppliers(args);
            break;
          case 'analyze_bom':
            result = await this.bomAnalysis.analyzeBlueprint(args.blueprint_id, args.include_supplier_matching);
            break;
          case 'generate_workflow':
            result = await this.workflowGeneration.generateWorkflow(args);
            break;
          case 'check_fraud':
            result = await this.fraudDetection.analyzeDocument({
              document_type: args.document_type,
              document_id: args.document_id,
              document_data: args.document_data,
              organization_id: conversation.organization_id,
            });
            break;
          case 'predict_demand':
            result = await this.predictiveAnalytics.forecastDemand({
              product_id: args.product_id,
              horizon_days: args.horizon_days,
              include_seasonality: args.include_seasonality ?? true,
            });
            break;
          default:
            result = { error: `Unknown tool: ${name}` };
        }
      } catch (error) {
        this.logger.error(`Tool ${name} failed:`, error);
        result = { error: error.message };
      }

      results.push({
        tool_call_id: toolCall.id,
        name,
        result,
      });
    }

    return results;
  }

  async executeWorkflow(
    workflow: AiWorkflowEntity,
    input: Record<string, any> = {},
    triggeredBy: string,
  ): Promise<{ execution_id: string; status: string }> {
    const executionId = randomUUID();
    const persistedSteps = Array.isArray(workflow.steps) ? workflow.steps : [];
    const definitionSteps = Array.isArray(workflow.definition?.steps) ? workflow.definition.steps : [];
    const rawSteps: any[] = persistedSteps.length ? persistedSteps : definitionSteps;
    const typeMap: Record<string, WorkflowStepType> = {
      action: WorkflowStepType.CUSTOM,
      llm_call: WorkflowStepType.AI_PROMPT,
      ai_prompt: WorkflowStepType.AI_PROMPT,
      tool_call: WorkflowStepType.CUSTOM,
      condition: WorkflowStepType.CONDITION,
      loop: WorkflowStepType.LOOP,
      parallel: WorkflowStepType.PARALLEL,
      wait: WorkflowStepType.WAIT,
      api_call: WorkflowStepType.API_CALL,
      database_query: WorkflowStepType.DATABASE_QUERY,
      data_fetch: WorkflowStepType.DATABASE_QUERY,
      transform: WorkflowStepType.TRANSFORM,
      data_transform: WorkflowStepType.TRANSFORM,
      notification: WorkflowStepType.NOTIFICATION,
      approval: WorkflowStepType.APPROVAL,
      human_task: WorkflowStepType.HUMAN_TASK,
      sub_workflow: WorkflowStepType.SUB_WORKFLOW,
      custom: WorkflowStepType.CUSTOM,
    };
    const steps = rawSteps.map((step, index) => {
      const normalizedType = String(step.step_type || step.type || 'custom').toLowerCase();
      return {
        ...step,
        id: step.id || step.step_id || `step-${index + 1}`,
        name: step.name || `Step ${index + 1}`,
        step_type: typeMap[normalizedType] || WorkflowStepType.CUSTOM,
        order_index: Number(step.order_index ?? index),
        config: step.config || {},
        conditions: step.conditions || step.config?.conditions || (Array.isArray(step.config?.rules) ? { rules: step.config.rules } : {}),
        output_mapping: step.output_mapping || {},
        workflow: step.workflow || workflow,
      };
    });
    const startedAt = new Date();
    await this.ds.query(
      `INSERT INTO ai_workflow_executions
       (id, organization_id, workflow_id, triggered_by, status, total_steps, input_data, started_at)
       VALUES ($1, $2, $3, $4, 'running', $5, $6::jsonb, $7)`,
      [executionId, workflow.organization_id, workflow.id, triggeredBy || null, steps.length, JSON.stringify(input), startedAt],
    );
    this.logger.log(`Starting workflow execution ${executionId} for workflow ${workflow.id}`);

    try {
      const context: Record<string, any> = {
        ...input,
        organization_id: workflow.organization_id,
        workflow_id: workflow.id,
        execution_id: executionId,
      };
      const completedParallelGroups = new Set<string>();
      let completedSteps = 0;

      for (const step of steps) {
        if (step.is_parallel) {
          const groupId = step.parallel_group_id || step.id;
          if (completedParallelGroups.has(groupId)) continue;
          const groupSteps = step.parallel_group_id
            ? steps.filter((candidate) => candidate.is_parallel && candidate.parallel_group_id === step.parallel_group_id)
            : [step];
          await Promise.all(groupSteps.map((groupStep) => this.executeStep(groupStep, { ...context })));
          completedParallelGroups.add(groupId);
          completedSteps += groupSteps.length;
          await this.ds.query(
            `UPDATE ai_workflow_executions SET current_step = $1, steps_completed = $2 WHERE id = $3 AND organization_id = $4`,
            [step.name, completedSteps, executionId, workflow.organization_id],
          );
        } else {
          await this.ds.query(
            `UPDATE ai_workflow_executions SET current_step = $1, steps_completed = $2 WHERE id = $3 AND organization_id = $4`,
            [step.name, completedSteps, executionId, workflow.organization_id],
          );
          await this.executeStep(step, context);
          completedSteps += 1;
          await this.ds.query(
            `UPDATE ai_workflow_executions SET steps_completed = $1 WHERE id = $2 AND organization_id = $3`,
            [completedSteps, executionId, workflow.organization_id],
          );
          if (step.step_type === WorkflowStepType.CONDITION) {
            const conditionKey = step.output_mapping?.result || `step_${step.order_index}_condition`;
            if (context[conditionKey] === false) {
              context.workflow_stopped_on_condition = step.name;
              break;
            }
          }
        }
      }

      const completedAt = new Date();
      await this.ds.query(
        `UPDATE ai_workflow_executions
         SET status = 'completed', steps_completed = $1, output_data = $2::jsonb, completed_at = $3
         WHERE id = $4 AND organization_id = $5`,
        [Math.min(completedSteps, steps.length), JSON.stringify(context), completedAt, executionId, workflow.organization_id],
      );
      await this.ds.query(
        `UPDATE ai_workflows SET execution_count = execution_count + 1,
         success_count = success_count + 1, last_executed_at = $1 WHERE id = $2 AND organization_id = $3`,
        [completedAt, workflow.id, workflow.organization_id],
      );

      return { execution_id: executionId, status: 'completed' };
    } catch (error) {
      this.logger.error(`Workflow execution ${executionId} failed:`, error);
      const completedAt = new Date();
      const message = error instanceof Error ? error.message : 'Workflow execution failed';
      await this.ds.query(
        `UPDATE ai_workflow_executions
         SET status = 'failed', error_message = $1, completed_at = $2
         WHERE id = $3 AND organization_id = $4`,
        [message, completedAt, executionId, workflow.organization_id],
      );
      await this.ds.query(
        `UPDATE ai_workflows SET execution_count = execution_count + 1,
         failure_count = failure_count + 1, last_executed_at = $1 WHERE id = $2 AND organization_id = $3`,
        [completedAt, workflow.id, workflow.organization_id],
      );
      return { execution_id: executionId, status: 'failed' };
    }
  }

  async listWorkflowExecutions(
    organizationId: string,
    status?: string,
    page = 1,
    limit = 100,
  ): Promise<{ items: Record<string, any>[]; total: number }> {
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 100));
    const params: any[] = [organizationId];
    const statusClause = status ? 'AND e.status = $2' : '';
    if (status) params.push(status);
    const limitIndex = params.length + 1;
    const offsetIndex = params.length + 2;
    params.push(safeLimit, (safePage - 1) * safeLimit);
    const countParams = status ? [organizationId, status] : [organizationId];
    const [rows, countRows] = await Promise.all([
      this.ds.query(
        `SELECT e.*, w.name AS workflow_name
         FROM ai_workflow_executions e
         JOIN ai_workflows w ON w.id = e.workflow_id AND w.organization_id = e.organization_id
         WHERE e.organization_id = $1 ${statusClause}
         ORDER BY e.started_at DESC LIMIT $${limitIndex} OFFSET $${offsetIndex}`,
        params,
      ),
      this.ds.query(
        `SELECT COUNT(*)::int AS total FROM ai_workflow_executions e
         WHERE e.organization_id = $1 ${statusClause}`,
        countParams,
      ),
    ]);
    return {
      items: rows.map((execution: any) => ({
        id: execution.id,
        workflow_id: execution.workflow_id,
        workflow_name: execution.workflow_name,
        status: execution.status,
        triggered_by: execution.triggered_by ? 'manual' : 'api',
        started_at: execution.started_at,
        completed_at: execution.completed_at || undefined,
        steps_completed: Number(execution.steps_completed) || 0,
        total_steps: Number(execution.total_steps) || 0,
        current_step: execution.current_step || undefined,
        error_message: execution.error_message || undefined,
        input_data: typeof execution.input_data === 'string' ? JSON.parse(execution.input_data) : execution.input_data || {},
        output_data: typeof execution.output_data === 'string' ? JSON.parse(execution.output_data) : execution.output_data || undefined,
      })),
      total: Number(countRows[0]?.total) || 0,
    };
  }

  private async executeStep(step: AiWorkflowStepEntity, context: Record<string, any>): Promise<void> {
    this.logger.log(`Executing step ${step.order_index}: ${step.name} (${step.step_type})`);

    switch (step.step_type) {
      case WorkflowStepType.AI_PROMPT:
        await this.executeAiPromptStep(step, context);
        break;
      case WorkflowStepType.CONDITION:
        await this.executeConditionStep(step, context);
        break;
      case WorkflowStepType.API_CALL:
        await this.executeApiCallStep(step, context);
        break;
      case WorkflowStepType.NOTIFICATION:
        await this.executeNotificationStep(step, context);
        break;
      case WorkflowStepType.APPROVAL:
        await this.executeApprovalStep(step, context);
        break;
      case WorkflowStepType.HUMAN_TASK:
        await this.executeHumanTaskStep(step, context);
        break;
      case WorkflowStepType.TRANSFORM:
        await this.executeTransformStep(step, context);
        break;
      default:
        throw new BadRequestException(`Workflow step type "${step.step_type}" is not supported yet.`);
    }
  }

  private async executeParallelSteps(workflowId: string, groupId: string, context: Record<string, any>): Promise<void> {
    const steps = await this.workflowStepRepo.find({
      where: { workflow_id: workflowId, parallel_group_id: groupId },
      order: { order_index: 'ASC' },
    });

    await Promise.all(steps.map((step) => this.executeStep(step, { ...context })));
  }

  private async executeAiPromptStep(step: AiWorkflowStepEntity, context: Record<string, any>): Promise<void> {
    const config = step.config;
    const prompt = config.prompt || '';
    if (typeof prompt !== 'string' || !prompt.trim()) {
      throw new BadRequestException(`AI prompt step "${step.name}" requires a prompt.`);
    }
    const modelConfig = await this.getDefaultModel(step.workflow.assistant_id, 'chat');
    if (!modelConfig) {
      throw new BadRequestException(`AI prompt step "${step.name}" has no active chat model configured.`);
    }

    const response = await this.llmService.chatCompletion(modelConfig, {
      model: modelConfig.model_id,
      messages: [
        { role: 'system', content: config.system_prompt || '' },
        { role: 'user', content: this.interpolateTemplate(prompt, context) },
      ],
      temperature: config.temperature || 0.7,
    });

    // Store result in context for next steps
    context[step.output_mapping?.result || `step_${step.order_index}_result`] = response.content;
  }

  private async executeConditionStep(step: AiWorkflowStepEntity, context: Record<string, any>): Promise<void> {
    const conditions = step.conditions && Object.keys(step.conditions).length > 0
      ? step.conditions
      : { rules: Array.isArray(step.config?.rules) ? step.config.rules : [] };
    const result = this.evaluateConditions(conditions, context);
    context[step.output_mapping?.result || `step_${step.order_index}_condition`] = result;
  }

  private async executeApiCallStep(step: AiWorkflowStepEntity, context: Record<string, any>): Promise<void> {
    throw new BadRequestException(`API call step "${step.name}" cannot run because outbound API execution is not configured.`);
  }

  private async executeNotificationStep(step: AiWorkflowStepEntity, context: Record<string, any>): Promise<void> {
    const config = step.config;
    const userIds = Array.isArray(config.user_ids)
      ? config.user_ids.map((id: unknown) => this.interpolateTemplate(String(id), context))
      : [];
    if (!userIds.length) {
      throw new BadRequestException(`Notification step "${step.name}" requires explicit user_ids.`);
    }
    if (!config.type || !config.title || !config.message) {
      throw new BadRequestException(`Notification step "${step.name}" requires type, title, and message.`);
    }

    const result = await this.notificationService.sendNotification({
      organization_id: context.organization_id,
      user_ids: userIds,
      type: config.type,
      title: this.interpolateTemplate(config.title, context),
      message: this.interpolateTemplate(config.message, context),
      priority: config.priority,
      channels: config.channels,
    });
    if (result.sent < 1) {
      throw new BadRequestException(`Notification step "${step.name}" did not deliver to any active recipients.`);
    }
  }

  private async executeApprovalStep(step: AiWorkflowStepEntity, context: Record<string, any>): Promise<void> {
    throw new BadRequestException(`Approval step "${step.name}" cannot run because approval routing is not configured.`);
  }

  private async executeHumanTaskStep(step: AiWorkflowStepEntity, context: Record<string, any>): Promise<void> {
    throw new BadRequestException(`Human task step "${step.name}" cannot run because task assignment is not configured.`);
  }

  private async executeTransformStep(step: AiWorkflowStepEntity, context: Record<string, any>): Promise<void> {
    const config = step.config;
    if (config.transform_fn) {
      throw new BadRequestException(`Transform step "${step.name}" uses executable code; only declarative mappings are supported.`);
    }

    const mapping = config.mapping || config.fields;
    if (!mapping || typeof mapping !== 'object' || Array.isArray(mapping)) {
      throw new BadRequestException(`Transform step "${step.name}" requires a mapping object.`);
    }

    const result = Object.fromEntries(
      Object.entries(mapping).map(([target, value]) => [
        target,
        typeof value === 'string' ? this.interpolateTemplate(value, context) : value,
      ]),
    );
    context[step.output_mapping?.result || `step_${step.order_index}_transform`] = result;
  }

  private evaluateConditions(conditions: any, context: Record<string, any>): boolean {
    // Simplified condition evaluation
    if (!conditions || !conditions.rules) return true;
    return conditions.rules.every((rule: any) => {
      const value = context[rule.field];
      switch (rule.operator) {
        case 'equals': return value === rule.value;
        case 'not_equals': return value !== rule.value;
        case 'greater_than': return value > rule.value;
        case 'less_than': return value < rule.value;
        case 'greater_than_or_equal': return value >= rule.value;
        case 'less_than_or_equal': return value <= rule.value;
        case 'contains': return String(value).includes(rule.value);
        case 'exists': return value !== undefined && value !== null;
        default: throw new BadRequestException(`Unsupported workflow condition operator: ${rule.operator}`);
      }
    });
  }

  private interpolateTemplate(template: string, context: Record<string, any>): string {
    return template.replace(/\{\{(\w+)\}\}/g, (match, key) => {
      return context[key] !== undefined ? String(context[key]) : match;
    });
  }
}
