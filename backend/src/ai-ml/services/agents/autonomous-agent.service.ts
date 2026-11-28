import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, LessThan } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import {
  AiAgentEntity,
  AiAgentExecutionEntity,
  AgentType,
  AgentStatus,
  AgentExecutionStatus,
} from '../../entities/agent/index';
import { AgentStepStatus as StepStatus } from '../../entities/agent/ai-agent-step.entity';
import { LLMModel, MessageRole } from '../../entities/llm-conversation.entity';
import { LLMService } from '../llm.service';
import { EmbeddingService } from '../embedding.service';
import { RAGService } from '../rag/rag.service';
import { ToolRegistryService } from './tool-registry.service';
import { MemoryService } from './memory.service';
import { PlanningService } from './planning.service';

export interface AutonomousAgentConfig {
  maxIterations: number;
  maxToolCalls: number;
  maxExecutionTimeMs: number;
  confidenceThreshold: number;
  autoApproveThreshold: number;
  enableSelfCorrection: boolean;
  enableLearning: boolean;
  enablePlanning: boolean;
  memoryWindow: number;
  guardrails: AgentGuardrails;
}

export interface AgentGuardrails {
  maxSpendPerAction: number;
  maxSpendPerExecution: number;
  requireApprovalAbove: number;
  allowedActions: string[];
  blockedActions: string[];
  requireHumanFor: string[];
  maxConcurrentExecutions: number;
  rateLimitPerMinute: number;
}

export interface ExecutionContext {
  organizationId: string;
  userId: string;
  agentId: string;
  input: any;
  metadata?: Record<string, any>;
  availableTools: string[];
  budget?: { allocated: number; spent: number };
  parentExecutionId?: string;
}

export interface ToolCall {
  id: string;
  tool: string;
  parameters: Record<string, any>;
  result?: any;
  error?: string;
  startedAt: Date;
  completedAt?: Date;
  confidence: number;
}

export interface AgentDecision {
  action: 'tool_call' | 'respond' | 'plan' | 'delegate' | 'request_approval' | 'wait' | 'complete' | 'error';
  reasoning: string;
  confidence: number;
  toolCall?: ToolCall;
  response?: string;
  error?: string;
  plan?: ExecutionPlan;
  delegation?: { agentId: string; task: string };
  approvalRequest?: ApprovalRequest;
  waitCondition?: WaitCondition;
}

export interface ExecutionPlan {
  steps: PlanStep[];
  estimatedDuration: number;
  estimatedCost: number;
  riskLevel: 'low' | 'medium' | 'high';
  requiresApproval: boolean;
}

export interface PlanStep {
  id: string;
  description: string;
  tool: string;
  parameters: Record<string, any>;
  dependsOn: string[];
  estimatedDuration: number;
  fallback?: PlanStep;
}

export interface ApprovalRequest {
  id: string;
  reason: string;
  details: Record<string, any>;
  estimatedImpact: { cost?: number; time?: number; risk?: string };
  requestedAt: Date;
  expiresAt: Date;
  status: 'pending' | 'approved' | 'rejected' | 'expired';
  approvedBy?: string;
  approvedAt?: Date;
}

export interface WaitCondition {
  type: 'time' | 'event' | 'external' | 'human';
  condition: string;
  timeoutMs: number;
  checkIntervalMs: number;
}

export interface AgentMemory {
  shortTerm: MemoryEntry[];
  longTerm: MemoryEntry[];
  episodic: EpisodicMemory[];
  semantic: SemanticMemory[];
  procedural: ProceduralMemory[];
}

export interface MemoryEntry {
  id: string;
  type: 'observation' | 'action' | 'result' | 'reflection' | 'fact';
  content: any;
  importance: number;
  timestamp: Date;
  tags: string[];
  embedding?: number[];
}

export interface EpisodicMemory {
  id: string;
  executionId: string;
  task: string;
  outcome: 'success' | 'partial' | 'failure';
  keyLearnings: string[];
  timestamp: Date;
}

export interface SemanticMemory {
  id: string;
  concept: string;
  knowledge: Record<string, any>;
  confidence: number;
  source: string;
  lastUpdated: Date;
  accessCount: number;
}

export interface ProceduralMemory {
  id: string;
  procedure: string;
  steps: PlanStep[];
  successRate: number;
  avgDuration: number;
  lastUsed: Date;
  useCount: number;
}

@Injectable()
export class AutonomousAgentService implements OnModuleInit {
  private readonly logger = new Logger(AutonomousAgentService.name);
  private agentConfigs: Map<string, AutonomousAgentConfig> = new Map();
  private activeExecutions: Map<string, ExecutionContext> = new Map();

