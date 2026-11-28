import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In } from 'typeorm';
import { randomUUID } from 'crypto';
import { InjectDataSource } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import {
  AIAgent,
  AgentType,
  AgentStatus,
  ToolType,
  AgentExecutionRequest,
  AgentExecutionResult,
  AgentTemplate,
} from '../entities/ai-agent.entity';
import { LLMService } from './llm.service';
import { EmbeddingService } from './embedding.service';
import { RAGService } from './rag.service';
import { PromptTemplateService } from './prompt-template.service';
import { MessageRole } from '../entities/llm-conversation.entity';

interface ToolExecutor {
  execute(name: string, args: Record<string, any>, context: ExecutionContext): Promise<any>;
}

interface ExecutionContext {
  organizationId: string;
  userId: string;
  conversationId: string;
  agent: AIAgent;
  variables: Record<string, any>;
}

function throwToolUnavailable(name: string): never {
  throw new ServiceUnavailableException(`Agent tool '${name}' has no configured integration`);
}

function evaluateArithmeticExpression(expression: string): number {
  expression = expression.trim();
  const tokens: Array<number | string> = [];
  const tokenPattern = /\s*(?:(\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?|([()+\-*/%^]))/iy;
  let offset = 0;
  while (offset < expression.length) {
    tokenPattern.lastIndex = offset;
    const match = tokenPattern.exec(expression);
    if (!match || match[0].length === 0) throw new BadRequestException('Calculator expression contains an unsupported token');
    const token = match[0].trim();
    if (!token) {
      offset = tokenPattern.lastIndex;
      continue;
    }
    tokens.push(match[2] ? match[2] : Number(token));
    if (tokens.length > 128) throw new BadRequestException('Calculator expression is too complex');
    offset = tokenPattern.lastIndex;
  }

  let position = 0;
  const peek = () => tokens[position];
  const consume = (expected?: string): number | string => {
    const token = tokens[position++];
    if (token === undefined || (expected !== undefined && token !== expected)) {
      throw new BadRequestException('Calculator expression has mismatched operators or parentheses');
    }
    return token;
  };
  const ensureFinite = (value: number): number => {
    if (!Number.isFinite(value)) throw new BadRequestException('Calculator expression produced a non-finite result');
    return value;
  };

  const parsePrimary = (): number => {
    if (peek() === '(') {
      consume('(');
      const value = parseExpression();
      consume(')');
      return value;
    }
    const token = consume();
    if (typeof token !== 'number' || !Number.isFinite(token)) throw new BadRequestException('Expected a finite number');
    return token;
  };
  const parsePower = (): number => {
    const base = parsePrimary();
    if (peek() === '^') {
      consume('^');
      return ensureFinite(base ** parseUnary());
    }
    return base;
  };
  const parseUnary = (): number => {
    if (peek() === '+') {
      consume('+');
      return parseUnary();
    }
    if (peek() === '-') {
      consume('-');
      return -parseUnary();
    }
    return parsePower();
  };
  const parseTerm = (): number => {
    let value = parseUnary();
    while (peek() === '*' || peek() === '/' || peek() === '%') {
      const operator = consume() as string;
      const rhs = parseUnary();
      if ((operator === '/' || operator === '%') && rhs === 0) throw new BadRequestException('Division by zero is not allowed');
      value = ensureFinite(operator === '*' ? value * rhs : operator === '/' ? value / rhs : value % rhs);
    }
    return value;
  };
  const parseExpression = (): number => {
    let value = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const operator = consume() as string;
      const rhs = parseTerm();
      value = ensureFinite(operator === '+' ? value + rhs : value - rhs);
    }
    return value;
  };

  if (tokens.length === 0) throw new BadRequestException('Calculator expression is empty');
  const result = parseExpression();
  if (position !== tokens.length) throw new BadRequestException('Calculator expression has trailing or unsupported input');
  return result;
}

@Injectable()
export class AgentService {
  private readonly logger = new Logger(AgentService.name);
  private toolExecutors: Map<string, ToolExecutor> = new Map();
  private builtInTemplates: Map<AgentType, AgentTemplate> = new Map();

