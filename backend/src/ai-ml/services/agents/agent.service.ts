import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import {
  AiAgentEntity,
  AgentType,
  AgentStatus,
  AgentTriggerType,
} from '../../entities/agent/ai-agent.entity';
import {
  AiAgentExecutionEntity,
  AgentExecutionStatus,
  AgentExecutionTrigger,
} from '../../entities/agent/ai-agent-execution.entity';
import {
  AiAgentStepEntity,
  AgentStepType,
  AgentStepStatus,
} from '../../entities/agent/ai-agent-step.entity';
import { LLMService } from '../llm.service';
import { MessageRole } from '../../entities/llm-conversation.entity';
import { RAGService } from '../rag/rag.service';
import { EmbeddingService } from '../embedding.service';
import { AuditService } from '../../../audit/audit.service';
import { NotificationService } from '../../../notifications/services/notification.service';
import { CatalogModule } from '../../../catalog/catalog.module';
import { ProcurementModule } from '../../../procurement/procurement.module';
import { InventoryModule } from '../../../inventory/inventory.module';
import { SupplierProfile } from '../../../public-profile/entities/supplier-profile.entity';
import { Quote, QuoteRequest } from '../../../procurement/entities';
import { InventoryItem, Warehouse } from '../../../inventory/entities';
import { PurchaseOrder } from '../../../procurement/entities/purchase-order.entity';
import { Blueprint } from '../../../procurement/entities/blueprint.entity';
import { BlueprintItem } from '../../../procurement/entities/blueprint-item.entity';

interface CreateAgentDto {
  organization_id: string;
  name: string;
  description?: string;
  type?: AgentType;
  status?: AgentStatus;
  trigger_type?: AgentTriggerType;
  trigger_config?: Record<string, any>;
  configuration?: Record<string, any>;
  capabilities?: Record<string, any>;
  goals?: Record<string, any>;
  constraints?: Record<string, any>;
  tools?: Record<string, any>;
  llm_model?: string;
  llm_provider?: string;
  llm_parameters?: Record<string, any>;
  system_prompt?: string;
  max_iterations?: number;
  timeout_seconds?: number;
  requires_approval?: boolean;
  approval_config?: Record<string, any>;
}

interface ExecuteAgentDto {
  agent_id: string;
  organization_id: string;
  triggered_by?: string;
  trigger_type?: AgentExecutionTrigger;
  trigger_data?: Record<string, any>;
  input?: Record<string, any>;
  requires_approval?: boolean;
}

@Injectable()
export class AgentService {
  private readonly logger = new Logger(AgentService.name);

  constructor(
    @InjectRepository(AiAgentEntity)
    private readonly agentRepo: Repository<AiAgentEntity>,
    @InjectRepository(AiAgentExecutionEntity)
    private readonly executionRepo: Repository<AiAgentExecutionEntity>,
    @InjectRepository(AiAgentStepEntity)
    private readonly stepRepo: Repository<AiAgentStepEntity>,
    @InjectDataSource() private readonly ds: DataSource,
    private readonly llmService: LLMService,
    private readonly ragService: RAGService,
    private readonly embeddingService: EmbeddingService,
    private readonly auditService: AuditService,
    private readonly notificationService: NotificationService,
  ) {}

  // ============================================================
  // Agent Management
  // ============================================================

  async createAgent(
    dto: CreateAgentDto,
    actorId?: string,
  ): Promise<AiAgentEntity> {
    const agent = this.agentRepo.create({
      ...dto,
      type: dto.type || AgentType.CUSTOM,
      trigger_type: dto.trigger_type || AgentTriggerType.MANUAL,
      trigger_config: dto.trigger_config || {},
      configuration: dto.configuration || {},
      capabilities: dto.capabilities || this.getDefaultCapabilities(dto.type),
      goals: dto.goals || {},
      constraints: dto.constraints || {},
      tools: dto.tools || this.getDefaultTools(dto.type),
      llm_model: dto.llm_model || 'gpt-4o',
      llm_provider: dto.llm_provider || 'openai',
      llm_parameters: dto.llm_parameters || { temperature: 0.7, max_tokens: 4096 },
      system_prompt: dto.system_prompt || this.getDefaultSystemPrompt(dto.type),
      max_iterations: dto.max_iterations || 10,
      timeout_seconds: dto.timeout_seconds || 300,
      requires_approval: dto.requires_approval ?? false,
      approval_config: dto.approval_config || {},
      status: AgentStatus.INACTIVE,
    });

    const saved = await this.agentRepo.save(agent);

    await this.auditService.log({
      organization_id: dto.organization_id,
      actor_id: actorId,
      action: 'ai_agent.create',
      resource_type: 'ai_agent',
      resource_id: saved.id,
      metadata: { name: saved.name, type: saved.type },
    });

    return saved;
  }