  constructor(
    @InjectRepository(AiAgentEntity)
    private readonly agentRepository: Repository<AiAgentEntity>,
    @InjectRepository(AiAgentExecutionEntity)
    private readonly executionRepository: Repository<AiAgentExecutionEntity>,
    private readonly llmService: LLMService,
    private readonly embeddingService: EmbeddingService,
    private readonly ragService: RAGService,
    private readonly toolRegistry: ToolRegistryService,
    private readonly memoryService: MemoryService,
    private readonly planningService: PlanningService,
    private readonly eventEmitter: EventEmitter2,
    private readonly configService: ConfigService,
  ) {}

  async onModuleInit() {
    await this.loadAgentConfigs();
    this.logger.log('Autonomous Agent Service initialized');
  }

  private async loadAgentConfigs() {
    const agents = await this.agentRepository.find({ where: { status: AgentStatus.ACTIVE } });
    for (const agent of agents) {
      const config = this.buildAgentConfig(agent);
      this.agentConfigs.set(agent.id, config);
    }
  }

  private buildAgentConfig(agent: AiAgentEntity): AutonomousAgentConfig {
    const settings = agent.configuration || {};
    const defaults: AutonomousAgentConfig = {
      maxIterations: agent.max_iterations || 20,
      maxToolCalls: Number(settings.maxToolCalls) || 50,
      maxExecutionTimeMs: Number(settings.maxExecutionTimeMs) || (agent.timeout_seconds || 300) * 1000,
      confidenceThreshold: 0.75,
      autoApproveThreshold: 0.9,
      enableSelfCorrection: true,
      enableLearning: true,
      enablePlanning: true,
      memoryWindow: Number(settings.memoryWindow) || 50,
      guardrails: {
        maxSpendPerAction: 10000,
        maxSpendPerExecution: 50000,
        requireApprovalAbove: 5000,
        allowedActions: Object.keys(agent.tools || {}),
        blockedActions: [],
        requireHumanFor: ['delete_data', 'transfer_funds', 'modify_permissions', 'send_external_communication'],
        maxConcurrentExecutions: 3,
        rateLimitPerMinute: 30,
      },
    };

    if (settings.toolConfig?.guardrails) {
      defaults.guardrails = { ...defaults.guardrails, ...settings.toolConfig.guardrails };
    }

    return defaults;
  }

  async executeAutonomous(context: ExecutionContext): Promise<AiAgentExecutionEntity> {
    const agent = await this.agentRepository.findOne({ where: { id: context.agentId } });
    if (!agent) throw new Error(`Agent ${context.agentId} not found`);

    const config = this.agentConfigs.get(agent.id) || this.buildAgentConfig(agent);

    // Check rate limits and concurrency
    await this.checkExecutionLimits(context, config);

    // Create execution record
    const execution = this.executionRepository.create({
      organization_id: context.organizationId,
      agent_id: agent.id,
      triggered_by: context.userId,
      status: AgentExecutionStatus.RUNNING,
      input: context.input,
      metadata: context.metadata,
      context: { ...(context.metadata || {}), parentExecutionId: context.parentExecutionId },
      started_at: new Date(),
      parent_execution_id: context.parentExecutionId,
    });
    await this.executionRepository.save(execution);

    this.activeExecutions.set(execution.id, context);
    this.eventEmitter.emit('agent.execution.started', { executionId: execution.id, agentId: agent.id });

    try {
      // Load relevant memory
      const memory = await this.memoryService.getRelevantMemory(agent.id, context.organizationId, context.input);

      // Generate initial plan if planning enabled
      let plan: ExecutionPlan | null = null;
      if (config.enablePlanning && agent.configuration?.enableMemory !== false) {
        plan = await this.planningService.createPlan(agent, context, memory);
        execution.metadata = { ...execution.metadata, initialPlan: plan };
        await this.executionRepository.save(execution);
      }

      // Execute autonomous loop
      const result = await this.runAutonomousLoop(execution, agent, config, context, memory, plan);

      // Update execution with final result
      execution.status = result.success ? AgentExecutionStatus.COMPLETED : AgentExecutionStatus.FAILED;
      execution.output = result.output;
      execution.completed_at = new Date();
      execution.duration_ms = Date.now() - execution.started_at.getTime();
      execution.total_tool_calls = result.totalToolCalls;
      execution.tokens_used = result.totalTokensUsed;
      await this.executionRepository.save(execution);

      // Learn from execution if enabled
      if (config.enableLearning) {
        await this.learnFromExecution(agent, execution, memory, result);
      }

      this.eventEmitter.emit('agent.execution.completed', {
        executionId: execution.id,
        agentId: agent.id,
        success: result.success
      });

      return execution;
    } catch (error) {
      this.logger.error(`Autonomous execution failed: ${error.message}`, error.stack);

      execution.status = AgentExecutionStatus.FAILED;
      execution.error = error.message;
      execution.completed_at = new Date();
      execution.duration_ms = Date.now() - execution.started_at.getTime();
      await this.executionRepository.save(execution);

      this.eventEmitter.emit('agent.execution.failed', { executionId: execution.id, error: error.message });
      throw error;
    } finally {
      this.activeExecutions.delete(execution.id);
    }
  }

