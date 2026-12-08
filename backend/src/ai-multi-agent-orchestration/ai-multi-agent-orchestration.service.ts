import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  ConflictException,
  Inject,
  forwardRef,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, LessThan, Between, MoreThanOrEqual } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import * as crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';

import {
  AIAgentEntity,
  AgentType,
  AgentStatus,
  AIAgentWorkflowEntity,
  WorkflowStatus,
  AIWorkflowExecutionEntity,
  AIAgentTaskEntity,
  TaskStatus,
  AIAgentCommunicationEntity,
  CommunicationType,
  AIAgentMemoryEntity,
  AIAgentBenchmarkEntity,
  CoordinationPattern,
} from './entities/ai-multi-agent-orchestration.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { AuditService } from '../audit/audit.service';
import { NotificationService } from '../notifications/services/notification.service';
import { ActivityService } from '../activity/activity.service';
import { LLMOrchestrationService } from '../llm-orchestration/llm-orchestration.service';
import { ConfigService } from '@nestjs/config';

interface AgentCapability {
  name: string;
  description: string;
  requiredTools: string[];
  inputSchema: Record<string, any>;
  outputSchema: Record<string, any>;
}

interface ExecutionContext {
  executionId: string;
  workflowId: string;
  organizationId: string;
  globalInput: Record<string, any>;
  stepResults: Record<string, any>;
  agentAssignments: Record<string, string>;
  sharedMemory: Record<string, any>;
}

interface CoordinationResult {
  success: boolean;
  output: Record<string, any>;
  tokensUsed: number;
  costUsd: number;
  durationMs: number;
  nextSteps: string[];
}

@Injectable()
export class AIAgentOrchestrationService {
  private readonly logger = new Logger(AIAgentOrchestrationService.name);
  private runningExecutions = new Map<string, ExecutionContext>();
  private agentInstances = new Map<string, AIAgentEntity>();

  constructor(
    @InjectRepository(AIAgentEntity)
    private readonly agentRepo: Repository<AIAgentEntity>,
    @InjectRepository(AIAgentWorkflowEntity)
    private readonly workflowRepo: Repository<AIAgentWorkflowEntity>,
    @InjectRepository(AIWorkflowExecutionEntity)
    private readonly executionRepo: Repository<AIWorkflowExecutionEntity>,
    @InjectRepository(AIAgentTaskEntity)
    private readonly taskRepo: Repository<AIAgentTaskEntity>,
    @InjectRepository(AIAgentCommunicationEntity)
    private readonly communicationRepo: Repository<AIAgentCommunicationEntity>,
    @InjectRepository(AIAgentMemoryEntity)
    private readonly memoryRepo: Repository<AIAgentMemoryEntity>,
    @InjectRepository(AIAgentBenchmarkEntity)
    private readonly benchmarkRepo: Repository<AIAgentBenchmarkEntity>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly dataSource: DataSource,
    private readonly eventEmitter: EventEmitter2,
    private readonly auditService: AuditService,
    private readonly notificationService: NotificationService,
    private readonly activityService: ActivityService,
    @Inject(forwardRef(() => LLMOrchestrationService))
    private readonly llmOrchestrationService: LLMOrchestrationService,
    private readonly configService: ConfigService,
  ) {}

  // ==================== AGENT MANAGEMENT ====================

