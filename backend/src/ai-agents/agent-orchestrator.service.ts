import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { Agent } from './entities/agent.entity';
import { AgentExecution, AgentExecutionStatus, ExecutionTrigger } from './entities/agent-execution.entity';
import { AgentStep, StepStatus, StepType } from './entities/agent-step.entity';
import { AgentWorkflow, WorkflowStatus, WorkflowTrigger } from './entities/agent-workflow.entity';
import { AgentWorkflowStep, WorkflowStepStatus, StepExecutionMode } from './entities/agent-workflow-step.entity';
import { AgentTool, ToolCategory, ToolStatus } from './entities/agent-tool.entity';
import { AgentMemory, MemoryType, MemoryScope } from './entities/agent-memory.entity';
import { AgentMessage, MessageType, MessagePriority } from './entities/agent-message.entity';
import { AgentCommunicationService } from './agent-communication.service';
import { AgentToolsService } from './agent-tools.service';
import { AgentMemoryService } from './agent-memory.service';
import { AgentMonitoringService } from './agent-monitoring.service';

export interface ExecutionContext {
  executionId: string;
  agentId: string;
  input: Record<string, any>;
  parameters: Record<string, any>;
  context: Record<string, any>;
  triggeredBy: string;
  trigger: ExecutionTrigger;
}

export interface ExecutionResult {
  output: Record<string, any>;
  steps: ExecutionStep[];
  metrics: ExecutionMetrics;
  resourceUsage: ResourceUsage;
  costAnalysis: CostAnalysis;
}

export interface ExecutionStep {
  stepId: string;
  stepName: string;
  type: StepType;
  status: StepStatus;
  startedAt: Date;
  completedAt?: Date;
  durationMs?: number;
  retryCount: number;
  input?: Record<string, any>;
  output?: Record<string, any>;
  error?: string;
  toolUsed?: string;
  toolInput?: Record<string, any>;
  toolOutput?: Record<string, any>;
  tokensUsed?: number;
  cost?: number;
}

export interface ExecutionMetrics {
  totalSteps: number;
  completedSteps: number;
  failedSteps: number;
  skippedSteps: number;
  totalTokens: number;
  totalCost: number;
  avgStepDurationMs: number;
  maxStepDurationMs: number;
  tokensPerSecond: number;
  stepsPerSecond: number;
  successRate: number;
  tokenEfficiency: number;
}

export interface ResourceUsage {
  cpuSeconds: number;
  memoryBytes: number;
  gpuSeconds: number;
  networkBytesIn: number;
  networkBytesOut: number;
  diskBytesRead: number;
  diskBytesWritten: number;
  peakMemoryBytes: number;
  avgCpuPercent: number;
}

export interface CostAnalysis {
  computeCost: number;
  tokenCost: number;
  storageCost: number;
  networkCost: number;
  totalCost: number;
  currency: string;
  breakdown: CostBreakdown[];
}

export interface CostBreakdown {
  resource: string;
  quantity: number;
  unit: string;
  unitCost: number;
  totalCost: number;
}

@Injectable()
export class AgentOrchestratorService {
  private readonly logger = new Logger(AgentOrchestratorService.name);
  private activeExecutions: Map<string, any> = new Map();
  private workflowStates: Map<string, any> = new Map();

  constructor(
    @InjectRepository(AgentExecution)
    private readonly executionRepository: Repository<AgentExecution>,
    @InjectRepository(AgentStep)
    private readonly stepRepository: Repository<AgentStep>,
    @InjectRepository(AgentWorkflow)
    private readonly workflowRepository: Repository<AgentWorkflow>,
    @InjectRepository(AgentWorkflowStep)
    private readonly workflowStepRepository: Repository<AgentWorkflowStep>,
    @InjectRepository(Agent)
    private readonly agentRepository: Repository<Agent>,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    private readonly communication: AgentCommunicationService,
    private readonly toolsService: AgentToolsService,
    private readonly memoryService: AgentMemoryService,
    private readonly monitoring: AgentMonitoringService,
  ) {}

  async deployAgent(agent: any): Promise<void> {
    this.logger.log(`Deploying agent: ${agent.name} (${agent.id})`);
    // Deployment logic would go here
  }

  async undeployAgent(agent: any): Promise<void> {
    this.logger.log(`Undeploying agent: ${agent.name} (${agent.id})`);
    // Undeployment logic would go here
  }