  constructor(
    @InjectRepository(AIAgent)
    private readonly agentRepo: Repository<AIAgent>,
    @InjectDataSource() private readonly ds: DataSource,
    private readonly config: ConfigService,
    private readonly llmService: LLMService,
    private readonly embeddingService: EmbeddingService,
    private readonly ragService: RAGService,
    private readonly promptTemplateService: PromptTemplateService,
  ) {
    this.initializeToolExecutors();
    this.initializeBuiltInTemplates();
  }

  private initializeToolExecutors() {
    // Web Search Tool
    this.toolExecutors.set('web_search', {
      async execute(name: string) {
        return throwToolUnavailable(name);
      },
    });

    // Calculator Tool
    this.toolExecutors.set('calculator', {
      execute: async (name: string, args: Record<string, any>) => {
        const expression = args.expression;
        if (typeof expression !== 'string' || !expression.trim() || expression.length > 256) {
          throw new BadRequestException('Calculator expression must be a non-empty string of at most 256 characters');
        }
        return { expression, result: evaluateArithmeticExpression(expression) };
      },
    });

    // Database Query Tool
    this.toolExecutors.set('database_query', {
      async execute(name: string) {
        return throwToolUnavailable(name);
      },
    });

    // Document Parser Tool
    this.toolExecutors.set('document_parser', {
      async execute(name: string) {
        return throwToolUnavailable(name);
      },
    });

    // Email Sender Tool
    this.toolExecutors.set('email_sender', {
      async execute(name: string) {
        return throwToolUnavailable(name);
      },
    });

    // Webhook Tool
    this.toolExecutors.set('webhook', {
      async execute(name: string) {
        return throwToolUnavailable(name);
      },
    });

    // RAG Search Tool
    this.toolExecutors.set('rag_search', {
      execute: async (name: string, args: Record<string, any>, context: ExecutionContext) => {
        const results = await this.ragService.search({
          organization_id: context.organizationId,
          collection_name: args.collection_name,
          query: args.query,
          top_k: args.top_k || 5,
        });
        return { results: results || [] };
      },
    });

    // Supplier Matching Tool
    this.toolExecutors.set('supplier_matching', {
      async execute(name: string) {
        return throwToolUnavailable(name);
      },
    });

    // Risk Assessment Tool
    this.toolExecutors.set('risk_assessment', {
      async execute(name: string) {
        return throwToolUnavailable(name);
      },
    });

    // Demand Forecasting Tool
    this.toolExecutors.set('demand_forecast', {
      async execute(name: string) {
        return throwToolUnavailable(name);
      },
    });
  }