  private async runAutonomousLoop(
    execution: AiAgentExecutionEntity,
    agent: AiAgentEntity,
    config: AutonomousAgentConfig,
    context: ExecutionContext,
    memory: AgentMemory,
    initialPlan: ExecutionPlan | null,
  ): Promise<{ success: boolean; output: any; totalToolCalls: number; totalTokensUsed: number }> {
    let totalToolCalls = 0;
    let totalTokensUsed = 0;
    let iteration = 0;
    let currentPlan = initialPlan;
    let pendingApprovals: Map<string, ApprovalRequest> = new Map();
    let waitConditions: Map<string, WaitCondition> = new Map();

    while (iteration < config.maxIterations) {
      iteration++;

      // Check timeout
      if (Date.now() - execution.started_at.getTime() > config.maxExecutionTimeMs) {
        throw new Error('Execution timeout exceeded');
      }

      // Check for completed wait conditions
      const readyWaits = await this.checkWaitConditions(waitConditions);
      for (const [id, condition] of readyWaits) {
        waitConditions.delete(id);
      }

      // Check for approved requests
      const approved = await this.checkApprovals(pendingApprovals);
      for (const [id, approval] of approved) {
        pendingApprovals.delete(id);
      }

      // Build context for decision making
      const decisionContext = this.buildDecisionContext(
        execution, agent, context, memory, currentPlan, pendingApprovals, waitConditions, iteration, config
      );

      // Get autonomous decision from LLM
      const decision = await this.getAutonomousDecision(agent, decisionContext, config);
      totalTokensUsed += decision.tokensUsed || 0;

      // Execute decision
      const stepResult = await this.executeDecision(
        execution, agent, context, decision, config, memory, pendingApprovals, waitConditions
      );

      totalToolCalls += stepResult.toolCallsCount;

      // Record step
      const step = {
        id: `${execution.id}:${iteration}`,
        step_id: `${execution.id}:${iteration}`,
        name: decision.action,
        type: decision.action,
        input: decision.toolCall?.parameters || {},
        output: stepResult.result || {},
        error: stepResult.error || null,
        status: stepResult.success ? StepStatus.COMPLETED : StepStatus.FAILED,
        iterations: iteration,
        action: decision.action,
        reasoning: decision.reasoning,
        toolCall: stepResult.toolCall,
        result: stepResult.result,
        started_at: stepResult.startedAt,
        completed_at: stepResult.completedAt,
        durationMs: stepResult.durationMs,
        tokensUsed: stepResult.tokensUsed,
        confidence: decision.confidence,
      };
      execution.steps = [...(execution.steps || []), step];
      execution.current_step = iteration;
      execution.total_steps = iteration;
      execution.iterations = iteration;
      execution.total_tool_calls = totalToolCalls;
      execution.tokens_used = totalTokensUsed;
      await this.executionRepository.save(execution);

      // Update memory
      await this.memoryService.recordExecutionStep(agent.id, context.organizationId, {
        executionId: execution.id,
        step: iteration,
        action: decision.action,
        reasoning: decision.reasoning,
        result: stepResult.result,
        success: stepResult.success,
      });

      // Handle different decision outcomes
      if (decision.action === 'complete') {
        return { success: true, output: stepResult.result, totalToolCalls, totalTokensUsed };
      }

      if (decision.action === 'error') {
        if (config.enableSelfCorrection && iteration < config.maxIterations - 1) {
          // Try to self-correct
          const correction = await this.attemptSelfCorrection(agent, decisionContext, stepResult.error);
          if (correction) continue;
        }
        return { success: false, output: { error: stepResult.error }, totalToolCalls, totalTokensUsed };
      }

      if (decision.action === 'request_approval') {
        const approvalId = await this.createApprovalRequest(execution, decision.approvalRequest!);
        pendingApprovals.set(approvalId, decision.approvalRequest!);
        continue;
      }

      if (decision.action === 'wait') {
        const waitId = `wait_${Date.now()}`;
        waitConditions.set(waitId, decision.waitCondition!);
        continue;
      }

      if (decision.action === 'plan' && decision.plan) {
        currentPlan = decision.plan;
        continue;
      }

      if (decision.action === 'delegate' && decision.delegation) {
        const delegatedResult = await this.delegateToAgent(
          context.organizationId, context.userId, decision.delegation.agentId, decision.delegation.task
        );
        // Continue with delegated result
        continue;
      }
    }

    return { success: false, output: { error: 'Max iterations reached' }, totalToolCalls, totalTokensUsed };
  }