  async execute(execution: any): Promise<ExecutionResult> {
    const startTime = Date.now();
    const executionId = execution.id;

    this.activeExecutions.set(executionId, { startTime, status: 'running' });

    try {
      // Get agent configuration
      const agent = await this.agentRepository.findOne({ where: { id: execution.agentId } });
      if (!agent) throw new Error('Agent not found');

      // Initialize execution context
      const ctx: ExecutionContext = {
        executionId,
        agentId: execution.agentId,
        input: execution.input,
        parameters: execution.parameters,
        context: execution.context,
        triggeredBy: execution.triggeredBy,
        trigger: execution.trigger,
      };

      // Create execution plan
      const plan = await this.createExecutionPlan(agent, ctx);

      // Execute plan
      const result = await this.executePlan(agent, ctx, plan);

      // Record metrics
      const durationMs = Date.now() - startTime;
      result.metrics = this.calculateMetrics(result.steps, startTime);
      result.resourceUsage = await this.getResourceUsage(executionId);
      result.costAnalysis = await this.calculateCostAnalysis(executionId);

      return result;
    } catch (error) {
      this.logger.error(`Execution ${executionId} failed: ${error.message}`);
      throw error;
    } finally {
      this.activeExecutions.delete(executionId);
    }
  }

  private async createExecutionPlan(agent: any, ctx: ExecutionContext): Promise<any> {
    // This would use the agent's planning capabilities
    // For now, return a basic plan structure
    return {
      steps: [],
      estimatedDuration: 0,
      estimatedCost: 0,
    };
  }

  private async executePlan(agent: any, ctx: ExecutionContext, plan: any): Promise<ExecutionResult> {
    const steps: ExecutionStep[] = [];
    let stepIndex = 0;

    // Execute each step in the plan
    for (const stepDef of plan.steps || []) {
      stepIndex++;
      const step = await this.executeStep(agent, ctx, stepDef, stepIndex);
      steps.push(step);

      if (step.status === StepStatus.FAILED) {
        // Check if we should continue or abort
        const shouldContinue = await this.shouldContinueOnFailure(agent, ctx, step);
        if (!shouldContinue) {
          throw new Error(`Step ${step.stepName} failed: ${step.error}`);
        }
      }
    }

    return {
      output: {},
      steps,
      metrics: {} as ExecutionMetrics,
      resourceUsage: {} as ResourceUsage,
      costAnalysis: {} as CostAnalysis,
    };
  }