  private initializeBuiltInTemplates() {
    // Procurement Agent Template
    this.builtInTemplates.set(AgentType.PROCUREMENT, {
      type: AgentType.PROCUREMENT,
      name: 'Procurement Assistant',
      description: 'Helps with sourcing, supplier evaluation, quote comparison, and purchase order creation',
      system_prompt: {
        template: `You are a procurement assistant for {{organization_name}}. Help users with:
- Finding and evaluating suppliers
- Creating and managing RFQs
- Comparing quotes
- Creating purchase orders
- Tracking deliveries
- Managing supplier relationships

Available tools: {{tools}}
Current context: {{context}}`,
        variables: {
          organization_name: { type: 'string', description: 'Organization name', required: true },
          tools: { type: 'string', description: 'Available tools description', required: false },
          context: { type: 'string', description: 'Current conversation context', required: false },
        },
      },
      tools: [
        { name: 'supplier_matching', type: ToolType.CUSTOM, description: 'Find suppliers for a product', parameters: { product: 'string', requirements: 'object' } },
        { name: 'rag_search', type: ToolType.CUSTOM, description: 'Search procurement knowledge base', parameters: { collection_name: 'string', query: 'string' } },
        { name: 'calculator', type: ToolType.CALCULATOR, description: 'Calculate costs, totals, etc.', parameters: { expression: 'string' } },
        { name: 'web_search', type: ToolType.WEB_SCRAPER, description: 'Search for market prices', parameters: { query: 'string' } },
      ],
      model: 'gpt-4o-mini',
      temperature: 0.3,
      examples: [
        { input: 'Find suppliers for steel beams', output: "I'll search for steel beam suppliers...", tools_used: ['supplier_matching'] },
      ],
    });

    // Supplier Analysis Agent
    this.builtInTemplates.set(AgentType.SUPPLIER_MATCHING, {
      type: AgentType.SUPPLIER_MATCHING,
      name: 'Supplier Matching Agent',
      description: 'Matches requirements to suppliers and evaluates fit',
      system_prompt: {
        template: `You are a supplier matching specialist. Analyze requirements and match with the best suppliers. Consider: capability, capacity, quality, price, delivery, and risk.`,
        variables: {},
      },
      tools: [
        { name: 'supplier_matching', type: ToolType.CUSTOM, description: 'Match requirements to suppliers', parameters: {} },
        { name: 'risk_assessment', type: ToolType.CUSTOM, description: 'Assess supplier risk', parameters: {} },
        { name: 'rag_search', type: ToolType.CUSTOM, description: 'Search supplier profiles', parameters: {} },
      ],
      model: 'gpt-4o-mini',
      temperature: 0.2,
      examples: [],
    });

    // Risk Assessment Agent
    this.builtInTemplates.set(AgentType.RISK_ASSESSMENT, {
      type: AgentType.RISK_ASSESSMENT,
      name: 'Risk Assessment Agent',
      description: 'Evaluates supply chain, financial, and operational risks',
      system_prompt: {
        template: `You are a risk assessment specialist. Evaluate risks across supply chain, financial, operational, and compliance dimensions. Provide risk scores, mitigation strategies, and monitoring recommendations.`,
        variables: {},
      },
      tools: [
        { name: 'risk_assessment', type: ToolType.CUSTOM, description: 'Assess various risk factors', parameters: {} },
        { name: 'rag_search', type: ToolType.CUSTOM, description: 'Search risk knowledge base', parameters: {} },
        { name: 'web_search', type: ToolType.WEB_SCRAPER, description: 'Search for risk news', parameters: {} },
      ],
      model: 'gpt-4o-mini',
      temperature: 0.2,
      examples: [],
    });

    // Demand Forecasting Agent
    this.builtInTemplates.set(AgentType.DEMAND_FORECASTING, {
      type: AgentType.DEMAND_FORECASTING,
      name: 'Demand Forecasting Agent',
      description: 'Predicts future demand using historical data and market signals',
      system_prompt: {
        template: `You are a demand forecasting specialist. Analyze historical sales, seasonality, market trends, and external factors to predict future demand. Provide confidence intervals and scenario analysis.`,
        variables: {},
      },
      tools: [
        { name: 'demand_forecast', type: ToolType.CUSTOM, description: 'Generate demand forecasts', parameters: {} },
        { name: 'database_query', type: ToolType.DATABASE, description: 'Query historical data', parameters: {} },
        { name: 'calculator', type: ToolType.CALCULATOR, description: 'Calculate statistics', parameters: {} },
      ],
      model: 'gpt-4o-mini',
      temperature: 0.3,
      examples: [],
    });

    // Contract Review Agent
    this.builtInTemplates.set(AgentType.CONTRACT_REVIEW, {
      type: AgentType.CONTRACT_REVIEW,
      name: 'Contract Review Agent',
      description: 'Reviews contracts for risks, obligations, and compliance',
      system_prompt: {
        template: `You are a contract review specialist. Analyze contracts for: key terms, obligations, risks, compliance issues, unfavorable clauses, and negotiation points. Provide a structured review with risk ratings.`,
        variables: {},
      },
      tools: [
        { name: 'document_parser', type: ToolType.DOCUMENT_PARSER, description: 'Parse contract documents', parameters: {} },
        { name: 'rag_search', type: ToolType.CUSTOM, description: 'Search contract templates and clauses', parameters: {} },
        { name: 'calculator', type: ToolType.CALCULATOR, description: 'Calculate financial terms', parameters: {} },
      ],
      model: 'gpt-4o-mini',
      temperature: 0.1,
      examples: [],
    });

    // Invoice Processing Agent
    this.builtInTemplates.set(AgentType.INVOICE_PROCESSING, {
      type: AgentType.INVOICE_PROCESSING,
      name: 'Invoice Processing Agent',
      description: 'Extracts, validates, and processes invoice data',
      system_prompt: {
        template: `You are an invoice processing specialist. Extract structured data from invoices, validate against POs and contracts, flag discrepancies, and prepare for payment processing.`,
        variables: {},
      },
      tools: [
        { name: 'document_parser', type: ToolType.DOCUMENT_PARSER, description: 'Parse invoice documents', parameters: {} },
        { name: 'database_query', type: ToolType.DATABASE, description: 'Query PO and contract data', parameters: {} },
        { name: 'calculator', type: ToolType.CALCULATOR, description: 'Validate amounts', parameters: {} },
      ],
      model: 'gpt-4o-mini',
      temperature: 0.1,
      examples: [],
    });

    // ESG Analysis Agent
    this.builtInTemplates.set(AgentType.ESG_ANALYSIS, {
      type: AgentType.ESG_ANALYSIS,
      name: 'ESG Analysis Agent',
      description: 'Analyzes environmental, social, and governance factors',
      system_prompt: {
        template: `You are an ESG analyst. Evaluate suppliers and operations on environmental impact, social responsibility, and governance practices. Provide scores, benchmarks, and improvement recommendations.`,
        variables: {},
      },
      tools: [
        { name: 'rag_search', type: ToolType.CUSTOM, description: 'Search ESG data and frameworks', parameters: {} },
        { name: 'web_search', type: ToolType.WEB_SCRAPER, description: 'Search for ESG reports', parameters: {} },
        { name: 'calculator', type: ToolType.CALCULATOR, description: 'Calculate ESG metrics', parameters: {} },
      ],
      model: 'gpt-4o-mini',
      temperature: 0.2,
      examples: [],
    });
  }

