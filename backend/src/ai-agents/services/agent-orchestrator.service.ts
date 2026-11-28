import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AiAgentEntity, AgentType, AgentStatus, AgentAutonomyLevel } from '../entities/ai-agent.entity';
import { AgentExecutionEntity, ExecutionStatus, ExecutionTrigger } from '../entities/agent-execution.entity';
import { AgentToolEntity, ToolCategory, ToolRiskLevel } from '../entities/agent-tool.entity';
import { AgentWorkflowEntity, WorkflowStatus, WorkflowNodeType } from '../entities/agent-workflow.entity';
import { MemoryImportance, MemoryType } from '../entities/agent-memory.entity';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ToolRegistryService } from './tool-registry.service';
import { DecisionEngineService } from './decision-engine.service';
import { MemoryService } from './memory.service';

interface ExecutionContext {
  organizationId: string;
  userId?: string;
  variables: Record<string, any>;
  secrets: Record<string, string>;
}

@Injectable()
export class AgentOrchestratorService {
  private readonly logger = new Logger(AgentOrchestratorService.name);
  private activeExecutions = new Map<string, AgentExecutionEntity>();

  constructor(
    @InjectRepository(AiAgentEntity)
    private readonly agentRepo: Repository<AiAgentEntity>,
    @InjectRepository(AgentExecutionEntity)
    private readonly executionRepo: Repository<AgentExecutionEntity>,
    @InjectRepository(AgentToolEntity)
    private readonly toolRepo: Repository<AgentToolEntity>,
    @InjectRepository(AgentWorkflowEntity)
    private readonly workflowRepo: Repository<AgentWorkflowEntity>,
    private readonly eventEmitter: EventEmitter2,
    private readonly toolRegistry: ToolRegistryService,
    private readonly decisionEngine: DecisionEngineService,
    private readonly memoryService: MemoryService,
  ) {}

  async createAgent(data: Partial<AiAgentEntity>): Promise<AiAgentEntity> {
    const agent = this.agentRepo.create({
      ...data,
      status: AgentStatus.INACTIVE,
      performance_metrics: {
        total_executions: 0,
        successful_executions: 0,
        failed_executions: 0,
        avg_execution_time_ms: 0,
        last_execution_at: null,
        success_rate: 0,
      },
    });
    return this.agentRepo.save(agent);
  }

  async getAgent(id: string): Promise<AiAgentEntity | null> {
    return this.agentRepo.findOne({
      where: { id },
      relations: ['executions'],
    });
  }

  async getAgents(organizationId: string, filters?: { type?: AgentType; status?: AgentStatus }): Promise<AiAgentEntity[]> {
    const query = this.agentRepo.createQueryBuilder('a')
      .where('a.organization_id = :orgId', { orgId: organizationId });

    if (filters?.type) {
      query.andWhere('a.type = :type', { type: filters.type });
    }
    if (filters?.status) {
      query.andWhere('a.status = :status', { status: filters.status });
    }

    return query.orderBy('a.created_at', 'DESC').getMany();
  }

  async updateAgent(id: string, data: Partial<AiAgentEntity>): Promise<AiAgentEntity> {
    const agent = await this.getAgent(id);
    if (!agent) throw new Error(`Agent ${id} not found`);

    Object.assign(agent, data);
    return this.agentRepo.save(agent);
  }

  async activateAgent(id: string): Promise<AiAgentEntity> {
    const agent = await this.getAgent(id);
    if (!agent) throw new Error(`Agent ${id} not found`);

    // Validate configuration
    await this.validateAgentConfiguration(agent);

    agent.status = AgentStatus.ACTIVE;
    return this.agentRepo.save(agent);
  }

  async deactivateAgent(id: string): Promise<AiAgentEntity> {
    const agent = await this.getAgent(id);
    if (!agent) throw new Error(`Agent ${id} not found`);

    agent.status = AgentStatus.INACTIVE;
    return this.agentRepo.save(agent);
  }