  private buildDecisionContext(
    execution: AiAgentExecutionEntity,
    agent: AiAgentEntity,
    context: ExecutionContext,
    memory: AgentMemory,
    plan: ExecutionPlan | null,
    pendingApprovals: Map<string, ApprovalRequest>,
    waitConditions: Map<string, WaitCondition>,
    iteration: number,
    config: AutonomousAgentConfig,
  ): any {
    const recentSteps = execution.steps?.slice(-10) || [];
    const recentMemory = memory.shortTerm.slice(-config.memoryWindow);

    return {
      agent: {
        id: agent.id,
        name: agent.name,
        type: agent.type,
        description: agent.description,
        systemPrompt: agent.system_prompt,
        capabilities: Object.keys(agent.tools || {}),
      },
      execution: {
        id: execution.id,
        iteration,
        input: execution.input,
        stepsSoFar: recentSteps.map(s => ({
          action: s.action,
          reasoning: s.reasoning,
          result: s.result,
          error: s.error,
          success: s.status === StepStatus.COMPLETED,
        })),
      },
      plan: plan ? {
        steps: plan.steps.map(s => ({
          id: s.id,
          description: s.description,
          tool: s.tool,
          completed: recentSteps.some(rs => rs.toolCall?.tool === s.tool),
        })),
      } : null,
      memory: {
        recent: recentMemory,
        relevantFacts: memory.semantic.filter(m => m.confidence > 0.8).slice(0, 10),
        procedures: memory.procedural.filter(p => p.successRate > 0.7).slice(0, 5),
      },
      pendingApprovals: Array.from(pendingApprovals.entries()).map(([id, a]) => ({ id, ...a })),
      waitConditions: Array.from(waitConditions.entries()).map(([id, w]) => ({ id, ...w })),
      context: context.metadata,
      budget: context.budget,
      guardrails: this.agentConfigs.get(agent.id)?.guardrails,
      availableTools: this.toolRegistry.getAvailableTools(agent.id),
      timestamp: new Date().toISOString(),
    };
  }

  private async getAutonomousDecision(
    agent: AiAgentEntity,
    context: any,
    config: AutonomousAgentConfig,
  ): Promise<AgentDecision & { tokensUsed?: number }> {
    const systemPrompt = this.buildAutonomousSystemPrompt(agent, config);
    const userPrompt = this.buildDecisionPrompt(context);

    const response = await this.llmService.chatCompletion({
      organizationId: context.execution.organizationId || context.organizationId,
      userId: context.execution.userId || context.userId,
      messages: [
        { role: MessageRole.SYSTEM, content: systemPrompt },
        { role: MessageRole.USER, content: userPrompt },
      ],
      model: (agent.llm_model as LLMModel) || LLMModel.GPT_4O,
      temperature: 0.1,
      maxTokens: 2000,
      response_format: { type: 'json_object' },
      tools: this.toolRegistry.getToolDefinitions(agent.id),
      tool_choice: 'auto',
    });

    return this.parseDecisionResponse(response);
  }