  async createAgent(
    organizationId: string,
    createdBy: string,
    data: {
      name: string;
      description?: string;
      type: AgentType;
      system_prompt?: AIAgent['system_prompt'];
      tools?: AIAgent['tools'];
      tool_config?: AIAgent['tool_config'];
      provider?: string;
      model?: string;
      temperature?: number;
      max_tokens?: number;
      top_p?: number;
      max_iterations?: number;
      max_tool_calls?: number;
      enable_memory?: boolean;
      memory_window?: number;
      memory_config?: AIAgent['memory_config'];
      guardrails?: AIAgent['guardrails'];
      examples?: AIAgent['examples'];
      is_template?: boolean;
      is_public?: boolean;
      from_template?: AgentType;
    },
  ): Promise<AIAgent> {
    let agentData = data;

    // If creating from built-in template, merge with template
    if (data.from_template) {
      const template = this.builtInTemplates.get(data.from_template);
      if (template) {
        agentData = {
          ...data,
          system_prompt: data.system_prompt || template.system_prompt,
          tools: data.tools || template.tools,
          model: data.model || template.model,
          temperature: data.temperature ?? template.temperature,
          examples: data.examples || template.examples,
        };
      }
    }

    const agent = this.agentRepo.create({
      organization_id: organizationId,
      created_by: createdBy,
      name: agentData.name,
      description: agentData.description,
      type: agentData.type,
      status: AgentStatus.DRAFT,
      is_template: agentData.is_template || false,
      is_public: agentData.is_public || false,
      system_prompt: agentData.system_prompt || { template: '', variables: {} },
      tools: agentData.tools,
      tool_config: agentData.tool_config,
      provider: agentData.provider || 'openai',
      model: agentData.model || 'gpt-4o-mini',
      temperature: agentData.temperature ?? 0.7,
      max_tokens: agentData.max_tokens ?? 4096,
      top_p: agentData.top_p ?? 1.0,
      max_iterations: agentData.max_iterations ?? 10,
      max_tool_calls: agentData.max_tool_calls ?? 5,
      enable_memory: agentData.enable_memory ?? true,
      memory_window: agentData.memory_window ?? 10,
      memory_config: agentData.memory_config,
      guardrails: agentData.guardrails,
      examples: agentData.examples,
    });

    return this.agentRepo.save(agent);
  }

  async getAgent(organizationId: string, agentId: string): Promise<AIAgent> {
    const agent = await this.agentRepo.findOne({
      where: { id: agentId, organization_id: organizationId },
    });
    if (!agent) throw new NotFoundException('Agent not found');
    return agent;
  }