  async executeAgent(
    agentId: string,
    input: Record<string, any>,
    context: ExecutionContext,
    trigger: ExecutionTrigger = ExecutionTrigger.MANUAL,
    triggerReference?: string
  ): Promise<AgentExecutionEntity> {
    const agent = await this.getAgent(agentId);
    if (!agent) throw new Error(`Agent ${agentId} not found`);

    if (agent.status !== AgentStatus.ACTIVE) {
      throw new Error(`Agent ${agentId} is not active`);
    }

    // Create execution record
    const execution = this.executionRepo.create({
      agent_id: agentId,
      organization_id: context.organizationId,
      user_id: context.userId,
      trigger,
      trigger_reference: triggerReference,
      input,
      context: context.variables,
      status: ExecutionStatus.RUNNING,
      started_at: new Date(),
    });

    const savedExecution = await this.executionRepo.save(execution);
    this.activeExecutions.set(savedExecution.id, savedExecution);

    // Emit start event
    this.eventEmitter.emit('ai-agent.execution.started', {
      executionId: savedExecution.id,
      agentId,
      organizationId: context.organizationId,
    });

    // Execute asynchronously
    this.runExecution(savedExecution.id, agent, context).catch(error => {
      this.logger.error(`Execution ${savedExecution.id} failed: ${error.message}`);
    });

    return savedExecution;
  }

  private async runExecution(
    executionId: string,
    agent: AiAgentEntity,
    context: ExecutionContext
  ): Promise<void> {
    const startTime = Date.now();
    let execution = await this.executionRepo.findOne({ where: { id: executionId } });
    if (!execution) return;

    try {
      // Load relevant memories
      const memories = await this.memoryService.retrieveMemories(agent.id, context.organizationId, {
        limit: 50,
        types: [MemoryType.SEMANTIC, MemoryType.EPISODIC, MemoryType.PROCEDURAL],
      });

      // Build execution context with memories
      const execContext = {
        ...context.variables,
        memories: memories.map(m => ({ key: m.key, content: m.content, type: m.type })),
      };

      // Execute based on agent type and configuration
      const result = await this.executeAgentLogic(agent, execution.input, execContext, execution);

      // Update execution with result
      execution.output = result.output;
      execution.steps = result.steps;
      execution.decisions = result.decisions;
      execution.status = ExecutionStatus.COMPLETED;
      execution.completed_at = new Date();
      execution.execution_time_ms = Date.now() - startTime;
      execution.tokens_used = result.tokensUsed || 0;
      execution.cost_usd = result.costUsd || 0;

      // Store new memories from execution
      if (result.memories) {
        const memoryTypes = new Set<string>(Object.values(MemoryType));
        const normalizedMemories = result.memories.map((memory) => ({
          ...memory,
          type: memoryTypes.has(memory.type) ? memory.type as MemoryType : MemoryType.EPISODIC,
          importance: Math.min(4, Math.max(1, memory.importance)) as MemoryImportance,
        }));
        await this.memoryService.storeMemories(agent.id, context.organizationId, normalizedMemories);
      }

      // Update agent metrics
      await this.updateAgentMetrics(agent.id, true, execution.execution_time_ms);

    } catch (error) {
      execution.status = ExecutionStatus.FAILED;
      execution.error_message = error.message;
      execution.error_stack = error.stack;
      execution.completed_at = new Date();
      execution.execution_time_ms = Date.now() - startTime;

      await this.updateAgentMetrics(agent.id, false, execution.execution_time_ms);

      this.logger.error(`Agent execution ${executionId} failed: ${error.message}`);
    } finally {
      await this.executionRepo.save(execution);
      this.activeExecutions.delete(executionId);

      this.eventEmitter.emit('ai-agent.execution.completed', {
        executionId,
        agentId: agent.id,
        organizationId: context.organizationId,
        status: execution.status,
        executionTimeMs: execution.execution_time_ms,
      });
    }
  }

  private async executeAgentLogic(
    agent: AiAgentEntity,
    input: Record<string, any>,
    context: Record<string, any>,
    execution: AgentExecutionEntity
  ): Promise<{
    output: Record<string, any>;
    steps: AgentExecutionEntity['steps'];
    decisions: AgentExecutionEntity['decisions'];
    memories?: Array<{ key: string; content: string; type: string; importance: number }>;
    tokensUsed?: number;
    costUsd?: number;
  }> {
    const steps: AgentExecutionEntity['steps'] = [];
    const decisions: AgentExecutionEntity['decisions'] = [];
    let stepNumber = 0;
    let tokensUsed = 0;
    let costUsd = 0;

    // This is a simplified execution - real implementation would use LLM
    // For now, we simulate based on agent type

    switch (agent.type) {
      case AgentType.PROCUREMENT_ASSISTANT:
        return this.executeProcurementAssistant(agent, input, context, steps, decisions);
      case AgentType.SUPPLIER_MATCHER:
        return this.executeSupplierMatcher(agent, input, context, steps, decisions);
      case AgentType.RISK_ANALYZER:
        return this.executeRiskAnalyzer(agent, input, context, steps, decisions);
      case AgentType.NEGOTIATION_AGENT:
        return this.executeNegotiationAgent(agent, input, context, steps, decisions);
      case AgentType.INVENTORY_OPTIMIZER:
        return this.executeInventoryOptimizer(agent, input, context, steps, decisions);
      case AgentType.DEMAND_FORECASTER:
        return this.executeDemandForecaster(agent, input, context, steps, decisions);
      default:
        return this.executeGenericAgent(agent, input, context, steps, decisions);
    }
  }