  private buildAutonomousSystemPrompt(agent: AiAgentEntity, config: AutonomousAgentConfig): string {
    return `You are ${agent.name}, an autonomous AI agent for IndNetGlobal B2B procurement platform.

AGENT IDENTITY:
- Type: ${agent.type}
- Description: ${agent.description}
- Capabilities: ${agent.tools?.map(t => t.name).join(', ') || 'General purpose'}

AUTONOMY CONFIGURATION:
- Max iterations: ${config.maxIterations}
- Max tool calls: ${config.maxToolCalls}
- Confidence threshold: ${config.confidenceThreshold}
- Auto-approve threshold: ${config.autoApproveThreshold}
- Self-correction: ${config.enableSelfCorrection ? 'Enabled' : 'Disabled'}
- Learning: ${config.enableLearning ? 'Enabled' : 'Disabled'}

GUARDRAILS:
- Max spend per action: ₹${config.guardrails.maxSpendPerAction.toLocaleString()}
- Max spend per execution: ₹${config.guardrails.maxSpendPerExecution.toLocaleString()}
- Require approval above: ₹${config.guardrails.requireApprovalAbove.toLocaleString()}
- Require human for: ${config.guardrails.requireHumanFor.join(', ') || 'None'}
- Max concurrent: ${config.guardrails.maxConcurrentExecutions}
- Rate limit: ${config.guardrails.rateLimitPerMinute}/min

DECISION FRAMEWORK:
You operate in a structured decision loop. For each iteration, you MUST respond with a JSON object containing:
{
  "action": "tool_call|respond|plan|delegate|request_approval|wait|complete|error",
  "reasoning": "Your detailed reasoning for this decision",
  "confidence": 0.0-1.0,
  "toolCall": { "tool": "tool_name", "parameters": {...} },  // if action is tool_call
  "response": "Final response to user",  // if action is respond or complete
  "plan": { "steps": [...] },  // if action is plan
  "delegation": { "agentId": "...", "task": "..." },  // if action is delegate
  "approvalRequest": { "reason": "...", "details": {...} },  // if action is request_approval
  "waitCondition": { "type": "...", "condition": "...", "timeoutMs": ... }  // if action is wait
}

AVAILABLE ACTIONS:
1. tool_call - Execute a tool with parameters
2. respond - Provide intermediate response to user
3. plan - Create or update execution plan
4. delegate - Delegate to another specialized agent
5. request_approval - Request human approval for high-impact action
6. wait - Wait for external condition (time, event, human input)
7. complete - Task completed successfully
8. error - Unrecoverable error occurred

PRINCIPLES:
- Always reason step by step before acting
- Prefer tool calls over assumptions
- Request approval for actions exceeding guardrails
- Learn from failures and self-correct
- Maintain context across iterations
- Prioritize user intent and safety`;
  }

  private buildDecisionPrompt(context: any): string {
    return `CURRENT CONTEXT:
${JSON.stringify(context, null, 2)}

Based on the above context, make your next autonomous decision. Consider:
1. What has been accomplished so far?
2. What remains to be done?
3. Are there any blockers or pending approvals?
4. What is the optimal next action?
5. Do you need to request approval, wait, or can you proceed?

Respond with the JSON decision object only.`;
  }

  private parseDecisionResponse(response: any): AgentDecision & { tokensUsed?: number } {
    try {
      const content = response.content || response.choices?.[0]?.message?.content;
      const parsed = JSON.parse(content);
      return { ...parsed, tokensUsed: response.usage?.total_tokens };
    } catch (error) {
      this.logger.error('Failed to parse decision response', error);
      return {
        action: 'error',
        reasoning: 'Failed to parse LLM response',
        confidence: 0,
        error: 'Invalid decision format from LLM',
      };
    }
  }

  private async executeDecision(
    execution: AiAgentExecutionEntity,
    agent: AiAgentEntity,
    context: ExecutionContext,
    decision: AgentDecision,
    config: AutonomousAgentConfig,
    memory: AgentMemory,
    pendingApprovals: Map<string, ApprovalRequest>,
    waitConditions: Map<string, WaitCondition>,
  ): Promise<{
    success: boolean;
    result: any;
    error?: string;
    toolCall?: ToolCall;
    toolCallsCount: number;
    tokensUsed: number;
    startedAt: Date;
    completedAt: Date;
    durationMs: number;
  }> {
    const startedAt = new Date();
    let toolCallsCount = 0;
    let tokensUsed = 0;

    try {
      switch (decision.action) {
        case 'tool_call':
          if (!decision.toolCall) throw new Error('Tool call missing');

          // Validate against guardrails
          await this.validateToolCall(decision.toolCall, config.guardrails, context);

          const toolResult = await this.toolRegistry.executeTool(
            decision.toolCall.tool,
            decision.toolCall.parameters,
            { organizationId: context.organizationId, userId: context.userId, executionId: execution.id, agentId: agent.id }
          );

          toolCallsCount = 1;
          tokensUsed = toolResult.tokensUsed || 0;

          return {
            success: !toolResult.error,
            result: toolResult.result,
            error: toolResult.error,
            toolCall: { ...decision.toolCall, result: toolResult.result, error: toolResult.error, completedAt: new Date(), confidence: decision.confidence },
            toolCallsCount,
            tokensUsed,
            startedAt,
            completedAt: new Date(),
            durationMs: Date.now() - startedAt.getTime(),
          };

        case 'respond':
        case 'complete':
          return {
            success: true,
            result: { response: decision.response },
            toolCallsCount: 0,
            tokensUsed: 0,
            startedAt,
            completedAt: new Date(),
            durationMs: Date.now() - startedAt.getTime(),
          };

        case 'plan':
          return {
            success: true,
            result: { plan: decision.plan },
            toolCallsCount: 0,
            tokensUsed: 0,
            startedAt,
            completedAt: new Date(),
            durationMs: Date.now() - startedAt.getTime(),
          };

        case 'request_approval':
          return {
            success: true,
            result: { approvalRequested: true, request: decision.approvalRequest },
            toolCallsCount: 0,
            tokensUsed: 0,
            startedAt,
            completedAt: new Date(),
            durationMs: Date.now() - startedAt.getTime(),
          };

        case 'wait':
          return {
            success: true,
            result: { waiting: true, condition: decision.waitCondition },
            toolCallsCount: 0,
            tokensUsed: 0,
            startedAt,
            completedAt: new Date(),
            durationMs: Date.now() - startedAt.getTime(),
          };

        case 'delegate':
          return {
            success: true,
            result: { delegated: true, delegation: decision.delegation },
            toolCallsCount: 0,
            tokensUsed: 0,
            startedAt,
            completedAt: new Date(),
            durationMs: Date.now() - startedAt.getTime(),
          };

        case 'error':
          return {
            success: false,
            result: null,
            error: decision.error || 'Unknown error',
            toolCallsCount: 0,
            tokensUsed: 0,
            startedAt,
            completedAt: new Date(),
            durationMs: Date.now() - startedAt.getTime(),
          };

        default:
          throw new Error(`Unknown action: ${decision.action}`);
      }
    } catch (error) {
      return {
        success: false,
        result: null,
        error: error.message,
        toolCallsCount,
        tokensUsed,
        startedAt,
        completedAt: new Date(),
        durationMs: Date.now() - startedAt.getTime(),
      };
    }
  }