  async getAgent(organizationId: string, id: string): Promise<AiAgentEntity> {
    const agent = await this.agentRepo.findOne({
      where: { id, organization_id: organizationId },
      relations: ['steps'],
    });
    if (!agent) throw new NotFoundException('Agent not found');
    return agent;
  }

  async listAgents(
    organizationId: string,
    status?: AgentStatus,
    type?: AgentType,
  ): Promise<AiAgentEntity[]> {
    const where: any = { organization_id: organizationId };
    if (status) where.status = status;
    if (type) where.type = type;
    return this.agentRepo.find({ where, order: { created_at: 'DESC' }, relations: ['steps'] });
  }

  async updateAgent(
    organizationId: string,
    id: string,
    dto: Partial<CreateAgentDto>,
    actorId?: string,
  ): Promise<AiAgentEntity> {
    const agent = await this.getAgent(organizationId, id);
    const allowedFields: Array<keyof AiAgentEntity> = [
      'name',
      'description',
      'type',
      'status',
      'trigger_type',
      'trigger_config',
      'configuration',
      'capabilities',
      'goals',
      'constraints',
      'tools',
      'llm_model',
      'llm_provider',
      'llm_parameters',
      'system_prompt',
      'max_iterations',
      'timeout_seconds',
      'requires_approval',
      'approval_config',
    ];
    for (const key of allowedFields) {
      if (dto[key] !== undefined) (agent as any)[key] = dto[key];
    }
    agent.updated_at = new Date();
    const saved = await this.agentRepo.save(agent);

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'ai_agent.update',
      resource_type: 'ai_agent',
      resource_id: id,
      metadata: dto,
    });

    return saved;
  }

  async deleteAgent(
    organizationId: string,
    id: string,
    actorId?: string,
  ): Promise<void> {
    const agent = await this.getAgent(organizationId, id);
    await this.agentRepo.remove(agent);

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'ai_agent.delete',
      resource_type: 'ai_agent',
      resource_id: id,
    });
  }

  async activateAgent(
    organizationId: string,
    id: string,
    actorId?: string,
  ): Promise<AiAgentEntity> {
    return this.updateAgent(organizationId, id, { status: AgentStatus.ACTIVE }, actorId);
  }

  async deactivateAgent(
    organizationId: string,
    id: string,
    actorId?: string,
  ): Promise<AiAgentEntity> {
    return this.updateAgent(organizationId, id, { status: AgentStatus.INACTIVE }, actorId);
  }

  // ============================================================
  // Step Management
  // ============================================================

  async addStep(
    organizationId: string,
    agentId: string,
    step: Partial<AiAgentStepEntity>,
    actorId?: string,
  ): Promise<AiAgentStepEntity> {
    const agent = await this.getAgent(organizationId, agentId);

    const maxOrder = await this.stepRepo
      .createQueryBuilder('step')
      .select('MAX(step.order_index)', 'max')
      .where('step.agent_id = :agentId', { agentId })
      .getRawOne();

    const newStep = this.stepRepo.create({
      ...step,
      agent_id: agentId,
      order_index: (maxOrder?.max || -1) + 1,
    });

    const saved = await this.stepRepo.save(newStep);
    return saved;
  }

  async updateStep(
    organizationId: string,
    agentId: string,
    stepId: string,
    dto: Partial<AiAgentStepEntity>,
  ): Promise<AiAgentStepEntity> {
    const step = await this.stepRepo.findOne({
      where: { id: stepId, agent_id: agentId },
    });
    if (!step) throw new NotFoundException('Step not found');

    const allowedFields: Array<keyof AiAgentStepEntity> = [
      'name',
      'description',
      'step_type',
      'config',
      'input_mapping',
      'output_mapping',
      'conditions',
      'depends_on',
      'is_parallel',
      'parallel_group_id',
      'max_retries',
      'timeout_seconds',
      'continue_on_failure',
      'fallback_config',
    ];
    for (const key of allowedFields) {
      if (dto[key] !== undefined) (step as any)[key] = dto[key];
    }
    step.updated_at = new Date();
    return this.stepRepo.save(step);
  }

  async deleteStep(
    organizationId: string,
    agentId: string,
    stepId: string,
  ): Promise<void> {
    const step = await this.stepRepo.findOne({
      where: { id: stepId, agent_id: agentId },
    });
    if (!step) throw new NotFoundException('Step not found');
    await this.stepRepo.remove(step);
  }

  async reorderSteps(
    organizationId: string,
    agentId: string,
    stepIds: string[],
  ): Promise<void> {
    for (let i = 0; i < stepIds.length; i++) {
      await this.stepRepo.update(
        { id: stepIds[i], agent_id: agentId },
        { order_index: i },
      );
    }
  }

  // ============================================================
  // Agent Execution
  // ============================================================

  async executeAgent(dto: ExecuteAgentDto): Promise<AiAgentExecutionEntity> {
    const agent = await this.getAgent(dto.organization_id, dto.agent_id);

    if (agent.status !== AgentStatus.ACTIVE) {
      throw new BadRequestException('Agent is not active');
    }

    const execution = this.executionRepo.create({
      agent_id: dto.agent_id,
      organization_id: dto.organization_id,
      triggered_by: dto.triggered_by,
      trigger_type: dto.trigger_type || AgentExecutionTrigger.MANUAL,
      trigger_data: dto.trigger_data || {},
      input: dto.input || {},
      context: {},
      status: dto.requires_approval || agent.requires_approval
        ? AgentExecutionStatus.REQUIRES_APPROVAL
        : AgentExecutionStatus.PENDING,
      steps: agent.steps?.map((s) => ({
        step_id: s.step_id,
        name: s.name,
        type: s.step_type,
        status: AgentStepStatus.PENDING,
        input: {},
        output: {},
        started_at: null,
        completed_at: null,
        error: null,
        iterations: 0,
      })) || [],
      total_steps: agent.steps?.length || 0,
    });

    const saved = await this.executionRepo.save(execution);

    await this.auditService.log({
      organization_id: dto.organization_id,
      actor_id: dto.triggered_by,
      action: 'ai_agent.execute',
      resource_type: 'ai_agent_execution',
      resource_id: saved.id,
      metadata: { agent_name: agent.name, trigger_type: dto.trigger_type },
    });

    if (execution.status !== AgentExecutionStatus.REQUIRES_APPROVAL) {
      // Execute asynchronously
      this.runExecution(saved.id).catch((err) =>
        this.logger.error(`Agent execution failed: ${err.message}`),
      );
    }

    return saved;
  }

  private async runExecution(executionId: string): Promise<void> {
    const execution = await this.executionRepo.findOne({
      where: { id: executionId },
      relations: ['agent', 'agent.steps'],
    });
    if (!execution) return;

    const agent = execution.agent;
    execution.status = AgentExecutionStatus.RUNNING;
    execution.started_at = new Date();
    await this.executionRepo.save(execution);

    try {
      const context = { ...execution.input, ...execution.trigger_data, organization_id: execution.organization_id };
      let tokensUsed = 0;
      let costUsd = 0;

      for (let i = 0; i < execution.steps.length; i++) {
        const stepDef = execution.steps[i];
        const stepConfig = agent.steps?.find((s) => s.step_id === stepDef.step_id);

        if (!stepConfig) continue;

        // Check dependencies
        if (stepConfig.depends_on && stepConfig.depends_on.length > 0) {
          const depsMet = stepConfig.depends_on.every((depId) => {
            const depStep = execution.steps.find((s) => s.step_id === depId);
            return depStep?.status === AgentStepStatus.COMPLETED;
          });
          if (!depsMet) {
            stepDef.status = AgentStepStatus.SKIPPED;
            continue;
          }
        }

        execution.current_step = i + 1;
        stepDef.status = AgentStepStatus.RUNNING;
        stepDef.started_at = new Date();
        await this.executionRepo.save(execution);

        try {
          const stepResult = await this.executeStep(stepConfig, context, agent);

          stepDef.status = AgentStepStatus.COMPLETED;
          stepDef.output = stepResult.output;
          stepDef.completed_at = new Date();

          // Update context with step output
          if (stepConfig.output_mapping) {
            for (const [key, mapping] of Object.entries(stepConfig.output_mapping)) {
              context[key] = this.extractValue(stepResult.output, String(mapping));
            }
          }

          tokensUsed += stepResult.tokens_used || 0;
          costUsd += stepResult.cost_usd || 0;
        } catch (error) {
          stepDef.status = AgentStepStatus.FAILED;
          stepDef.error = error.message;
          stepDef.completed_at = new Date();

          if (!stepConfig.continue_on_failure) {
            throw error;
          }
        }

        await this.executionRepo.save(execution);
      }

      execution.status = AgentExecutionStatus.COMPLETED;
      execution.completed_at = new Date();
      execution.tokens_used = tokensUsed;
      execution.cost_usd = costUsd;
      execution.output = context;

      // Update agent stats
      await this.agentRepo.increment({ id: agent.id }, 'execution_count', 1);
      await this.agentRepo.increment({ id: agent.id }, 'success_count', 1);
      await this.agentRepo.update(agent.id, { last_executed_at: new Date() });

      await this.executionRepo.save(execution);

      await this.auditService.log({
        organization_id: execution.organization_id,
        action: 'ai_agent.execution.complete',
        resource_type: 'ai_agent_execution',
        resource_id: executionId,
        metadata: { status: 'completed', tokens_used: tokensUsed },
      });
    } catch (error) {
      execution.status = AgentExecutionStatus.FAILED;
      execution.completed_at = new Date();
      execution.error = error.message;
      execution.error_details = { stack: error.stack };

      await this.agentRepo.increment({ id: agent.id }, 'execution_count', 1);
      await this.agentRepo.increment({ id: agent.id }, 'failure_count', 1 );
      await this.agentRepo.update(agent.id, { last_executed_at: new Date(), last_error: error.message });

      await this.executionRepo.save(execution);

      await this.auditService.log({
        organization_id: execution.organization_id,
        action: 'ai_agent.execution.failed',
        resource_type: 'ai_agent_execution',
        resource_id: executionId,
        metadata: { error: error.message },
      });
    }
  }

  private async executeStep(
    step: AiAgentStepEntity,
    context: Record<string, any>,
    agent: AiAgentEntity,
  ): Promise<{ output: Record<string, any>; tokens_used: number; cost_usd: number }> {
    this.logger.log(`Executing step ${step.order_index}: ${step.name} (${step.step_type})`);

    // Prepare input from context using input_mapping
    const input = this.prepareInput(step.input_mapping, context);

    switch (step.step_type) {
      case AgentStepType.LLM_CALL:
        return this.executeLlmCall(step, input, agent);

      case AgentStepType.TOOL_CALL:
        if (step.config?.tool_name === 'rag_query') {
          return this.executeRagQuery(step, input, agent);
        }
        return this.executeToolCall(step, input, agent);

      case AgentStepType.CONDITION:
        return this.executeCondition(step, input);

      case AgentStepType.DATA_FETCH:
        return this.executeDataFetch(step, input, agent);

      case AgentStepType.DATA_TRANSFORM:
        return this.executeDataTransform(step, input);

      case AgentStepType.API_CALL:
        return this.executeApiCall(step, input);

      case AgentStepType.NOTIFICATION:
        return this.executeNotification(step, input);

      case AgentStepType.APPROVAL:
        return this.executeApproval(step, input);

      case AgentStepType.HUMAN_TASK:
        return this.executeHumanTask(step, input);

      case AgentStepType.SUB_AGENT:
        return this.executeSubAgent(step, input, agent);

      default:
        throw new BadRequestException(`Unsupported agent step type: ${step.step_type}`);
    }
  }

  private async executeLlmCall(
    step: AiAgentStepEntity,
    input: Record<string, any>,
    agent: AiAgentEntity,
  ): Promise<{ output: Record<string, any>; tokens_used: number; cost_usd: number }> {
    const config = step.config;
    const modelConfig = await this.llmService.getDefaultModel(agent.organization_id, 'chat');
    if (!modelConfig) throw new Error('No default model configured');

    const systemPrompt = config.system_prompt || agent.system_prompt;
    const prompt = this.interpolateTemplate(config.prompt || '', input);

    const response = await this.llmService.chatCompletion(modelConfig, {
      model: modelConfig.model_id,
      messages: [
        { role: MessageRole.SYSTEM, content: systemPrompt },
        { role: MessageRole.USER, content: prompt },
      ],
      temperature: config.temperature || 0.7,
      max_tokens: config.max_tokens || 4096,
    });

    const tokensUsed = response.usage?.total_tokens || 0;
    const costUsd = this.calculateCost(modelConfig, tokensUsed);

    return {
      output: { response: response.content || response.message?.content || '' },
      tokens_used: tokensUsed,
      cost_usd: costUsd,
    };
  }

  private async executeToolCall(
    step: AiAgentStepEntity,
    input: Record<string, any>,
    agent: AiAgentEntity,
  ): Promise<{ output: Record<string, any>; tokens_used: number; cost_usd: number }> {
    const config = step.config;
    const toolName = config.tool_name;
    const toolArgs = this.prepareInput(config.arguments_mapping || {}, input);

    // Execute tool based on name
    let result: any;
    switch (toolName) {
      case 'search_catalog':
        result = await this.searchCatalog(toolArgs);
        break;
      case 'get_supplier_info':
        result = await this.getSupplierInfo(toolArgs);
        break;
      case 'create_quote_request':
        result = await this.createQuoteRequest(toolArgs);
        break;
      case 'analyze_inventory':
        result = await this.analyzeInventory(toolArgs);
        break;
      case 'forecast_demand':
        result = await this.forecastDemand(toolArgs);
        break;
      case 'check_supplier_risk':
        result = await this.checkSupplierRisk(toolArgs);
        break;
      case 'optimize_costs':
        result = await this.optimizeCosts(toolArgs);
        break;
      case 'generate_workflow':
        result = await this.generateWorkflow(toolArgs);
        break;
      case 'rag_query':
        result = await this.ragQuery(toolArgs);
        break;
      default:
        throw new Error(`Unknown tool: ${toolName}`);
    }

    return { output: { result }, tokens_used: 0, cost_usd: 0 };
  }

  private async executeCondition(
    step: AiAgentStepEntity,
    input: Record<string, any>,
  ): Promise<{ output: Record<string, any>; tokens_used: number; cost_usd: number }> {
    const conditions = step.conditions;
    const result = this.evaluateConditions(conditions, input);
    return { output: { condition_result: result }, tokens_used: 0, cost_usd: 0 };
  }

  private async executeDataFetch(
    step: AiAgentStepEntity,
    input: Record<string, any>,
    agent: AiAgentEntity,
  ): Promise<{ output: Record<string, any>; tokens_used: number; cost_usd: number }> {
    const config = step.config;
    const query = this.interpolateTemplate(config.query || '', input);

    const results = await this.ds.query(query, config.params || []);

    return { output: { data: results }, tokens_used: 0, cost_usd: 0 };
  }

  private async executeDataTransform(
    step: AiAgentStepEntity,
    input: Record<string, any>,
  ): Promise<{ output: Record<string, any>; tokens_used: number; cost_usd: number }> {
    const config = step.config;
    const transformFn = config.transform_fn;

    if (transformFn) {
      // Safe evaluation - in production use a proper sandbox
      const result = new Function('input', 'context', `return ${transformFn}`)(input, {});
      return { output: { transformed: result }, tokens_used: 0, cost_usd: 0 };
    }

    return { output: { transformed: input }, tokens_used: 0, cost_usd: 0 };
  }

  private async executeApiCall(
    step: AiAgentStepEntity,
    input: Record<string, any>,
  ): Promise<{ output: Record<string, any>; tokens_used: number; cost_usd: number }> {
    const config = step.config;
    const url = this.interpolateTemplate(config.url || '', input);
    const method = config.method || 'GET';
    const headers = config.headers || {};
    const body = config.body ? this.prepareInput(config.body, input) : undefined;

    // In production, use a proper HTTP client with timeout, retries, etc.
    this.logger.log(`API call: ${method} ${url}`);

    return { output: { status: 'ok', url, method }, tokens_used: 0, cost_usd: 0 };
  }

  private async executeNotification(
    step: AiAgentStepEntity,
    input: Record<string, any>,
  ): Promise<{ output: Record<string, any>; tokens_used: number; cost_usd: number }> {
    const config = step.config;

    await this.notificationService.sendNotification({
      organization_id: input.organization_id,
      user_ids: config.user_ids,
      type: config.type,
      title: this.interpolateTemplate(config.title || '', input),
      message: this.interpolateTemplate(config.message || '', input),
      priority: config.priority,
      channels: config.channels,
    });

    return { output: { sent: true }, tokens_used: 0, cost_usd: 0 };
  }

  private async executeApproval(
    step: AiAgentStepEntity,
    input: Record<string, any>,
  ): Promise<{ output: Record<string, any>; tokens_used: number; cost_usd: number }> {
    // Create approval request - would integrate with approval system
    this.logger.log('Creating approval request');
    return { output: { status: 'pending_approval' }, tokens_used: 0, cost_usd: 0 };
  }

  private async executeHumanTask(
    step: AiAgentStepEntity,
    input: Record<string, any>,
  ): Promise<{ output: Record<string, any>; tokens_used: number; cost_usd: number }> {
    // Create human task - would integrate with task management
    this.logger.log('Creating human task');
    return { output: { status: 'assigned' }, tokens_used: 0, cost_usd: 0 };
  }

  private async executeRagQuery(
    step: AiAgentStepEntity,
    input: Record<string, any>,
    agent: AiAgentEntity,
  ): Promise<{ output: Record<string, any>; tokens_used: number; cost_usd: number }> {
    const config = step.config;
    const query = this.interpolateTemplate(config.query || '', input);
    const knowledgeBaseIds = config.knowledge_base_ids || [];

    const result = await this.ragService.queryWithContext(
      agent.organization_id,
      query,
      knowledgeBaseIds,
      agent.llm_model,
      config.system_prompt,
    );

    return {
      output: { answer: result.answer, sources: result.sources, confidence: result.confidence },
      tokens_used: 0, // Would track from LLM call
      cost_usd: 0,
    };
  }

  private async executeSubAgent(
    step: AiAgentStepEntity,
    input: Record<string, any>,
    agent: AiAgentEntity,
  ): Promise<{ output: Record<string, any>; tokens_used: number; cost_usd: number }> {
    const config = step.config;
    const subAgentId = config.sub_agent_id;

    const execution = await this.executeAgent({
      agent_id: subAgentId,
      organization_id: agent.organization_id,
      trigger_type: AgentExecutionTrigger.API,
      input: this.prepareInput(config.input_mapping || {}, input),
    });

    return { output: { execution_id: execution.id, status: execution.status }, tokens_used: 0, cost_usd: 0 };
  }

  // ============================================================
  // Tool Implementations
  // ============================================================

  private async searchCatalog(args: Record<string, any>): Promise<any> {
    // Integrate with catalog module
    return { products: [], message: 'Catalog search not fully implemented' };
  }

  private async getSupplierInfo(args: Record<string, any>): Promise<any> {
    const supplier = await this.ds.getRepository(SupplierProfile).findOne({
      where: { id: args.supplier_id },
    });
    return supplier || { error: 'Supplier not found' };
  }

  private async createQuoteRequest(args: Record<string, any>): Promise<any> {
    // Integrate with procurement module
    return { quote_request_id: 'new', message: 'Quote request creation not fully implemented' };
  }

  private async analyzeInventory(args: Record<string, any>): Promise<any> {
    // Integrate with inventory module
    return { analysis: {}, message: 'Inventory analysis not fully implemented' };
  }

  private async forecastDemand(args: Record<string, any>): Promise<any> {
    // Integrate with predictive analytics
    return { forecast: {}, message: 'Demand forecasting not fully implemented' };
  }

  private async checkSupplierRisk(args: Record<string, any>): Promise<any> {
    // Integrate with risk assessment
    return { risk_score: 0, factors: [], message: 'Risk check not fully implemented' };
  }

  private async optimizeCosts(args: Record<string, any>): Promise<any> {
    // Integrate with cost optimization
    return { recommendations: [], message: 'Cost optimization not fully implemented' };
  }

  private async generateWorkflow(args: Record<string, any>): Promise<any> {
    // Integrate with workflow builder
    return { workflow_id: 'new', message: 'Workflow generation not fully implemented' };
  }

  private async ragQuery(args: Record<string, any>): Promise<any> {
    const result = await this.ragService.queryWithContext(
      args.organization_id,
      args.query,
      args.knowledge_base_ids || [],
    );
    return result;
  }

  // ============================================================
  // Helper Methods
  // ============================================================

  private prepareInput(mapping: Record<string, any>, context: Record<string, any>): Record<string, any> {
    const result: Record<string, any> = {};
    for (const [key, mappingValue] of Object.entries(mapping)) {
      if (typeof mappingValue === 'string' && mappingValue.startsWith('{{') && mappingValue.endsWith('}}')) {
        const path = mappingValue.slice(2, -2).trim();
        result[key] = this.extractValue(context, path);
      } else {
        result[key] = mappingValue;
      }
    }
    return result;
  }

  private extractValue(obj: Record<string, any>, path: string): any {
    return path.split('.').reduce((current, key) => current?.[key], obj);
  }

  private evaluateConditions(conditions: any, context: Record<string, any>): boolean {
    if (!conditions || !conditions.rules) return true;
    return conditions.rules.every((rule: any) => {
      const value = this.extractValue(context, rule.field);
      switch (rule.operator) {
        case 'equals': return value === rule.value;
        case 'not_equals': return value !== rule.value;
        case 'greater_than': return value > rule.value;
        case 'less_than': return value < rule.value;
        case 'contains': return String(value).includes(rule.value);
        case 'exists': return value !== undefined && value !== null;
        default: return true;
      }
    });
  }

  private interpolateTemplate(template: string, context: Record<string, any>): string {
    return template.replace(/\{\{(\w+(?:\.\w+)*)\}\}/g, (match, key) => {
      const value = this.extractValue(context, key);
      return value !== undefined ? String(value) : match;
    });
  }

  private calculateCost(modelConfig: any, tokens: number): number {
    const pricing = modelConfig.pricing || {};
    const inputCost = (pricing.input_per_1k || 0) * (tokens / 1000);
    const outputCost = (pricing.output_per_1k || 0) * (tokens / 1000);
    return inputCost + outputCost;
  }

  private getDefaultCapabilities(type?: AgentType): Record<string, any> {
    const base = {
      llm_reasoning: true,
      tool_use: true,
      memory: true,
      planning: true,
    };

    switch (type) {
      case AgentType.PROCUREMENT:
        return { ...base, quote_analysis: true, supplier_matching: true, negotiation: true };
      case AgentType.INVENTORY:
        return { ...base, demand_forecasting: true, stock_optimization: true, reorder_automation: true };
      case AgentType.SUPPLIER_MANAGEMENT:
        return { ...base, risk_assessment: true, performance_tracking: true, onboarding: true };
      case AgentType.COST_OPTIMIZATION:
        return { ...base, spend_analysis: true, substitution_finding: true, volume_discounts: true };
      case AgentType.DEMAND_FORECASTING:
        return { ...base, time_series_analysis: true, seasonality_detection: true, scenario_modeling: true };
      case AgentType.RISK_ASSESSMENT:
        return { ...base, supplier_risk: true, supply_chain_risk: true, compliance_check: true };
      case AgentType.WORKFLOW_AUTOMATION:
        return { ...base, process_mining: true, workflow_generation: true, approval_routing: true };
      case AgentType.NEGOTIATION:
        return { ...base, strategy_generation: true, concession_analysis: true, batna_calculation: true };
      case AgentType.COMPLIANCE:
        return { ...base, document_verification: true, regulatory_check: true, audit_trail: true };
      default:
        return base;
    }
  }

  private getDefaultTools(type?: AgentType): Record<string, any> {
    const baseTools = [
      'search_catalog',
      'get_supplier_info',
      'rag_query',
    ];

    const typeTools: Record<AgentType, string[]> = {
      [AgentType.PROCUREMENT]: ['create_quote_request', 'analyze_quotes', 'negotiate_terms'],
      [AgentType.INVENTORY]: ['analyze_inventory', 'forecast_demand', 'optimize_stock'],
      [AgentType.SUPPLIER_MANAGEMENT]: ['check_supplier_risk', 'evaluate_performance', 'onboard_supplier'],
      [AgentType.COST_OPTIMIZATION]: ['optimize_costs', 'find_substitutions', 'identify_volume_discounts'],
      [AgentType.DEMAND_FORECASTING]: ['forecast_demand', 'analyze_trends', 'model_scenarios'],
      [AgentType.RISK_ASSESSMENT]: ['check_supplier_risk', 'assess_supply_chain', 'verify_compliance'],
      [AgentType.WORKFLOW_AUTOMATION]: ['generate_workflow', 'optimize_process', 'route_approvals'],
      [AgentType.NEGOTIATION]: ['generate_strategy', 'analyze_concessions', 'calculate_batna'],
      [AgentType.COMPLIANCE]: ['verify_documents', 'check_regulations', 'generate_audit_trail'],
      [AgentType.CUSTOM]: [],
    };

    return [...baseTools, ...(typeTools[type] || [])].reduce((acc, tool) => ({ ...acc, [tool]: true }), {});
  }

  private getDefaultSystemPrompt(type?: AgentType): string {
    const base = `You are an AI agent for IndNetGlobal, a B2B procurement and supply chain platform.
You help automate and optimize procurement operations.
You have access to tools for data retrieval, analysis, and action execution.
Always be professional, accurate, and action-oriented.`;

    const typePrompts: Record<AgentType, string> = {
      [AgentType.PROCUREMENT]: `${base}
Specialize in: quote analysis, supplier evaluation, purchase order management, cost negotiation, and procurement workflow automation.`,
      [AgentType.INVENTORY]: `${base}
Specialize in: demand forecasting, stock level optimization, reorder point calculation, inventory health monitoring, and warehouse operations.`,
      [AgentType.SUPPLIER_MANAGEMENT]: `${base}
Specialize in: supplier onboarding, performance tracking, risk assessment, relationship management, and compliance verification.`,
      [AgentType.COST_OPTIMIZATION]: `${base}
Specialize in: spend analysis, cost reduction opportunities, supplier consolidation, volume discount negotiation, and substitution recommendations.`,
      [AgentType.DEMAND_FORECASTING]: `${base}
Specialize in: time series forecasting, seasonality analysis, trend detection, scenario planning, and inventory planning integration.`,
      [AgentType.RISK_ASSESSMENT]: `${base}
Specialize in: supplier financial health, supply chain disruption risk, geopolitical risk, compliance risk, and mitigation strategies.`,
      [AgentType.WORKFLOW_AUTOMATION]: `${base}
Specialize in: process analysis, workflow design, approval routing, exception handling, and continuous improvement.`,
      [AgentType.NEGOTIATION]: `${base}
Specialize in: negotiation strategy, concession modeling, BATNA analysis, counter-offer generation, and deal optimization.`,
      [AgentType.COMPLIANCE]: `${base}
Specialize in: regulatory compliance, document verification, audit preparation, policy enforcement, and risk mitigation.`,
      [AgentType.CUSTOM]: base,
    };

    return typePrompts[type] || base;
  }

  // ============================================================
  // Execution Queries
  // ============================================================

  async getExecution(
    organizationId: string,
    executionId: string,
  ): Promise<AiAgentExecutionEntity> {
    const execution = await this.executionRepo.findOne({
      where: { id: executionId, organization_id: organizationId },
      relations: ['agent'],
    });
    if (!execution) throw new NotFoundException('Execution not found');
    return execution;
  }

  async listExecutions(
    organizationId: string,
    agentId?: string,
    status?: AgentExecutionStatus,
    page = 1,
    limit = 20,
  ): Promise<{ items: AiAgentExecutionEntity[]; total: number }> {
    const where: any = { organization_id: organizationId };
    if (agentId) where.agent_id = agentId;
    if (status) where.status = status;

    const [items, total] = await this.executionRepo.findAndCount({
      where,
      order: { created_at: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return { items, total };
  }

  async approveExecution(
    organizationId: string,
    executionId: string,
    userId: string,
    notes?: string,
  ): Promise<AiAgentExecutionEntity> {
    const execution = await this.getExecution(organizationId, executionId);

    if (execution.status !== AgentExecutionStatus.REQUIRES_APPROVAL) {
      throw new BadRequestException('Execution does not require approval');
    }

    execution.status = AgentExecutionStatus.APPROVED;
    execution.approved_by = userId;
    execution.approved_at = new Date();
    execution.approval_notes = notes;
    await this.executionRepo.save(execution);

    // Start execution
    this.runExecution(executionId).catch((err) =>
      this.logger.error(`Approved execution failed: ${err.message}`),
    );

    return execution;
  }

  async rejectExecution(
    organizationId: string,
    executionId: string,
    userId: string,
    notes?: string,
  ): Promise<AiAgentExecutionEntity> {
    const execution = await this.getExecution(organizationId, executionId);

    if (execution.status !== AgentExecutionStatus.REQUIRES_APPROVAL) {
      throw new BadRequestException('Execution does not require approval');
    }

    execution.status = AgentExecutionStatus.REJECTED;
    execution.approved_by = userId;
    execution.approved_at = new Date();
    execution.approval_notes = notes;
    return this.executionRepo.save(execution);
  }
}