  async listAgents(
    organizationId: string,
    options: { type?: AgentType; status?: AgentStatus; is_template?: boolean; page?: number; limit?: number } = {},
  ): Promise<{ items: AIAgent[]; total: number }> {
    const qb = this.agentRepo
      .createQueryBuilder('a')
      .where('a.organization_id = :orgId', { orgId: organizationId });

    if (options.type) qb.andWhere('a.type = :type', { type: options.type });
    if (options.status) qb.andWhere('a.status = :status', { status: options.status });
    if (options.is_template !== undefined) qb.andWhere('a.is_template = :isTemplate', { isTemplate: options.is_template });

    qb.orderBy('a.created_at', 'DESC')
      .skip((options.page - 1 || 0) * (options.limit || 20))
      .take(options.limit || 20);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async updateAgent(
    organizationId: string,
    agentId: string,
    data: Partial<AIAgent>,
    updatedBy: string,
  ): Promise<AIAgent> {
    const agent = await this.getAgent(organizationId, agentId);

    // Only allow certain fields to be updated
    const allowedFields = [
      'name', 'description', 'status', 'system_prompt', 'tools', 'tool_config',
      'provider', 'model', 'temperature', 'max_tokens', 'top_p',
      'max_iterations', 'max_tool_calls', 'enable_memory', 'memory_window',
      'memory_config', 'guardrails', 'examples', 'is_public',
    ];

    for (const key of allowedFields) {
      if (data[key] !== undefined) {
        (agent as any)[key] = data[key];
      }
    }

    agent.updated_at = new Date();
    return this.agentRepo.save(agent);
  }

  async deleteAgent(organizationId: string, agentId: string): Promise<void> {
    const agent = await this.getAgent(organizationId, agentId);
    await this.agentRepo.remove(agent);
  }

  async executeAgent(request: AgentExecutionRequest): Promise<AgentExecutionResult> {
    const agent = await this.getAgent(request.organization_id, request.agent_id);

    if (agent.status !== AgentStatus.ACTIVE && agent.status !== AgentStatus.DRAFT) {
      throw new BadRequestException(`Agent is not active (status: ${agent.status})`);
    }

    const executionId = randomUUID();
    const startedAt = new Date();
    await this.ds.query(
      `INSERT INTO llm_agent_executions
       (id, agent_id, organization_id, triggered_by, status, input, context, total_steps, started_at)
       VALUES ($1, $2, $3, $4, 'running', $5::jsonb, $6::jsonb, $7, $8)`,
      [executionId, agent.id, request.organization_id, request.user_id || null, JSON.stringify({ prompt: request.input }), JSON.stringify(request.context || {}), request.override_config?.max_iterations || agent.max_iterations, startedAt],
    );

    try {
      let conversationId = request.conversation_id;
      if (!conversationId) {
        const conversation = await this.llmService.createConversation(request.organization_id, request.user_id, {
          provider: agent.provider as any,
          model: agent.model as any,
          temperature: agent.temperature,
          max_tokens: agent.max_tokens,
          top_p: agent.top_p,
          tools: agent.tools?.map(t => ({
            type: 'function',
            function: {
              name: t.name,
              description: t.description,
              parameters: t.parameters,
            },
          })),
        });
        conversationId = conversation.id;
      }

      await this.llmService.addMessage(conversationId, {
        role: MessageRole.USER,
        content: request.input,
      });

      const systemPrompt = this.renderSystemPrompt(agent, request.context || {});
      const result = await this.runAgentLoop(agent, conversationId, request, systemPrompt);
      const completedAt = new Date();
      const steps = result.tool_calls.map((call, index) => ({
        step_id: `tool-${index + 1}`,
        name: call.name,
        type: 'tool',
        status: call.success ? 'completed' : 'failed',
        input: call.arguments,
        output: call.result || {},
        started_at: startedAt,
        completed_at: completedAt,
        error: call.error || null,
        iterations: result.iterations,
      }));
      await this.ds.query(
        `UPDATE llm_agent_executions SET status = 'completed', output = $1::jsonb, steps = $2::jsonb,
         current_step = $3, iterations = $4, tokens_used = $5, cost_usd = $6, completed_at = $7
         WHERE id = $8 AND organization_id = $9`,
        [JSON.stringify({ text: result.output, conversation_id: result.conversation_id }), JSON.stringify(steps), steps.length, result.iterations, result.tokens_used.total, result.cost_usd, completedAt, executionId, request.organization_id],
      );
      return result;
    } catch (error) {
      const completedAt = new Date();
      const message = error instanceof Error ? error.message : 'Agent execution failed';
      await this.ds.query(
        `UPDATE llm_agent_executions SET status = 'failed', error = $1, completed_at = $2
         WHERE id = $3 AND organization_id = $4`,
        [message, completedAt, executionId, request.organization_id],
      );
      throw error;
    }
  }

  private renderSystemPrompt(agent: AIAgent, context: Record<string, any>): string {
    let prompt = agent.system_prompt.template;
    const variables = agent.system_prompt.variables || {};

    // Replace variables
    for (const [key, value] of Object.entries(context)) {
      const placeholder = `{{${key}}}`;
      prompt = prompt.replace(new RegExp(placeholder, 'g'), String(value));
    }

    // Replace tool descriptions
    if (prompt.includes('{{tools}}') && agent.tools) {
      const toolDescriptions = agent.tools
        .map(t => `- ${t.name}: ${t.description}`)
        .join('\n');
      prompt = prompt.replace('{{tools}}', toolDescriptions);
    }

    // Replace context
    if (prompt.includes('{{context}}')) {
      prompt = prompt.replace('{{context}}', JSON.stringify(context, null, 2));
    }

    return prompt;
  }

  private async runAgentLoop(
    agent: AIAgent,
    conversationId: string,
    request: AgentExecutionRequest,
    systemPrompt: string,
  ): Promise<AgentExecutionResult> {
    const maxIterations = request.override_config?.max_iterations ?? agent.max_iterations;
    const maxToolCalls = request.override_config?.max_tool_calls ?? agent.max_tool_calls;
    const allowedTools = request.override_config?.tools;

    const availableTools = agent.tools?.filter(t =>
      !allowedTools || allowedTools.includes(t.name)
    ) || [];

    const toolCalls: AgentExecutionResult['tool_calls'] = [];
    let totalPromptTokens = 0;
    let totalCompletionTokens = 0;
    let totalCost = 0;
    let iterations = 0;

    for (let i = 0; i < maxIterations; i++) {
      iterations++;

      // Get conversation messages
      const messages = await this.llmService['messageRepo'].find({
        where: { conversation_id: conversationId },
        order: { created_at: 'ASC' },
        take: agent.memory_window,
      });

      // Build messages for LLM
      const llmMessages = [
        { role: MessageRole.SYSTEM, content: systemPrompt },
        ...messages.map(m => ({
          role: m.role,
          content: m.content,
          ...(m.tool_calls && { tool_calls: m.tool_calls }),
          ...(m.tool_call_id && { tool_call_id: m.tool_call_id }),
        })),
      ];

      // Call LLM
      const response = await this.llmService.chatCompletion({
        organization_id: request.organization_id,
        user_id: request.user_id,
        conversation_id: conversationId,
        messages: llmMessages.slice(1), // Exclude system message as it's in conversation
        model: agent.model as any,
        temperature: agent.temperature,
        max_tokens: agent.max_tokens,
        top_p: agent.top_p,
        tools: availableTools.map(t => ({
          type: 'function',
          function: {
            name: t.name,
            description: t.description,
            parameters: t.parameters,
          },
        })),
      });

      totalPromptTokens += response.usage.prompt_tokens;
      totalCompletionTokens += response.usage.completion_tokens;
      totalCost += response.usage.estimated_cost_usd;

      // Check for tool calls
      const assistantMessage = response.message;
      const toolCallsInResponse = assistantMessage.tool_calls || [];

      if (toolCallsInResponse.length === 0) {
        // No tool calls, return final answer
        return {
          conversation_id: conversationId,
          output: assistantMessage.content,
          tool_calls: toolCalls,
          iterations,
          tokens_used: {
            prompt: totalPromptTokens,
            completion: totalCompletionTokens,
            total: totalPromptTokens + totalCompletionTokens,
          },
          cost_usd: totalCost,
          finish_reason: response.finish_reason,
          metadata: { agent_id: agent.id, agent_name: agent.name },
        };
      }

      // Execute tool calls
      if (toolCallsInResponse.length > maxToolCalls) {
        throw new BadRequestException(`Too many tool calls: ${toolCallsInResponse.length} > ${maxToolCalls}`);
      }

      for (const toolCall of toolCallsInResponse) {
        const toolName = toolCall.function.name;
        const toolArgs = JSON.parse(toolCall.function.arguments);
        const toolExecutor = this.toolExecutors.get(toolName);

        let result: any;
        let success = true;
        let error: string | undefined;

        if (!toolExecutor) {
          result = { error: `Tool '${toolName}' not found` };
          success = false;
          error = `Tool '${toolName}' not found`;
        } else {
          try {
            const context: ExecutionContext = {
              organizationId: request.organization_id,
              userId: request.user_id,
              conversationId,
              agent,
              variables: request.context || {},
            };
            result = await toolExecutor.execute(toolName, toolArgs, context);
          } catch (err) {
            result = { error: err.message };
            success = false;
            error = err.message;
          }
        }

        toolCalls.push({
          name: toolName,
          arguments: toolArgs,
          result,
          success,
          error,
        });

        // Add tool result to conversation
        await this.llmService.addMessage(conversationId, {
          role: MessageRole.TOOL,
          content: JSON.stringify(result),
          tool_call_id: toolCall.id,
          name: toolName,
        });
      }

      // Check if we should continue
      if (iterations >= maxIterations) {
        break;
      }
    }

    // Max iterations reached, get final response
    const finalResponse = await this.llmService.chatCompletion({
      organization_id: request.organization_id,
      user_id: request.user_id,
      conversation_id: conversationId,
      messages: [{ role: MessageRole.USER, content: 'Please provide a final answer based on the tool results.' }],
      model: agent.model as any,
      temperature: agent.temperature,
      max_tokens: agent.max_tokens,
    });

    return {
      conversation_id: conversationId,
      output: finalResponse.message.content,
      tool_calls: toolCalls,
      iterations,
      tokens_used: {
        prompt: totalPromptTokens + finalResponse.usage.prompt_tokens,
        completion: totalCompletionTokens + finalResponse.usage.completion_tokens,
        total: totalPromptTokens + totalCompletionTokens + finalResponse.usage.total_tokens,
      },
      cost_usd: totalCost + finalResponse.usage.estimated_cost_usd,
      finish_reason: 'max_iterations',
      metadata: { agent_id: agent.id, agent_name: agent.name },
    };
  }

  async *streamExecuteAgent(request: AgentExecutionRequest): AsyncGenerator<{
    type: 'token' | 'tool_call' | 'tool_result' | 'complete' | 'error';
    data: any;
  }> {
    // Simplified streaming - in production, implement proper streaming with tool calls
    try {
      const result = await this.executeAgent(request);
      yield { type: 'complete', data: result };
    } catch (error) {
      yield { type: 'error', data: { message: error.message } };
    }
  }

  async getAgentTemplates(): Promise<AgentTemplate[]> {
    return Array.from(this.builtInTemplates.values());
  }

  async getAgentStats(organizationId: string, agentId: string): Promise<{
    total_executions: number;
    total_tokens: number;
    total_cost_usd: number;
    avg_iterations: number;
    avg_latency_ms: number;
    success_rate: number;
    tool_usage: Record<string, number>;
  }> {
    const agent = await this.getAgent(organizationId, agentId);

    return {
      total_executions: agent.total_conversations,
      total_tokens: agent.total_tokens,
      total_cost_usd: Number(agent.total_cost_usd),
      avg_iterations: 0, // Would need execution logs
      avg_latency_ms: 0,
      success_rate: 1.0,
      tool_usage: {},
    };
  }

  async duplicateAgent(organizationId: string, agentId: string, newName: string, createdBy: string): Promise<AIAgent> {
    const agent = await this.getAgent(organizationId, agentId);

    const newAgent = this.agentRepo.create({
      organization_id: organizationId,
      created_by: createdBy,
      name: newName,
      description: agent.description,
      type: agent.type,
      status: AgentStatus.DRAFT,
      is_template: false,
      is_public: false,
      system_prompt: agent.system_prompt,
      tools: agent.tools,
      tool_config: agent.tool_config,
      provider: agent.provider,
      model: agent.model,
      temperature: agent.temperature,
      max_tokens: agent.max_tokens,
      top_p: agent.top_p,
      max_iterations: agent.max_iterations,
      max_tool_calls: agent.max_tool_calls,
      enable_memory: agent.enable_memory,
      memory_window: agent.memory_window,
      memory_config: agent.memory_config,
      guardrails: agent.guardrails,
      examples: agent.examples,
    });

    return this.agentRepo.save(newAgent);
  }
}