  async createAgent(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      description?: string;
      type: AgentType;
      systemPrompt: string;
      capabilities: string[];
      tools: string[];
      llmModelId?: string;
      memoryConfig?: AIAgentEntity['memoryConfig'];
      reasoningConfig?: AIAgentEntity['reasoningConfig'];
      collaborationConfig?: AIAgentEntity['collaborationConfig'];
      configuration?: Record<string, any>;
      isSystem?: boolean;
    },
  ): Promise<AIAgentEntity> {
    const org = await this.orgRepo.findOneByOrFail({ id: organizationId });
    const user = await this.userRepo.findOneByOrFail({ id: userId });

    // Validate LLM model exists if provided
    if (data.llmModelId) {
      // Model validation would happen through LLM orchestration service
    }

    const agent = this.agentRepo.create({
      organizationId,
      name: data.name,
      description: data.description,
      type: data.type,
      systemPrompt: data.systemPrompt,
      capabilities: data.capabilities,
      tools: data.tools,
      llmModelId: data.llmModelId,
      memoryConfig: data.memoryConfig,
      reasoningConfig: data.reasoningConfig,
      collaborationConfig: data.collaborationConfig,
      configuration: data.configuration,
      isSystem: data.isSystem || false,
      createdBy: userId,
    });

    const saved = await this.agentRepo.save(agent);
    this.agentInstances.set(saved.id, saved);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'ai_agent.create',
      entityType: 'ai_agent',
      entityId: saved.id,
      metadata: { name: data.name, type: data.type },
    });

    return saved;
  }

  async getAgent(organizationId: string, agentId: string): Promise<AIAgentEntity> {
    const agent = await this.agentRepo.findOne({
      where: { id: agentId, organizationId },
      relations: ['organization', 'creator'],
    });
    if (!agent) {
      throw new NotFoundException('Agent not found');
    }
    return agent;
  }

  async listAgents(
    organizationId: string,
    filters?: {
      type?: AgentType;
      status?: AgentStatus;
      isActive?: boolean;
      isSystem?: boolean;
    },
  ): Promise<AIAgentEntity[]> {
    const query = this.agentRepo.createQueryBuilder('agent')
      .where('agent.organizationId = :organizationId', { organizationId });

    if (filters?.type) {
      query.andWhere('agent.type = :type', { type: filters.type });
    }
    if (filters?.status) {
      query.andWhere('agent.status = :status', { status: filters.status });
    }
    if (filters?.isActive !== undefined) {
      query.andWhere('agent.isActive = :isActive', { isActive: filters.isActive });
    }
    if (filters?.isSystem !== undefined) {
      query.andWhere('agent.isSystem = :isSystem', { isSystem: filters.isSystem });
    }

    return query.orderBy('agent.createdAt', 'DESC').getMany();
  }

  async updateAgent(
    organizationId: string,
    agentId: string,
    userId: string,
    data: Partial<AIAgentEntity>,
  ): Promise<AIAgentEntity> {
    const agent = await this.getAgent(organizationId, agentId);

    // Prevent modification of system agents by non-admin users
    if (agent.isSystem) {
      const user = await this.userRepo.findOneByOrFail({ id: userId });
      if (!user.role?.includes('admin')) {
        throw new ForbiddenException('Cannot modify system agents');
      }
    }

    Object.assign(agent, data);
    agent.version += 1;
    const saved = await this.agentRepo.save(agent);
    this.agentInstances.set(saved.id, saved);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'ai_agent.update',
      entityType: 'ai_agent',
      entityId: agentId,
      metadata: data,
    });

    return saved;
  }

  async deleteAgent(organizationId: string, agentId: string, userId: string): Promise<void> {
    const agent = await this.getAgent(organizationId, agentId);

    if (agent.isSystem) {
      throw new ForbiddenException('Cannot delete system agents');
    }

    // Check if agent is used in any active workflows
    const workflowsUsingAgent = await this.workflowRepo
      .createQueryBuilder('wf')
      .where('wf.organizationId = :organizationId', { organizationId })
      .andWhere('wf.steps @> :steps', { steps: [{ agentId }] })
      .getCount();

    if (workflowsUsingAgent > 0) {
      throw new BadRequestException('Agent is referenced in existing workflows');
    }

    await this.agentRepo.remove(agent);
    this.agentInstances.delete(agentId);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'ai_agent.delete',
      entityType: 'ai_agent',
      entityId: agentId,
    });
  }

  // ==================== WORKFLOW MANAGEMENT ====================

  async createWorkflow(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      description?: string;
      coordinationPattern: CoordinationPattern;
      steps: AIAgentWorkflowEntity['steps'];
      globalConfig?: AIAgentWorkflowEntity['globalConfig'];
      inputSchema?: Record<string, any>;
      outputSchema?: Record<string, any>;
      isTemplate?: boolean;
      tags?: string[];
    },
  ): Promise<AIAgentWorkflowEntity> {
    const org = await this.orgRepo.findOneByOrFail({ id: organizationId });
    const user = await this.userRepo.findOneByOrFail({ id: userId });

    // Validate all referenced agents exist
    for (const step of data.steps) {
      if (step.agentId) {
        const agent = await this.agentRepo.findOneBy({ id: step.agentId, organizationId });
        if (!agent) {
          throw new BadRequestException(`Agent ${step.agentId} not found`);
        }
        if (!agent.isActive) {
          throw new BadRequestException(`Agent ${step.agentId} is not active`);
        }
      }
    }

    // Validate step dependencies form a valid DAG
    this.validateWorkflowSteps(data.steps);

    const workflow = this.workflowRepo.create({
      organizationId,
      name: data.name,
      description: data.description,
      coordinationPattern: data.coordinationPattern,
      steps: data.steps,
      globalConfig: data.globalConfig,
      inputSchema: data.inputSchema,
      outputSchema: data.outputSchema,
      isTemplate: data.isTemplate || false,
      tags: data.tags || [],
      createdBy: userId,
    });

    const saved = await this.workflowRepo.save(workflow);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'ai_workflow.create',
      entityType: 'ai_workflow',
      entityId: saved.id,
      metadata: { name: data.name, pattern: data.coordinationPattern },
    });

    return saved;
  }

  private validateWorkflowSteps(steps: AIAgentWorkflowEntity['steps']): void {
    const stepIds = new Set(steps.map(s => s.id));
    const visited = new Set<string>();
    const visiting = new Set<string>();

    const visit = (stepId: string) => {
      if (visiting.has(stepId)) {
        throw new BadRequestException('Circular dependency detected in workflow steps');
      }
      if (visited.has(stepId)) return;

      visiting.add(stepId);
      const step = steps.find(s => s.id === stepId);
      if (!step) {
        throw new BadRequestException(`Step ${stepId} not found`);
      }

      for (const dep of step.dependsOn) {
        if (!stepIds.has(dep)) {
          throw new BadRequestException(`Step depends on non-existent step: ${dep}`);
        }
        visit(dep);
      }

      visiting.delete(stepId);
      visited.add(stepId);
    };

    for (const step of steps) {
      visit(step.id);
    }
  }

  async getWorkflow(organizationId: string, workflowId: string): Promise<AIAgentWorkflowEntity> {
    const workflow = await this.workflowRepo.findOne({
      where: { id: workflowId, organizationId },
      relations: ['organization', 'creator'],
    });
    if (!workflow) {
      throw new NotFoundException('Workflow not found');
    }
    return workflow;
  }

  async listWorkflows(
    organizationId: string,
    filters?: {
      status?: WorkflowStatus;
      isTemplate?: boolean;
      tags?: string[];
    },
  ): Promise<AIAgentWorkflowEntity[]> {
    const query = this.workflowRepo.createQueryBuilder('wf')
      .where('wf.organizationId = :organizationId', { organizationId });

    if (filters?.status) {
      query.andWhere('wf.status = :status', { status: filters.status });
    }
    if (filters?.isTemplate !== undefined) {
      query.andWhere('wf.isTemplate = :isTemplate', { isTemplate: filters.isTemplate });
    }
    if (filters?.tags?.length) {
      query.andWhere('wf.tags && :tags', { tags: filters.tags });
    }

    return query.orderBy('wf.createdAt', 'DESC').getMany();
  }

  async publishWorkflow(organizationId: string, workflowId: string, userId: string): Promise<AIAgentWorkflowEntity> {
    const workflow = await this.getWorkflow(organizationId, workflowId);
    
    if (workflow.status !== WorkflowStatus.DRAFT) {
      throw new BadRequestException('Only draft workflows can be published');
    }

    workflow.status = WorkflowStatus.PENDING;
    workflow.publishedAt = new Date();
    workflow.version += 1;
    const saved = await this.workflowRepo.save(workflow);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'ai_workflow.publish',
      entityType: 'ai_workflow',
      entityId: workflowId,
    });

    return saved;
  }

  async updateWorkflow(
    organizationId: string,
    workflowId: string,
    userId: string,
    data: Partial<AIAgentWorkflowEntity>,
  ): Promise<AIAgentWorkflowEntity> {
    const workflow = await this.getWorkflow(organizationId, workflowId);

    if (workflow.status !== WorkflowStatus.DRAFT) {
      throw new BadRequestException('Only draft workflows can be modified');
    }

    if (data.steps) {
      this.validateWorkflowSteps(data.steps);
    }

    Object.assign(workflow, data);
    workflow.version += 1;
    const saved = await this.workflowRepo.save(workflow);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'ai_workflow.update',
      entityType: 'ai_workflow',
      entityId: workflowId,
      metadata: data,
    });

    return saved;
  }

  async deleteWorkflow(organizationId: string, workflowId: string, userId: string): Promise<void> {
    const workflow = await this.getWorkflow(organizationId, workflowId);
    if (workflow.status !== WorkflowStatus.DRAFT) {
      throw new BadRequestException('Only draft workflows can be deleted');
    }

    const executionCount = await this.executionRepo.count({ where: { organizationId, workflowId } });
    if (executionCount > 0) {
      throw new ConflictException('A workflow with execution history cannot be deleted');
    }

    await this.workflowRepo.delete({ id: workflowId, organizationId });
    await this.auditService.log({
      organizationId,
      userId,
      action: 'ai_workflow.delete',
      entityType: 'ai_workflow',
      entityId: workflowId,
    });
  }

  // ==================== WORKFLOW EXECUTION ====================

  async executeWorkflow(
    organizationId: string,
    workflowId: string,
    userId: string,
    input: Record<string, any>,
    options?: {
      correlationId?: string;
      overrideAgents?: Record<string, string>;
      globalConfig?: Partial<AIAgentWorkflowEntity['globalConfig']>;
    },
  ): Promise<AIWorkflowExecutionEntity> {
    const workflow = await this.getWorkflow(organizationId, workflowId);

    if (workflow.status === WorkflowStatus.DRAFT) {
      throw new BadRequestException('Cannot execute draft workflow. Publish it first.');
    }

    // Validate input against schema
    if (workflow.inputSchema) {
      this.validateInput(input, workflow.inputSchema);
    }

    const execution = this.executionRepo.create({
      organizationId,
      workflowId,
      status: WorkflowStatus.RUNNING,
      correlationId: options?.correlationId,
      input,
      stepStatuses: {},
      agentAssignments: options?.overrideAgents || {},
      createdBy: userId,
      startedAt: new Date(),
    });

    const saved = await this.executionRepo.save(execution);

    // Create initial tasks for steps with no dependencies
    await this.initializeExecutionTasks(saved, workflow);

    // Start execution asynchronously
    this.runExecution(saved.id, workflow, options?.globalConfig).catch(error => {
      this.logger.error(`Execution ${saved.id} failed:`, error);
    });

    await this.auditService.log({
      organizationId,
      userId,
      action: 'ai_workflow.execute',
      entityType: 'ai_workflow_execution',
      entityId: saved.id,
      metadata: { workflowId, correlationId: options?.correlationId },
    });

    return saved;
  }

  private async initializeExecutionTasks(
    execution: AIWorkflowExecutionEntity,
    workflow: AIAgentWorkflowEntity,
  ): Promise<void> {
    const tasks: Partial<AIAgentTaskEntity>[] = [];

    for (const step of workflow.steps) {
      const hasDependencies = step.dependsOn.length > 0;
      const status = hasDependencies ? TaskStatus.PENDING : TaskStatus.ASSIGNED;

      const agentId = execution.agentAssignments[step.id] || await this.selectBestAgent(workflow.organizationId, step);

      tasks.push({
        organizationId: execution.organizationId,
        executionId: execution.id,
        workflowId: execution.workflowId,
        stepId: step.id,
        agentId,
        agentType: step.agentType,
        status,
        taskInput: {},
        createdAt: new Date(),
      });
    }

    await this.taskRepo.insert(tasks);
  }

  private async selectBestAgent(organizationId: string, step: AIAgentWorkflowEntity['steps'][0]): Promise<string | null> {
    const agents = await this.agentRepo.find({
      where: {
        organizationId,
        type: step.agentType,
        isActive: true,
        status: AgentStatus.IDLE,
      },
      order: {
        performanceMetrics: {
          successRate: 'DESC',
        },
      },
    });

    if (agents.length === 0) return null;

    // Select agent with highest success rate and lowest load
    return agents[0].id;
  }

  private async runExecution(
    executionId: string,
    workflow: AIAgentWorkflowEntity,
    globalConfigOverride?: Partial<AIAgentWorkflowEntity['globalConfig']>,
  ): Promise<void> {
    const execution = await this.executionRepo.findOneByOrFail({ id: executionId });
    const globalConfig = { ...workflow.globalConfig, ...globalConfigOverride };

    const context: ExecutionContext = {
      executionId,
      workflowId: workflow.id,
      organizationId: execution.organizationId,
      globalInput: execution.input,
      stepResults: {},
      agentAssignments: execution.agentAssignments,
      sharedMemory: {},
    };

    this.runningExecutions.set(executionId, context);

    try {
      const sortedSteps = this.topologicalSort(workflow.steps);
      const completedSteps = new Set<string>();

      for (const stepId of sortedSteps) {
        const step = workflow.steps.find(s => s.id === stepId)!;
        
        // Check condition
        if (step.condition) {
          const shouldRun = this.evaluateCondition(step.condition, context);
          if (!shouldRun) {
            await this.updateTaskStatus(executionId, stepId, TaskStatus.SKIPPED);
            completedSteps.add(stepId);
            continue;
          }
        }

        // Wait for dependencies
        await this.waitForDependencies(executionId, step.dependsOn, globalConfig?.globalTimeoutMinutes || 60);

        // Execute step
        const task = await this.taskRepo.findOneBy({ executionId, stepId });
        if (!task) continue;

        await this.updateTaskStatus(executionId, stepId, TaskStatus.IN_PROGRESS, { startedAt: new Date() });

        const result = await this.executeStep(context, step, task, globalConfig);
        
        if (result.success) {
          await this.updateTaskStatus(executionId, stepId, TaskStatus.COMPLETED, {
            taskOutput: result.output,
            tokensUsed: result.tokensUsed,
            costUsd: result.costUsd,
            durationMs: result.durationMs,
            completedAt: new Date(),
          });
          
          context.stepResults[stepId] = result.output;
          completedSteps.add(stepId);

          // Apply output mapping
          for (const [sourceKey, targetKey] of Object.entries(step.outputMapping)) {
            if (result.output[sourceKey] !== undefined) {
              context.globalInput[targetKey] = result.output[sourceKey];
            }
          }
        } else {
          await this.updateTaskStatus(executionId, stepId, TaskStatus.FAILED, {
            errorMessage: 'Step execution failed',
            completedAt: new Date(),
          });

          if (globalConfig?.failureStrategy === 'stop') {
            throw new Error(`Step ${stepId} failed`);
          }
        }

        // Update execution progress
        await this.executionRepo.update(executionId, {
          currentStepId: stepId,
          stepResults: context.stepResults,
          stepStatuses: { ...execution.stepStatuses, [stepId]: result.success ? TaskStatus.COMPLETED : TaskStatus.FAILED },
        });
      }

      // Final validation
      if (workflow.outputSchema) {
        this.validateInput(context.stepResults, workflow.outputSchema);
      }

      await this.executionRepo.update(executionId, {
        status: WorkflowStatus.COMPLETED,
        output: context.stepResults,
        completedAt: new Date(),
      });

      this.eventEmitter.emit('ai.workflow.completed', {
        executionId,
        organizationId: execution.organizationId,
        workflowId: workflow.id,
        output: context.stepResults,
      });

    } catch (error) {
      await this.executionRepo.update(executionId, {
        status: WorkflowStatus.FAILED,
        errorMessage: error.message,
        errorDetails: { stack: error.stack },
        completedAt: new Date(),
      });

      this.eventEmitter.emit('ai.workflow.failed', {
        executionId,
        organizationId: execution.organizationId,
        workflowId: workflow.id,
        error: error.message,
      });
    } finally {
      this.runningExecutions.delete(executionId);
    }
  }

  private async executeStep(
    context: ExecutionContext,
    step: AIAgentWorkflowEntity['steps'][0],
    task: AIAgentTaskEntity,
    globalConfig: AIAgentWorkflowEntity['globalConfig'],
  ): Promise<CoordinationResult> {
    const startTime = Date.now();

    try {
      // Build task input from global input and step input mapping
      const taskInput: Record<string, any> = {};
      for (const [sourceKey, targetKey] of Object.entries(step.inputMapping)) {
        if (context.globalInput[sourceKey] !== undefined) {
          taskInput[targetKey] = context.globalInput[sourceKey];
        }
      }

      // Add step results from dependencies
      for (const depId of step.dependsOn) {
        if (context.stepResults[depId]) {
          taskInput[depId] = context.stepResults[depId];
        }
      }

      // Update task with input
      await this.taskRepo.update(task.id, { taskInput });

      // Get assigned agent
      const agent = await this.agentRepo.findOneBy({ id: task.agentId });
      if (!agent) {
        throw new Error(`Assigned agent ${task.agentId} not found`);
      }

      // Update agent status
      await this.agentRepo.update(agent.id, { status: AgentStatus.RUNNING, lastActiveAt: new Date() });

      // Execute via LLM orchestration
      const chainResult = await this.llmOrchestrationService.executeChain(
        context.organizationId,
        task.createdBy || '', // Would need proper user tracking
        agent.llmModelId || '',
        {
          input: taskInput,
          steps: [{
            id: step.id,
            name: step.name,
            type: 'llm_call' as any,
            config: {
              modelId: agent.llmModelId,
              promptTemplateId: step.taskTemplate,
              promptVariables: taskInput,
              temperature: agent.reasoningConfig?.temperature || 0.7,
              maxTokens: agent.reasoningConfig?.maxSteps ? 4096 : 2048,
            },
            dependsOn: [],
          }],
        },
        {
          overrideModel: agent.llmModelId,
        },
      );

      // Restore agent status
      await this.agentRepo.update(agent.id, { status: AgentStatus.IDLE });

      return {
        success: chainResult.status === 'completed',
        output: chainResult.output || {},
        tokensUsed: chainResult.totalTokensUsed || 0,
        costUsd: Number(chainResult.estimatedCostUsd) || 0,
        durationMs: Date.now() - startTime,
        nextSteps: [],
      };

    } catch (error) {
      // Restore agent status on error
      if (task.agentId) {
        await this.agentRepo.update(task.agentId, { status: AgentStatus.IDLE });
      }

      this.logger.error(`Step ${step.id} execution failed:`, error);
      return {
        success: false,
        output: {},
        tokensUsed: 0,
        costUsd: 0,
        durationMs: Date.now() - startTime,
        nextSteps: [],
      };
    }
  }

  private topologicalSort(steps: AIAgentWorkflowEntity['steps']): string[] {
    const graph = new Map<string, Set<string>>();
    const inDegree = new Map<string, number>();

    for (const step of steps) {
      graph.set(step.id, new Set());
      inDegree.set(step.id, 0);
    }

    for (const step of steps) {
      for (const dep of step.dependsOn) {
        graph.get(dep)?.add(step.id);
        inDegree.set(step.id, (inDegree.get(step.id) || 0) + 1);
      }
    }

    const queue: string[] = [];
    for (const [node, degree] of inDegree) {
      if (degree === 0) queue.push(node);
    }

    const result: string[] = [];
    while (queue.length > 0) {
      const node = queue.shift()!;
      result.push(node);
      for (const neighbor of graph.get(node) || []) {
        const newDegree = inDegree.get(neighbor)! - 1;
        inDegree.set(neighbor, newDegree);
        if (newDegree === 0) queue.push(neighbor);
      }
    }

    if (result.length !== steps.length) {
      throw new BadRequestException('Cycle detected in workflow dependencies');
    }

    return result;
  }

  private evaluateCondition(condition: string, context: ExecutionContext): boolean {
    try {
      const func = new Function('input', 'results', 'memory', `with(input) { with(results) { with(memory) { return ${condition}; } } }`);
      return func(context.globalInput, context.stepResults, context.sharedMemory);
    } catch {
      return false;
    }
  }

  private async waitForDependencies(
    executionId: string,
    dependencies: string[],
    timeoutMinutes: number,
  ): Promise<void> {
    const timeoutMs = timeoutMinutes * 60 * 1000;
    const startTime = Date.now();

    while (Date.now() - startTime < timeoutMs) {
      const tasks = await this.taskRepo.findBy({ executionId, stepId: In(dependencies) });
      const allCompleted = tasks.every(t => t.status === TaskStatus.COMPLETED);
      const anyFailed = tasks.some(t => t.status === TaskStatus.FAILED);

      if (anyFailed) {
        throw new Error('Dependency failed');
      }
      if (allCompleted) {
        return;
      }

      await new Promise(resolve => setTimeout(resolve, 1000));
    }

    throw new Error('Dependency timeout');
  }

  private async updateTaskStatus(
    executionId: string,
    stepId: string,
    status: TaskStatus,
    updates: Partial<AIAgentTaskEntity> = {},
  ): Promise<void> {
    await this.taskRepo.update({ executionId, stepId }, { status, ...updates });
  }

  private validateInput(input: Record<string, any>, schema: Record<string, any>): void {
    // Simplified validation - in production use a proper JSON schema validator
    const required = schema.required || [];
    for (const field of required) {
      if (input[field] === undefined) {
        throw new BadRequestException(`Required field missing: ${field}`);
      }
    }
  }

  // ==================== EXECUTION MANAGEMENT ====================

  async getExecution(organizationId: string, executionId: string): Promise<AIWorkflowExecutionEntity> {
    const execution = await this.executionRepo.findOne({
      where: { id: executionId, organizationId },
      relations: ['workflow', 'organization', 'creator'],
    });
    if (!execution) {
      throw new NotFoundException('Execution not found');
    }
    return execution;
  }

  async listExecutions(
    organizationId: string,
    filters?: {
      workflowId?: string;
      status?: WorkflowStatus;
      correlationId?: string;
      dateFrom?: Date;
      dateTo?: Date;
    },
  ): Promise<AIWorkflowExecutionEntity[]> {
    const query = this.executionRepo.createQueryBuilder('exec')
      .where('exec.organizationId = :organizationId', { organizationId });

    if (filters?.workflowId) {
      query.andWhere('exec.workflowId = :workflowId', { workflowId: filters.workflowId });
    }
    if (filters?.status) {
      query.andWhere('exec.status = :status', { status: filters.status });
    }
    if (filters?.correlationId) {
      query.andWhere('exec.correlationId = :correlationId', { correlationId: filters.correlationId });
    }
    if (filters?.dateFrom) {
      query.andWhere('exec.createdAt >= :dateFrom', { dateFrom: filters.dateFrom });
    }
    if (filters?.dateTo) {
      query.andWhere('exec.createdAt <= :dateTo', { dateTo: filters.dateTo });
    }

    return query.orderBy('exec.createdAt', 'DESC').limit(100).getMany();
  }

  async getExecutionTasks(organizationId: string, executionId: string): Promise<AIAgentTaskEntity[]> {
    await this.getExecution(organizationId, executionId);
    return this.taskRepo.find({
      where: { executionId },
      relations: ['agent'],
      order: { createdAt: 'ASC' },
    });
  }

  async pauseExecution(organizationId: string, executionId: string, userId: string): Promise<AIWorkflowExecutionEntity> {
    const execution = await this.getExecution(organizationId, executionId);

    if (execution.status !== WorkflowStatus.RUNNING) {
      throw new BadRequestException('Only running executions can be paused');
    }

    execution.status = WorkflowStatus.PAUSED;
    const saved = await this.executionRepo.save(execution);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'ai_workflow.pause',
      entityType: 'ai_workflow_execution',
      entityId: executionId,
    });

    return saved;
  }

  async resumeExecution(organizationId: string, executionId: string, userId: string): Promise<AIWorkflowExecutionEntity> {
    const execution = await this.getExecution(organizationId, executionId);

    if (execution.status !== WorkflowStatus.PAUSED) {
      throw new BadRequestException('Only paused executions can be resumed');
    }

    execution.status = WorkflowStatus.RUNNING;
    const saved = await this.executionRepo.save(execution);

    // Restart execution logic
    const workflow = await this.getWorkflow(organizationId, execution.workflowId);
    this.runExecution(executionId, workflow).catch(error => {
      this.logger.error(`Resumed execution ${executionId} failed:`, error);
    });

    await this.auditService.log({
      organizationId,
      userId,
      action: 'ai_workflow.resume',
      entityType: 'ai_workflow_execution',
      entityId: executionId,
    });

    return saved;
  }

  async cancelExecution(organizationId: string, executionId: string, userId: string): Promise<AIWorkflowExecutionEntity> {
    const execution = await this.getExecution(organizationId, executionId);

    if (![WorkflowStatus.RUNNING, WorkflowStatus.PAUSED, WorkflowStatus.PENDING].includes(execution.status)) {
      throw new BadRequestException('Execution cannot be cancelled');
    }

    execution.status = WorkflowStatus.CANCELLED;
    execution.completedAt = new Date();
    const saved = await this.executionRepo.save(execution);

    // Cancel pending tasks
    await this.taskRepo.update(
      { executionId, status: In([TaskStatus.PENDING, TaskStatus.ASSIGNED, TaskStatus.IN_PROGRESS]) },
      { status: TaskStatus.SKIPPED },
    );

    await this.auditService.log({
      organizationId,
      userId,
      action: 'ai_workflow.cancel',
      entityType: 'ai_workflow_execution',
      entityId: executionId,
    });

    return saved;
  }

  // ==================== AGENT COMMUNICATION ====================

  async sendMessage(
    organizationId: string,
    fromAgentId: string | null,
    toAgentId: string | null,
    type: CommunicationType,
    payload: Record<string, any>,
    executionId?: string,
    subject?: string,
  ): Promise<AIAgentCommunicationEntity> {
    const communication = this.communicationRepo.create({
      organizationId,
      executionId,
      fromAgentId,
      toAgentId,
      type,
      subject,
      payload,
    });

    const saved = await this.communicationRepo.save(communication);

    // Notify target agent if direct message
    if (type === CommunicationType.DIRECT && toAgentId) {
      this.eventEmitter.emit('ai.agent.message', {
        agentId: toAgentId,
        messageId: saved.id,
        payload,
      });
    }

    return saved;
  }

  async getMessages(
    organizationId: string,
    filters: {
      executionId?: string;
      agentId?: string;
      type?: CommunicationType;
      unreadOnly?: boolean;
    },
  ): Promise<AIAgentCommunicationEntity[]> {
    const query = this.communicationRepo.createQueryBuilder('comm')
      .where('comm.organizationId = :organizationId', { organizationId });

    if (filters.executionId) {
      query.andWhere('comm.executionId = :executionId', { executionId: filters.executionId });
    }
    if (filters.agentId) {
      query.andWhere('(comm.fromAgentId = :agentId OR comm.toAgentId = :agentId)', { agentId: filters.agentId });
    }
    if (filters.type) {
      query.andWhere('comm.type = :type', { type: filters.type });
    }
    if (filters.unreadOnly) {
      query.andWhere('comm.isRead = false');
    }

    return query.orderBy('comm.createdAt', 'DESC').limit(100).getMany();
  }

  async markMessageRead(organizationId: string, messageId: string): Promise<void> {
    await this.communicationRepo.update({ id: messageId, organizationId }, { isRead: true });
  }

  // ==================== MEMORY MANAGEMENT ====================

  async storeMemory(
    organizationId: string,
    agentId: string,
    data: {
      type: string;
      key: string;
      value: Record<string, any>;
      embedding?: number[];
      importance?: number;
      executionId?: string;
      expiresAt?: Date;
    },
  ): Promise<AIAgentMemoryEntity> {
    const agent = await this.getAgent(organizationId, agentId);

    const memory = this.memoryRepo.create({
      organizationId,
      agentId,
      executionId: data.executionId,
      type: data.type,
      key: data.key,
      value: data.value,
      embedding: data.embedding,
      importance: data.importance || 0.5,
      expiresAt: data.expiresAt,
    });

    return this.memoryRepo.save(memory);
  }

  async retrieveMemory(
    organizationId: string,
    agentId: string,
    query: {
      type?: string;
      key?: string;
      searchText?: string;
      limit?: number;
      minImportance?: number;
    },
  ): Promise<AIAgentMemoryEntity[]> {
    const qb = this.memoryRepo.createQueryBuilder('mem')
      .where('mem.organizationId = :organizationId', { organizationId })
      .andWhere('mem.agentId = :agentId', { agentId })
      .andWhere('(mem.expiresAt IS NULL OR mem.expiresAt > NOW())');

    if (query.type) {
      qb.andWhere('mem.type = :type', { type: query.type });
    }
    if (query.key) {
      qb.andWhere('mem.key = :key', { key: query.key });
    }
    if (query.minImportance !== undefined) {
      qb.andWhere('mem.importance >= :minImportance', { minImportance: query.minImportance });
    }

    qb.orderBy('mem.importance', 'DESC')
      .addOrderBy('mem.lastAccessedAt', 'DESC')
      .limit(query.limit || 20);

    const memories = await qb.getMany();

    // Update access count
    if (memories.length > 0) {
      await this.memoryRepo.increment(
        { id: In(memories.map(m => m.id)) },
        'accessCount',
        1,
      );
      await this.memoryRepo.update(
        { id: In(memories.map(m => m.id)) },
        { lastAccessedAt: new Date() },
      );
    }

    return memories;
  }

  async searchMemoryByEmbedding(
    organizationId: string,
    agentId: string,
    embedding: number[],
    limit: number = 10,
    threshold: number = 0.7,
  ): Promise<AIAgentMemoryEntity[]> {
    // This would use pgvector for similarity search
    // For now, return recent memories
    return this.retrieveMemory(organizationId, agentId, { limit });
  }

  async cleanupExpiredMemories(): Promise<number> {
    const result = await this.memoryRepo
      .createQueryBuilder()
      .delete()
      .where('expiresAt IS NOT NULL AND expiresAt < NOW()')
      .execute();
    return result.affected || 0;
  }

  // ==================== BENCHMARKING ====================

  async createBenchmark(
    organizationId: string,
    userId: string,
    data: {
      agentType: AgentType;
      benchmarkName: string;
      benchmarkVersion?: string;
      testCases: AIAgentBenchmarkEntity['testCases'];
    },
  ): Promise<AIAgentBenchmarkEntity> {
    const benchmark = this.benchmarkRepo.create({
      organizationId,
      agentType: data.agentType,
      benchmarkName: data.benchmarkName,
      benchmarkVersion: data.benchmarkVersion || '1.0',
      testCases: data.testCases,
      status: 'pending',
      runBy: userId,
    });

    return this.benchmarkRepo.save(benchmark);
  }

  async runBenchmark(
    organizationId: string,
    benchmarkId: string,
    userId: string,
    agentId: string,
  ): Promise<AIAgentBenchmarkEntity> {
    const benchmark = await this.benchmarkRepo.findOneByOrFail({ id: benchmarkId, organizationId });
    const agent = await this.getAgent(organizationId, agentId);

    if (agent.type !== benchmark.agentType) {
      throw new BadRequestException('Agent type does not match benchmark');
    }

    benchmark.status = 'running';
    benchmark.runBy = userId;
    await this.benchmarkRepo.save(benchmark);

    // Run test cases
    let passed = 0;
    let failed = 0;
    const details: AIAgentBenchmarkEntity['results']['details'] = [];

    for (let i = 0; i < benchmark.testCases.length; i++) {
      const testCase = benchmark.testCases[i];
      
      try {
        // Execute agent with test input
        const result = await this.executeAgentTask(agent.id, testCase.input);
        
        // Evaluate against criteria
        const evaluation = this.evaluateOutput(result, testCase.expectedOutput, testCase.criteria);
        
        if (evaluation.passed) {
          passed++;
        } else {
          failed++;
        }

        details.push({
          testCaseIndex: i,
          passed: evaluation.passed,
          actualOutput: result,
          score: evaluation.score,
          feedback: evaluation.feedback,
        });
      } catch (error) {
        failed++;
        details.push({
          testCaseIndex: i,
          passed: false,
          actualOutput: { error: error.message },
          score: 0,
          feedback: `Execution failed: ${error.message}`,
        });
      }
    }

    const totalScore = benchmark.testCases.reduce((sum, tc, i) => sum + details[i].score * tc.weight, 0);
    const maxScore = benchmark.testCases.reduce((sum, tc) => sum + tc.weight, 0);

    benchmark.results = {
      passed,
      failed,
      score: maxScore > 0 ? totalScore / maxScore : 0,
      details,
    };
    benchmark.status = 'completed';
    benchmark.completedAt = new Date();

    return this.benchmarkRepo.save(benchmark);
  }

  private async executeAgentTask(agentId: string, input: Record<string, any>): Promise<Record<string, any>> {
    const agent = await this.agentRepo.findOneByOrFail({ id: agentId });
    
    // Execute via LLM orchestration
    const chainResult = await this.llmOrchestrationService.executeChain(
      agent.organizationId,
      agent.createdBy,
      agent.llmModelId || '',
      {
        input,
        steps: [{
          id: 'test_step',
          name: 'Test Step',
          type: 'llm_call' as any,
          config: {
            modelId: agent.llmModelId,
            promptVariables: input,
            temperature: agent.reasoningConfig?.temperature || 0.7,
          },
          dependsOn: [],
        }],
      },
      {
        overrideModel: agent.llmModelId,
      },
    );

    return chainResult.output || {};
  }

  private evaluateOutput(
    actual: Record<string, any>,
    expected: Record<string, any>,
    criteria: string[],
  ): { passed: boolean; score: number; feedback: string } {
    let score = 0;
    const feedback: string[] = [];

    for (const criterion of criteria) {
      if (criterion.startsWith('equals:')) {
        const key = criterion.split(':')[1];
        if (actual[key] === expected[key]) {
          score += 1;
          feedback.push(`✓ ${key} matches`);
        } else {
          feedback.push(`✗ ${key} mismatch: expected ${expected[key]}, got ${actual[key]}`);
        }
      } else if (criterion.startsWith('contains:')) {
        const key = criterion.split(':')[1];
        if (actual[key] && String(actual[key]).includes(String(expected[key]))) {
          score += 1;
          feedback.push(`✓ ${key} contains expected value`);
        } else {
          feedback.push(`✗ ${key} does not contain expected value`);
        }
      } else if (criterion === 'valid_json') {
        try {
          JSON.stringify(actual);
          score += 1;
          feedback.push('✓ Valid JSON');
        } catch {
          feedback.push('✗ Invalid JSON');
        }
      }
    }

    return {
      passed: score === criteria.length,
      score: criteria.length > 0 ? score / criteria.length : 1,
      feedback: feedback.join('; '),
    };
  }

  // ==================== ANALYTICS ====================

  async getAgentAnalytics(organizationId: string, agentId: string): Promise<{
    totalTasks: number;
    successRate: number;
    avgDurationMs: number;
    totalTokens: number;
    totalCostUsd: number;
    byStatus: Record<TaskStatus, number>;
    recentExecutions: AIWorkflowExecutionEntity[];
  }> {
    const agent = await this.getAgent(organizationId, agentId);

    const tasks = await this.taskRepo.find({ where: { agentId } });
    const totalTasks = tasks.length;
    const completedTasks = tasks.filter(t => t.status === TaskStatus.COMPLETED);
    const successRate = totalTasks > 0 ? completedTasks.length / totalTasks : 0;
    const avgDurationMs = completedTasks.length > 0
      ? completedTasks.reduce((sum, t) => sum + t.durationMs, 0) / completedTasks.length
      : 0;
    const totalTokens = tasks.reduce((sum, t) => sum + t.tokensUsed, 0);
    const totalCostUsd = tasks.reduce((sum, t) => sum + Number(t.costUsd), 0);

    const byStatus: Record<TaskStatus, number> = {} as any;
    for (const status of Object.values(TaskStatus)) {
      byStatus[status] = tasks.filter(t => t.status === status).length;
    }

    const recentExecutions = await this.executionRepo
      .createQueryBuilder('exec')
      .innerJoin('exec.tasks', 'task')
      .where('task.agentId = :agentId', { agentId })
      .andWhere('exec.organizationId = :organizationId', { organizationId })
      .orderBy('exec.createdAt', 'DESC')
      .limit(10)
      .getMany();

    return {
      totalTasks,
      successRate,
      avgDurationMs,
      totalTokens,
      totalCostUsd,
      byStatus,
      recentExecutions,
    };
  }

  async getWorkflowAnalytics(organizationId: string, workflowId: string): Promise<{
    totalExecutions: number;
    successRate: number;
    avgDurationMs: number;
    avgCostUsd: number;
    byStatus: Record<WorkflowStatus, number>;
    stepPerformance: Array<{
      stepId: string;
      stepName: string;
      avgDurationMs: number;
      successRate: number;
      avgTokens: number;
    }>;
  }> {
    const workflow = await this.getWorkflow(organizationId, workflowId);

    const executions = await this.executionRepo.find({ where: { workflowId } });
    const totalExecutions = executions.length;
    const completedExecutions = executions.filter(e => e.status === WorkflowStatus.COMPLETED);
    const successRate = totalExecutions > 0 ? completedExecutions.length / totalExecutions : 0;
    const avgDurationMs = completedExecutions.length > 0
      ? completedExecutions.reduce((sum, e) => {
          const start = e.startedAt?.getTime() || 0;
          const end = e.completedAt?.getTime() || 0;
          return sum + (end - start);
        }, 0) / completedExecutions.length
      : 0;
    const avgCostUsd = totalExecutions > 0
      ? executions.reduce((sum, e) => sum + Number(e.totalCostUsd), 0) / totalExecutions
      : 0;

    const byStatus: Record<WorkflowStatus, number> = {} as any;
    for (const status of Object.values(WorkflowStatus)) {
      byStatus[status] = executions.filter(e => e.status === status).length;
    }

    // Step performance
    const stepPerformance = await Promise.all(
      workflow.steps.map(async step => {
        const tasks = await this.taskRepo.find({ where: { workflowId, stepId: step.id } });
        const completedTasks = tasks.filter(t => t.status === TaskStatus.COMPLETED);
        return {
          stepId: step.id,
          stepName: step.name,
          avgDurationMs: completedTasks.length > 0
            ? completedTasks.reduce((sum, t) => sum + t.durationMs, 0) / completedTasks.length
            : 0,
          successRate: tasks.length > 0 ? completedTasks.length / tasks.length : 0,
          avgTokens: completedTasks.length > 0
            ? completedTasks.reduce((sum, t) => sum + t.tokensUsed, 0) / completedTasks.length
            : 0,
        };
      }),
    );

    return {
      totalExecutions,
      successRate,
      avgDurationMs,
      avgCostUsd,
      byStatus,
      stepPerformance,
    };
  }

  // ==================== SCHEDULED TASKS ====================

  @Cron(CronExpression.EVERY_HOUR)
  async cleanupStaleExecutions(): Promise<void> {
    const staleThreshold = new Date(Date.now() - 24 * 60 * 60 * 1000);
    
    const staleExecutions = await this.executionRepo.find({
      where: {
        status: In([WorkflowStatus.RUNNING, WorkflowStatus.PAUSED]),
        updatedAt: LessThan(staleThreshold),
      },
    });

    for (const execution of staleExecutions) {
      execution.status = WorkflowStatus.FAILED;
      execution.errorMessage = 'Execution timed out';
      execution.completedAt = new Date();
      await this.executionRepo.save(execution);
      
      this.logger.warn(`Marked stale execution ${execution.id} as failed`);
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async cleanupExpiredMemoriesScheduled(): Promise<void> {
    const cleaned = await this.cleanupExpiredMemories();
    this.logger.log(`Cleaned up ${cleaned} expired memories`);
  }
}