  private async validateToolCall(toolCall: ToolCall, guardrails: AgentGuardrails, context: ExecutionContext) {
    // Check if tool is allowed
    if (guardrails.allowedActions.length > 0 && !guardrails.allowedActions.includes(toolCall.tool)) {
      throw new Error(`Tool ${toolCall.tool} not in allowed actions`);
    }
    if (guardrails.blockedActions.includes(toolCall.tool)) {
      throw new Error(`Tool ${toolCall.tool} is blocked`);
    }
    if (guardrails.requireHumanFor.includes(toolCall.tool)) {
      throw new Error(`Tool ${toolCall.tool} requires human approval`);
    }

    // Check spend limits
    const estimatedCost = this.estimateToolCost(toolCall);
    if (estimatedCost > guardrails.maxSpendPerAction) {
      throw new Error(`Tool cost ₹${estimatedCost} exceeds max per action ₹${guardrails.maxSpendPerAction}`);
    }

    const executionSpent = context.budget?.spent || 0;
    if (executionSpent + estimatedCost > guardrails.maxSpendPerExecution) {
      throw new Error(`Execution spend would exceed max ₹${guardrails.maxSpendPerExecution}`);
    }

    if (estimatedCost > guardrails.requireApprovalAbove) {
      throw new Error(`Tool cost ₹${estimatedCost} requires approval (threshold: ₹${guardrails.requireApprovalAbove})`);
    }
  }

  private estimateToolCost(toolCall: ToolCall): number {
    // Estimate cost based on tool type and parameters
    const costMap: Record<string, number> = {
      'create_purchase_order': 1000,
      'send_rfq': 500,
      'analyze_quote': 200,
      'generate_report': 100,
      'query_database': 50,
      'search_web': 10,
      'calculate': 1,
    };
    return costMap[toolCall.tool] || 100;
  }

  private async checkExecutionLimits(context: ExecutionContext, config: AutonomousAgentConfig) {
    const activeCount = this.activeExecutions.size;
    if (activeCount >= config.guardrails.maxConcurrentExecutions) {
      throw new Error(`Max concurrent executions (${config.guardrails.maxConcurrentExecutions}) reached`);
    }

    // Check rate limit per organization
    // Implementation would check recent executions in time window
  }

  private async checkWaitConditions(waitConditions: Map<string, WaitCondition>): Promise<Map<string, WaitCondition>> {
    const ready = new Map<string, WaitCondition>();
    const now = Date.now();

    for (const [id, condition] of waitConditions) {
      let isReady = false;

      switch (condition.type) {
        case 'time':
          isReady = now >= new Date(condition.condition).getTime();
          break;
        case 'event':
          // Would check event store
          isReady = await this.checkEventCondition(condition.condition);
          break;
        case 'external':
          // Would check external API
          isReady = await this.checkExternalCondition(condition.condition);
          break;
        case 'human':
          // Would check for human input
          isReady = await this.checkHumanInput(condition.condition);
          break;
      }

      if (isReady) {
        ready.set(id, condition);
      }
    }

    return ready;
  }