  private async executeStep(agent: any, ctx: ExecutionContext, stepDef: any, stepIndex: number): Promise<ExecutionStep> {
    const stepId = `step-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    const startTime = Date.now();

    const step: ExecutionStep = {
      stepId,
      stepName: stepDef.name || `Step ${stepIndex}`,
      type: stepDef.type || StepType.CUSTOM,
      status: StepStatus.RUNNING,
      startedAt: new Date(startTime),
      retryCount: 0,
    };

    try {
      // Save step to database
      const stepEntity = this.stepRepository.create({
        id: randomUUID(),
        executionId: ctx.executionId,
        stepId,
        name: step.stepName,
        type: step.type,
        status: StepStatus.RUNNING,
        sequence: stepIndex,
        input: stepDef.input,
        startedAt: new Date(),
      });
      await this.stepRepository.save(stepEntity);

      // Execute based on step type
      let output: any;
      let toolUsed: string | undefined;
      let toolInput: any;
      let toolOutput: any;
      let tokensUsed = 0;
      let cost = 0;

      switch (step.type) {
        case StepType.TOOL_USE:
          const toolResult = await this.executeToolStep(stepDef, ctx);
          output = toolResult.output;
          toolUsed = toolResult.toolUsed;
          toolInput = toolResult.toolInput;
          toolOutput = toolResult.toolOutput;
          tokensUsed = toolResult.tokensUsed || 0;
          cost = toolResult.cost || 0;
          break;

        case StepType.THINKING:
          const llmResult = await this.executeLLMCall(stepDef, ctx);
          output = llmResult.output;
          tokensUsed = llmResult.tokensUsed || 0;
          cost = llmResult.cost || 0;
          break;

        case StepType.MEMORY_READ:
          output = await this.memoryService.retrieve({
            agentId: ctx.agentId,
            query: stepDef.input.query,
            type: stepDef.input.memoryType,
            limit: stepDef.input.limit,
          });
          break;

        case StepType.MEMORY_WRITE:
          await this.memoryService.store({
            agentId: ctx.agentId,
            type: stepDef.input.memoryType || MemoryType.SHORT_TERM,
            scope: MemoryScope.EXECUTION,
            key: stepDef.input.key,
            value: stepDef.input.value,
            importance: stepDef.input.importance,
          });
          output = { success: true };
          break;

        case StepType.COMMUNICATION:
          await this.communication.sendMessage({
            fromAgentId: ctx.agentId,
            toAgentId: stepDef.input.toAgentId,
            type: stepDef.input.messageType || MessageType.REQUEST,
            payload: stepDef.input.payload,
            conversationId: stepDef.input.conversationId,
          });
          output = { sent: true };
          break;

        case StepType.AGENT_DELEGATION:
          const delegatedResult = await this.delegateToAgent(stepDef, ctx);
          output = delegatedResult;
          break;

        default:
          // Custom step execution
          output = await this.executeCustomStep(stepDef, ctx);
      }

      step.status = StepStatus.COMPLETED;
      step.output = output;
      step.completedAt = new Date();
      step.durationMs = Date.now() - startTime;
      step.toolUsed = toolUsed;
      step.toolInput = toolInput;
      step.toolOutput = toolOutput;
      step.tokensUsed = tokensUsed;
      step.cost = cost;

      // Update step in database
      await this.stepRepository.update(
        { executionId: ctx.executionId, stepId },
        {
          status: StepStatus.COMPLETED,
          output,
          completedAt: new Date(),
          durationMs: step.durationMs.toString(),
          tokensUsed: { totalTokens: tokensUsed } as any,
          cost: { totalCost: cost } as any,
        }
      );

      return step;
    } catch (error) {
      step.status = StepStatus.FAILED;
      step.error = error.message;
      step.completedAt = new Date();
      step.durationMs = Date.now() - startTime;

      // Update step in database
      await this.stepRepository.update(
        { executionId: ctx.executionId, stepId },
        {
          status: StepStatus.FAILED,
          error: error.message,
          completedAt: new Date(),
          durationMs: step.durationMs.toString(),
        }
      );

      throw error;
    }
  }

  private async executeToolStep(stepDef: any, ctx: ExecutionContext): Promise<any> {
    const toolConfig = stepDef.toolConfig;
    const toolInput = stepDef.input || {};

    const result = await this.toolsService.executeTool({
      toolId: toolConfig.id,
      input: toolInput,
      context: ctx.context,
      timeout: toolConfig.timeout,
    });

    return {
      output: result,
      toolUsed: toolConfig.name,
      toolInput,
      toolOutput: result,
      tokensUsed: 0,
      cost: 0,
    };
  }

  private async executeLLMCall(stepDef: any, ctx: ExecutionContext): Promise<any> {
    // This would call the LLM service
    // For now, return a mock result
    return {
      output: { response: 'LLM response placeholder' },
      tokensUsed: 100,
      cost: 0.001,
    };
  }

  private async executeCustomStep(stepDef: any, ctx: ExecutionContext): Promise<any> {
    // Custom step execution logic
    return { result: 'Custom step executed' };
  }

  private async delegateToAgent(stepDef: any, ctx: ExecutionContext): Promise<any> {
    const targetAgentId = stepDef.input.targetAgentId;
    const task = stepDef.input.task;

    // Send delegation message
    await this.communication.sendMessage({
      fromAgentId: ctx.agentId,
      toAgentId: targetAgentId,
      type: MessageType.REQUEST,
      payload: { task, context: ctx.context },
      conversationId: `delegation-${ctx.executionId}`,
      requiresAck: true,
    });

    // Wait for response (with timeout)
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error('Delegation timeout'));
      }, 60000);

      // In real implementation, would wait for response message
      // For now, return mock result
      clearTimeout(timeout);
      resolve({ delegated: true, result: 'Task completed by delegate' });
    });
  }

  private async shouldContinueOnFailure(agent: any, ctx: ExecutionContext, step: ExecutionStep): Promise<boolean> {
    // Check agent's failure handling configuration
    const failureConfig = agent.executionConfig?.onFailure;
    if (!failureConfig) return false;

    if (failureConfig.continueOnFailure) return true;
    if (failureConfig.continueOnSpecificErrors?.includes(step.error)) return true;

    return false;
  }

  private calculateMetrics(steps: ExecutionStep[], startTime: number): ExecutionMetrics {
    const totalSteps = steps.length;
    const completedSteps = steps.filter(s => s.status === StepStatus.COMPLETED).length;
    const failedSteps = steps.filter(s => s.status === StepStatus.FAILED).length;
    const skippedSteps = steps.filter(s => s.status === StepStatus.SKIPPED).length;
    const totalTokens = steps.reduce((sum, s) => sum + (s.tokensUsed || 0), 0);
    const totalCost = steps.reduce((sum, s) => sum + (s.cost || 0), 0);
    const durations = steps.filter(s => s.durationMs).map(s => s.durationMs!);
    const avgStepDurationMs = durations.length > 0 ? durations.reduce((a, b) => a + b, 0) / durations.length : 0;
    const maxStepDurationMs = durations.length > 0 ? Math.max(...durations) : 0;
    const totalDuration = Date.now() - startTime;
    const tokensPerSecond = totalTokens / (totalDuration / 1000);
    const stepsPerSecond = totalSteps / (totalDuration / 1000);
    const successRate = totalSteps > 0 ? completedSteps / totalSteps : 0;
    const tokenEfficiency = totalCost > 0 ? totalTokens / totalCost : 0;

    return {
      totalSteps,
      completedSteps,
      failedSteps,
      skippedSteps,
      totalTokens,
      totalCost,
      avgStepDurationMs,
      maxStepDurationMs,
      tokensPerSecond,
      stepsPerSecond,
      successRate,
      tokenEfficiency,
    };
  }

  private async getResourceUsage(executionId: string): Promise<ResourceUsage> {
    // This would collect actual resource usage from monitoring
    return {
      cpuSeconds: 0,
      memoryBytes: 0,
      gpuSeconds: 0,
      networkBytesIn: 0,
      networkBytesOut: 0,
      diskBytesRead: 0,
      diskBytesWritten: 0,
      peakMemoryBytes: 0,
      avgCpuPercent: 0,
    };
  }

  private async calculateCostAnalysis(executionId: string): Promise<CostAnalysis> {
    // This would calculate actual costs from resource usage
    return {
      computeCost: 0,
      tokenCost: 0,
      storageCost: 0,
      networkCost: 0,
      totalCost: 0,
      currency: 'USD',
      breakdown: [],
    };
  }

  // ============ WORKFLOW ORCHESTRATION ============

  async createWorkflow(data: {
    organizationId: string;
    name: string;
    description?: string;
    trigger: WorkflowTrigger;
    triggerConfig?: any;
    dag: any;
    parameters?: any[];
    coordinatorAgentId?: string;
    resources?: any;
    notifications?: any;
    retryPolicy?: any;
    timeoutConfig?: any;
    compensation?: any;
    metadata?: Record<string, any>;
  }): Promise<any> {
    const workflow = this.workflowRepository.create({
      id: randomUUID(),
      organizationId: data.organizationId,
      name: data.name,
      description: data.description,
      trigger: data.trigger,
      triggerConfig: data.triggerConfig,
      dag: data.dag,
      parameters: data.parameters,
      coordinatorAgentId: data.coordinatorAgentId,
      resources: data.resources,
      notifications: data.notifications,
      retryPolicy: data.retryPolicy,
      timeoutConfig: data.timeoutConfig,
      compensation: data.compensation,
      metadata: data.metadata,
      status: WorkflowStatus.DRAFT,
    });

    return this.workflowRepository.save(workflow);
  }

  async executeWorkflow(data: {
    workflowId: string;
    parameters?: Record<string, any>;
    triggeredBy: string;
    trigger?: WorkflowTrigger;
  }): Promise<any> {
    const workflow = await this.workflowRepository.findOne({ where: { id: data.workflowId } });
    if (!workflow) throw new Error('Workflow not found');

    // Create workflow execution
    const execution = this.workflowRepository.create({
      // ... workflow execution entity
    });

    // Execute workflow DAG
    return this.executeWorkflowDAG(workflow, data);
  }

  private async executeWorkflowDAG(workflow: any, data: any): Promise<any> {
    // Execute workflow DAG with topological ordering
    const dag = workflow.dag;
    const executionOrder = this.topologicalSort(dag.nodes, dag.edges);

    const results: Record<string, any> = {};

    for (const nodeId of executionOrder) {
      const node = dag.nodes.find(n => n.id === nodeId);
      if (!node) continue;

      const stepResult = await this.executeWorkflowStep(workflow, node, results);
      results[nodeId] = stepResult;
    }

    return { results };
  }

  private topologicalSort(nodes: any[], edges: any[]): string[] {
    // Kahn's algorithm for topological sorting
    const inDegree = new Map<string, number>();
    const adjList = new Map<string, string[]>();

    nodes.forEach(node => {
      inDegree.set(node.id, 0);
      adjList.set(node.id, []);
    });

    edges.forEach(edge => {
      adjList.get(edge.source)?.push(edge.target);
      inDegree.set(edge.target, (inDegree.get(edge.target) || 0) + 1);
    });

    const queue: string[] = [];
    inDegree.forEach((degree, node) => {
      if (degree === 0) queue.push(node);
    });

    const result: string[] = [];
    while (queue.length > 0) {
      const node = queue.shift()!;
      result.push(node);

      adjList.get(node)?.forEach(neighbor => {
        const newDegree = (inDegree.get(neighbor) || 0) - 1;
        inDegree.set(neighbor, newDegree);
        if (newDegree === 0) queue.push(neighbor);
      });
    }

    if (result.length !== nodes.length) {
      throw new Error('Workflow DAG has cycles');
    }

    return result;
  }

  private async executeWorkflowStep(workflow: any, node: any, previousResults: Record<string, any>): Promise<any> {
    // Execute a single workflow step
    const step = this.workflowStepRepository.create({
      id: randomUUID(),
      workflowId: workflow.id,
      stepId: node.id,
      name: node.name,
      node: node,
      status: WorkflowStepStatus.RUNNING,
      startedAt: new Date(),
    });

    await this.workflowStepRepository.save(step);

    try {
      // Prepare input from previous results
      const input = this.prepareStepInput(node, previousResults);
      const workflowContext: ExecutionContext = {
        executionId: workflow.id,
        agentId: node.agentId || workflow.coordinatorAgentId || '',
        input,
        parameters: workflow.defaultParameters || {},
        context: { workflowId: workflow.id, previousResults },
        triggeredBy: workflow.metadata?.createdBy || '',
        trigger: ExecutionTrigger.WORKFLOW,
      };

      // Execute based on node type
      let result: any;
      if (node.type === 'agent' && node.agentId) {
        result = await this.delegateToAgent({
          input: { targetAgentId: node.agentId, task: node.component, input },
        }, workflowContext);
      } else {
        result = await this.executeCustomStep(node, workflowContext);
      }

      // Save step result
      await this.workflowStepRepository.update(step.id, {
        status: WorkflowStepStatus.COMPLETED,
        output: result,
        completedAt: new Date(),
      });

      return result;
    } catch (error) {
      await this.workflowStepRepository.update(step.id, {
        status: WorkflowStepStatus.FAILED,
        result: { error: error.message },
      });
      throw error;
    }
  }

  private prepareStepInput(node: any, previousResults: Record<string, any>): Record<string, any> {
    const input: Record<string, any> = {};

    for (const nodeInput of node.inputs) {
      if (nodeInput.source === 'edge' && nodeInput.sourceRef) {
        const [sourceNodeId, outputName] = nodeInput.sourceRef.split('.');
        if (previousResults[sourceNodeId]) {
          input[nodeInput.name] = previousResults[sourceNodeId].output?.[outputName];
        }
      } else if (nodeInput.source === 'parameter') {
        input[nodeInput.name] = nodeInput.default;
      } else if (nodeInput.source === 'constant') {
        input[nodeInput.name] = nodeInput.default;
      }
    }

    return input;
  }

  async getWorkflow(id: string): Promise<any> {
    return this.workflowRepository.findOne({ where: { id } });
  }

  async listWorkflows(organizationId: string, filters?: any): Promise<any[]> {
    const query = this.workflowRepository.createQueryBuilder('w')
      .where('w.organizationId = :organizationId', { organizationId });

    if (filters?.status) query.andWhere('w.status = :status', { status: filters.status });
    if (filters?.trigger) query.andWhere('w.trigger = :trigger', { trigger: filters.trigger });

    query.orderBy('w.createdAt', 'DESC');
    if (filters?.limit) query.limit(filters.limit);
    if (filters?.offset) query.offset(filters.offset);

    return query.getMany();
  }
}