  private async executeProcurementAssistant(
    agent: AiAgentEntity,
    input: Record<string, any>,
    context: Record<string, any>,
    steps: AgentExecutionEntity['steps'],
    decisions: AgentExecutionEntity['decisions']
  ) {
    // Simulate procurement assistant logic
    const { action, parameters } = input;

    switch (action) {
      case 'create_purchase_order':
        return this.executeTool(agent, 'create_purchase_order', parameters, steps, decisions);
      case 'find_suppliers':
        return this.executeTool(agent, 'search_suppliers', parameters, steps, decisions);
      case 'compare_quotes':
        return this.executeTool(agent, 'compare_quotes', parameters, steps, decisions);
      default:
        return {
          output: { error: `Unknown action: ${action}` },
          steps,
          decisions,
        };
    }
  }

  private async executeSupplierMatcher(
    agent: AiAgentEntity,
    input: Record<string, any>,
    context: Record<string, any>,
    steps: AgentExecutionEntity['steps'],
    decisions: AgentExecutionEntity['decisions']
  ) {
    // Simulate supplier matching
    return this.executeTool(agent, 'match_suppliers', input, steps, decisions);
  }

  private async executeRiskAnalyzer(
    agent: AiAgentEntity,
    input: Record<string, any>,
    context: Record<string, any>,
    steps: AgentExecutionEntity['steps'],
    decisions: AgentExecutionEntity['decisions']
  ) {
    return this.executeTool(agent, 'analyze_risk', input, steps, decisions);
  }

  private async executeNegotiationAgent(
    agent: AiAgentEntity,
    input: Record<string, any>,
    context: Record<string, any>,
    steps: AgentExecutionEntity['steps'],
    decisions: AgentExecutionEntity['decisions']
  ) {
    return this.executeTool(agent, 'negotiate_terms', input, steps, decisions);
  }

  private async executeInventoryOptimizer(
    agent: AiAgentEntity,
    input: Record<string, any>,
    context: Record<string, any>,
    steps: AgentExecutionEntity['steps'],
    decisions: AgentExecutionEntity['decisions']
  ) {
    return this.executeTool(agent, 'optimize_inventory', input, steps, decisions);
  }

  private async executeDemandForecaster(
    agent: AiAgentEntity,
    input: Record<string, any>,
    context: Record<string, any>,
    steps: AgentExecutionEntity['steps'],
    decisions: AgentExecutionEntity['decisions']
  ) {
    return this.executeTool(agent, 'forecast_demand', input, steps, decisions);
  }

  private async executeGenericAgent(
    agent: AiAgentEntity,
    input: Record<string, any>,
    context: Record<string, any>,
    steps: AgentExecutionEntity['steps'],
    decisions: AgentExecutionEntity['decisions']
  ) {
    // Generic tool execution based on configuration
    const allowedTools = agent.configuration.guardrails?.allowed_tools || [];
    const toolName = input.tool || allowedTools[0];

    if (toolName) {
      return this.executeTool(agent, toolName, input.parameters || {}, steps, decisions);
    }

    return {
      output: { message: 'No tool specified for generic agent' },
      steps,
      decisions,
    };
  }

  private async executeTool(
    agent: AiAgentEntity,
    toolName: string,
    parameters: Record<string, any>,
    steps: AgentExecutionEntity['steps'],
    decisions: AgentExecutionEntity['decisions']
  ) {
    const stepNumber = steps.length + 1;
    const stepStart = Date.now();

    const step: any = {
      step: stepNumber,
      tool: toolName,
      action: 'execute',
      input: parameters,
      output: {},
      status: 'running' as const,
      started_at: new Date(stepStart),
      completed_at: null,
      requires_approval: false,
    };

    steps.push(step);

    try {
      // Check if tool requires approval
      const tool = await this.toolRegistry.getTool(toolName);
      if (tool?.requires_approval && agent.autonomy_level !== AgentAutonomyLevel.AUTONOMOUS) {
        step.requires_approval = true;
        step.status = 'pending';
        // In real implementation, wait for approval
        // For now, auto-approve for demo
        step.requires_approval = false;
      }

      // Execute tool via registry
      const result = await this.toolRegistry.executeTool(toolName, parameters, {
        organizationId: '', // Would be passed from context
        userId: '',
      });

      step.output = result;
      step.status = 'completed';
      step.completed_at = new Date();

      return {
        output: { [toolName]: result },
        steps,
        decisions,
      };
    } catch (error) {
      step.status = 'failed';
      step.error = error.message;
      step.completed_at = new Date();
      throw error;
    }
  }