  private async checkEventCondition(condition: string): Promise<boolean> { return false; }
  private async checkExternalCondition(condition: string): Promise<boolean> { return false; }
  private async checkHumanInput(condition: string): Promise<boolean> { return false; }

  private async checkApprovals(pendingApprovals: Map<string, ApprovalRequest>): Promise<Map<string, ApprovalRequest>> {
    const approved = new Map<string, ApprovalRequest>();

    for (const [id, approval] of pendingApprovals) {
      // Check if approval was granted (would query approval system)
      const status = await this.getApprovalStatus(id);
      if (status === 'approved') {
        approved.set(id, approval);
      } else if (status === 'rejected' || status === 'expired') {
        // Handle rejection/expiry
        throw new Error(`Approval ${id} was ${status}`);
      }
    }

    return approved;
  }

  private async getApprovalStatus(approvalId: string): Promise<'pending' | 'approved' | 'rejected' | 'expired'> {
    // Would query approval system
    return 'pending';
  }

  private async createApprovalRequest(execution: AiAgentExecutionEntity, request: ApprovalRequest): Promise<string> {
    // Would create approval request in system
    return `approval_${Date.now()}`;
  }

  private async attemptSelfCorrection(
    agent: AiAgentEntity,
    context: any,
    error: string,
  ): Promise<boolean> {
    // Use LLM to analyze error and suggest correction
    const correctionPrompt = `The last action failed with error: ${error}

Context: ${JSON.stringify(context, null, 2)}

Suggest a correction strategy. Should the agent:
1. Retry with different parameters?
2. Use a different tool?
3. Request additional information?
4. Delegate to another agent?
5. Request human help?

Respond with JSON: { "strategy": "...", "details": {...} }`;

    try {
      const response = await this.llmService.chatCompletion({
        organizationId: context.organizationId,
        userId: context.userId,
        messages: [{ role: MessageRole.USER, content: correctionPrompt }],
        model: LLMModel.GPT_4O_MINI,
        temperature: 0.2,
        maxTokens: 1000,
        response_format: { type: 'json_object' },
      });

      const correction = JSON.parse(response.content);
      this.logger.log(`Self-correction strategy: ${correction.strategy}`);
      return true;
    } catch {
      return false;
    }
  }

  private async delegateToAgent(
    organizationId: string,
    userId: string,
    targetAgentId: string,
    task: string,
  ): Promise<any> {
    const targetAgent = await this.agentRepository.findOne({ where: { id: targetAgentId, status: AgentStatus.ACTIVE } });
    if (!targetAgent) throw new Error(`Target agent ${targetAgentId} not found`);

    return this.executeAutonomous({
      organizationId,
      userId,
      agentId: targetAgentId,
      input: { task, delegatedFrom: targetAgentId },
      metadata: { delegated: true },
      availableTools: this.toolRegistry.getAvailableTools(targetAgentId),
    });
  }

  private async learnFromExecution(
    agent: AiAgentEntity,
    execution: AiAgentExecutionEntity,
    memory: AgentMemory,
    result: { success: boolean; output: any; totalToolCalls: number; totalTokensUsed: number },
  ) {
    // Extract learnings
    const learnings = await this.extractLearnings(agent, execution, result);

    // Update semantic memory
    for (const learning of learnings) {
      await this.memoryService.updateSemanticMemory(agent.id, execution.organization_id, learning);
    }

    // Update procedural memory if successful
    if (result.success && execution.steps && execution.steps.length > 0) {
      const procedure = this.extractProcedure(execution);
      await this.memoryService.updateProceduralMemory(agent.id, execution.organization_id, procedure);
    }

    // Record episodic memory
    await this.memoryService.recordEpisodicMemory(agent.id, execution.organization_id, {
      executionId: execution.id,
      task: execution.input?.task || 'Autonomous execution',
      outcome: result.success ? 'success' : 'failure',
      keyLearnings: learnings.map(l => l.concept),
      timestamp: new Date(),
    });
  }

  private async extractLearnings(
    agent: AiAgentEntity,
    execution: AiAgentExecutionEntity,
    result: any,
  ): Promise<Array<{ concept: string; knowledge: any; confidence: number; source: string }>> {
    // Use LLM to extract key learnings
    const prompt = `Analyze this agent execution and extract key learnings:

Execution: ${JSON.stringify({
  agent: agent.name,
  input: execution.input,
  steps: execution.steps?.map(s => ({ action: s.action, tool: s.toolCall?.tool, success: s.status === 'completed' })),
  success: result.success,
  output: result.output,
}, null, 2)}

Extract learnings as JSON array: [{ "concept": "...", "knowledge": {...}, "confidence": 0.0-1.0, "source": "execution_${execution.id}" }]`;

    try {
      const response = await this.llmService.chatCompletion({
        organizationId: execution.organization_id,
        userId: execution.triggered_by,
        messages: [{ role: MessageRole.USER, content: prompt }],
        model: LLMModel.GPT_4O_MINI,
        temperature: 0.3,
        maxTokens: 2000,
        response_format: { type: 'json_object' },
      });
      return JSON.parse(response.content).learnings || [];
    } catch {
      return [];
    }
  }

  private extractProcedure(execution: AiAgentExecutionEntity): { procedure: string; steps: PlanStep[]; successRate: number; avgDuration: number; avgToolCalls: number } {
    return {
      procedure: execution.input?.task || 'Unknown procedure',
      steps: execution.steps?.filter(s => s.toolCall).map(s => ({
        id: s.step_id,
        description: s.reasoning || '',
        tool: s.toolCall?.tool || '',
        parameters: s.toolCall?.parameters || {},
        dependsOn: [],
        estimatedDuration: s.durationMs || 0,
      })) || [],
      successRate: execution.status === 'completed' ? 1 : 0,
      avgDuration: execution.duration_ms || 0,
      avgToolCalls: execution.total_tool_calls || 0,
    };
  }

  // Scheduled tasks
  @Cron(CronExpression.EVERY_5_MINUTES)
  async cleanupStaleExecutions() {
    const staleThreshold = new Date(Date.now() - 10 * 60 * 1000); // 10 minutes
    const staleExecutions = await this.executionRepository.find({
      where: {
        status: In([AgentExecutionStatus.RUNNING, AgentExecutionStatus.PENDING]),
        started_at: LessThan(staleThreshold),
      },
    });

    for (const execution of staleExecutions) {
      execution.status = AgentExecutionStatus.FAILED;
      execution.error = 'Execution timed out - marked stale by cleanup job';
      execution.completed_at = new Date();
      await this.executionRepository.save(execution);
      this.logger.warn(`Marked stale execution as failed: ${execution.id}`);
    }
  }

  @Cron(CronExpression.EVERY_HOUR)
  async optimizeAgentPerformance() {
    // Analyze agent performance and suggest optimizations
    this.logger.log('Running agent performance optimization');
  }

  // Public API methods
  async getAgentStatus(agentId: string): Promise<any> {
    const agent = await this.agentRepository.findOne({ where: { id: agentId } });
    if (!agent) return null;

    const recentExecutions = await this.executionRepository.find({
      where: { agent_id: agentId },
      order: { started_at: 'DESC' },
      take: 10,
    });

    return {
      agent: { id: agent.id, name: agent.name, type: agent.type, status: agent.status },
      recentExecutions: recentExecutions.map(e => ({
        id: e.id,
        status: e.status,
        startedAt: e.started_at,
        completedAt: e.completed_at,
        durationMs: e.duration_ms,
        success: e.status === AgentExecutionStatus.COMPLETED,
      })),
      activeExecutions: Array.from(this.activeExecutions.entries())
        .filter(([_, ctx]) => ctx.agentId === agentId)
        .length,
      config: this.agentConfigs.get(agentId),
    };
  }

  async pauseAgent(agentId: string): Promise<void> {
    await this.agentRepository.update(agentId, { status: AgentStatus.PAUSED });
    this.agentConfigs.delete(agentId);
  }

  async resumeAgent(agentId: string): Promise<void> {
    await this.agentRepository.update(agentId, { status: AgentStatus.ACTIVE });
    const agent = await this.agentRepository.findOne({ where: { id: agentId } });
    if (agent) this.agentConfigs.set(agentId, this.buildAgentConfig(agent));
  }

  async updateAgentConfig(agentId: string, config: Partial<AutonomousAgentConfig>): Promise<void> {
    const agent = await this.agentRepository.findOne({ where: { id: agentId } });
    if (!agent) throw new Error(`Agent ${agentId} not found`);
    const current = this.agentConfigs.get(agentId) || this.buildAgentConfig(agent);
    const nextConfig = { ...current, ...config };
    this.agentConfigs.set(agentId, nextConfig);
    await this.agentRepository.update(agentId, {
      configuration: {
        ...(agent.configuration || {}),
        autonomousAgent: nextConfig as any,
        toolConfig: { ...(agent.configuration?.toolConfig || {}), guardrails: nextConfig.guardrails },
      } as any,
    });
  }
}