  private async validateAgentConfiguration(agent: AiAgentEntity): Promise<void> {
    // Validate guardrails
    const guardrails = agent.configuration.guardrails;
    if (guardrails) {
      if (guardrails.max_actions_per_execution && guardrails.max_actions_per_execution > 100) {
        throw new Error('max_actions_per_execution cannot exceed 100');
      }
    }

    // Validate tools exist
    if (guardrails?.allowed_tools) {
      for (const toolName of guardrails.allowed_tools) {
        const tool = await this.toolRegistry.getTool(toolName);
        if (!tool) {
          throw new Error(`Tool ${toolName} not found in registry`);
        }
      }
    }
  }

  private async updateAgentMetrics(agentId: string, success: boolean, executionTimeMs: number): Promise<void> {
    const agent = await this.agentRepo.findOne({ where: { id: agentId } });
    if (!agent) return;

    const metrics = agent.performance_metrics || {
      total_executions: 0,
      successful_executions: 0,
      failed_executions: 0,
      avg_execution_time_ms: 0,
      last_execution_at: null,
      success_rate: 0,
    };

    metrics.total_executions++;
    if (success) {
      metrics.successful_executions++;
    } else {
      metrics.failed_executions++;
    }
    metrics.avg_execution_time_ms =
      (metrics.avg_execution_time_ms * (metrics.total_executions - 1) + executionTimeMs) / metrics.total_executions;
    metrics.last_execution_at = new Date();
    metrics.success_rate = metrics.successful_executions / metrics.total_executions;

    agent.performance_metrics = metrics;
    await this.agentRepo.save(agent);
  }

  async getExecution(executionId: string): Promise<AgentExecutionEntity | null> {
    return this.executionRepo.findOne({
      where: { id: executionId },
      relations: ['agent'],
    });
  }

  async getExecutions(organizationId: string, filters?: {
    agentId?: string;
    status?: ExecutionStatus;
    trigger?: ExecutionTrigger;
    limit?: number;
  }): Promise<AgentExecutionEntity[]> {
    const query = this.executionRepo.createQueryBuilder('e')
      .where('e.organization_id = :orgId', { orgId: organizationId })
      .leftJoinAndSelect('e.agent', 'a')
      .orderBy('e.created_at', 'DESC');

    if (filters?.agentId) {
      query.andWhere('e.agent_id = :agentId', { agentId: filters.agentId });
    }
    if (filters?.status) {
      query.andWhere('e.status = :status', { status: filters.status });
    }
    if (filters?.trigger) {
      query.andWhere('e.trigger = :trigger', { trigger: filters.trigger });
    }
    if (filters?.limit) {
      query.take(filters.limit);
    }

    return query.getMany();
  }

  async cancelExecution(executionId: string): Promise<void> {
    const execution = await this.getExecution(executionId);
    if (!execution) throw new Error(`Execution ${executionId} not found`);

    if (execution.status === ExecutionStatus.RUNNING || execution.status === ExecutionStatus.PENDING) {
      execution.status = ExecutionStatus.CANCELLED;
      execution.completed_at = new Date();
      await this.executionRepo.save(execution);
      this.activeExecutions.delete(executionId);
    }
  }

  async retryExecution(executionId: string): Promise<AgentExecutionEntity> {
    const execution = await this.getExecution(executionId);
    if (!execution) throw new Error(`Execution ${executionId} not found`);

    const agent = await this.getAgent(execution.agent_id);
    if (!agent) throw new Error(`Agent ${execution.agent_id} not found`);

    return this.executeAgent(
      agent.id,
      execution.input,
      {
        organizationId: execution.organization_id,
        userId: execution.user_id || undefined,
        variables: execution.context || {},
        secrets: {},
      },
      ExecutionTrigger.MANUAL,
      executionId
    );
  }
}
