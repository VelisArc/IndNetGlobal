import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, MoreThanOrEqual, LessThanOrEqual, Not } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import * as crypto from 'crypto';

import {
  AiAgent,
  AiAgentStatus,
  AiAgentExecution,
  AiAgentExecutionStatus,
  AiAgentWorkflow,
  AiAgentWorkflowStatus,
  AiAgentWorkflowExecution,
  AiAgentWorkflowExecutionStatus,
  AiAgentMemory,
  AiAgentMemoryType,
  AiAgentTool,
  AiAgentToolType,
  AiAgentConversation,
  AiAgentConversationStatus,
  AiAgentMessage,
  AiAgentMessageRole,
  AiAgentTemplate,
  AiAgentAnalytics,
} from '../entities/index';

import {
  CreateAgentDto,
  UpdateAgentDto,
  ExecuteAgentDto,
  CreateWorkflowDto,
  UpdateWorkflowDto,
  ExecuteWorkflowDto,
  CreateMemoryDto,
  CreateToolDto,
  CreateConversationDto,
  SendMessageDto,
  CreateTemplateDto,
  AgentQueryDto,
  ExecutionQueryDto,
  AnalyticsQueryDto,
  AgentResponseDto,
  ExecutionResponseDto,
  WorkflowResponseDto,
  ConversationResponseDto,
  MessageResponseDto,
  AnalyticsResponseDto,
  PaginatedResponseDto,
} from '../dto/ai-agent.dto';

import { AuthService } from '../../auth/services/auth.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { AiModule } from '../../ai/ai.module';
import { AiService } from '../../ai/ai.service';
import { AiAgentCollaborationService } from './ai-agent-collaboration.service';
import { CollaborationType, AgentRole } from '../entities/ai-agent-collaboration.entity';

@Injectable()
export class AiAgentOrchestrationService {
  private readonly logger = new Logger(AiAgentOrchestrationService.name);

  constructor(
    @InjectRepository(AiAgent)
    private readonly agentRepository: Repository<AiAgent>,

    @InjectRepository(AiAgentExecution)
    private readonly executionRepository: Repository<AiAgentExecution>,

    @InjectRepository(AiAgentWorkflow)
    private readonly workflowRepository: Repository<AiAgentWorkflow>,

    @InjectRepository(AiAgentWorkflowExecution)
    private readonly workflowExecutionRepository: Repository<AiAgentWorkflowExecution>,

    @InjectRepository(AiAgentMemory)
    private readonly memoryRepository: Repository<AiAgentMemory>,

    @InjectRepository(AiAgentTool)
    private readonly toolRepository: Repository<AiAgentTool>,

    @InjectRepository(AiAgentConversation)
    private readonly conversationRepository: Repository<AiAgentConversation>,

    @InjectRepository(AiAgentMessage)
    private readonly messageRepository: Repository<AiAgentMessage>,

    @InjectRepository(AiAgentTemplate)
    private readonly templateRepository: Repository<AiAgentTemplate>,

    @InjectRepository(AiAgentAnalytics)
    private readonly analyticsRepository: Repository<AiAgentAnalytics>,

    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    private readonly authService: AuthService,
    private readonly notificationsService: NotificationsService,
    @Inject(forwardRef(() => AiService))
    private readonly aiService: AiService,
    @Inject(forwardRef(() => AiAgentCollaborationService))
    private readonly collaborationService: AiAgentCollaborationService,
  ) {}

  // ==================== AGENT MANAGEMENT ====================

  async createAgent(
    createAgentDto: CreateAgentDto,
    organizationId: string,
    userId: string,
  ): Promise<AgentResponseDto> {
    const agent = this.agentRepository.create({
      ...createAgentDto,
      organizationId,
      createdById: userId,
      status: AiAgentStatus.INACTIVE,
      version: 1,
    });

    const savedAgent = await this.agentRepository.save(agent);

    // Create default memories for the agent
    await this.initializeAgentMemories(savedAgent.id, organizationId);

    // Emit event
    this.eventEmitter.emit('agent.created', {
      agentId: savedAgent.id,
      organizationId,
      userId,
    });

    this.logger.log(`Created agent ${savedAgent.id} for organization ${organizationId}`);
    return this.mapAgentToResponse(savedAgent);
  }

  async getAgent(id: string, organizationId: string): Promise<AgentResponseDto> {
    const agent = await this.agentRepository.findOne({
      where: { id, organizationId },
      relations: ['tools'],
    });

    if (!agent) {
      throw new NotFoundException(`Agent ${id} not found`);
    }

    return this.mapAgentToResponse(agent);
  }

  async getAgents(query: AgentQueryDto, organizationId: string): Promise<PaginatedResponseDto<AgentResponseDto>> {
    const { search, type, status, page = 1, limit = 20, sortBy = 'createdAt', sortOrder = 'DESC' } = query;

    const qb = this.agentRepository.createQueryBuilder('agent')
      .where('agent.organizationId = :organizationId', { organizationId })
      .andWhere('agent.deletedAt IS NULL');

    if (search) {
      qb.andWhere('(agent.name ILIKE :search OR agent.description ILIKE :search)', { search: `%${search}%` });
    }

    if (type) {
      qb.andWhere('agent.type = :type', { type });
    }

    if (status) {
      qb.andWhere('agent.status = :status', { status });
    }

    qb.orderBy(`agent.${sortBy}`, sortOrder)
      .skip((page - 1) * limit)
      .take(limit);

    const [agents, total] = await qb.getManyAndCount();

    return {
      data: agents.map(this.mapAgentToResponse),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async updateAgent(
    id: string,
    updateAgentDto: UpdateAgentDto,
    organizationId: string,
    userId: string,
  ): Promise<AgentResponseDto> {
    const agent = await this.getAgentEntity(id, organizationId);

    Object.assign(agent, updateAgentDto);
    agent.version += 1;

    const savedAgent = await this.agentRepository.save(agent);

    this.eventEmitter.emit('agent.updated', {
      agentId: savedAgent.id,
      organizationId,
      userId,
      changes: updateAgentDto,
    });

    return this.mapAgentToResponse(savedAgent);
  }

  async deleteAgent(id: string, organizationId: string, userId: string): Promise<void> {
    const agent = await this.getAgentEntity(id, organizationId);
    agent.deletedAt = new Date();
    await this.agentRepository.save(agent);

    this.eventEmitter.emit('agent.deleted', {
      agentId: id,
      organizationId,
      userId,
    });
  }

  async activateAgent(id: string, organizationId: string, userId: string): Promise<AgentResponseDto> {
    const agent = await this.getAgentEntity(id, organizationId);
    agent.status = AiAgentStatus.ACTIVE;
    const savedAgent = await this.agentRepository.save(agent);

    this.eventEmitter.emit('agent.activated', {
      agentId: id,
      organizationId,
      userId,
    });

    return this.mapAgentToResponse(savedAgent);
  }

  async deactivateAgent(id: string, organizationId: string, userId: string): Promise<AgentResponseDto> {
    const agent = await this.getAgentEntity(id, organizationId);
    agent.status = AiAgentStatus.INACTIVE;
    const savedAgent = await this.agentRepository.save(agent);

    this.eventEmitter.emit('agent.deactivated', {
      agentId: id,
      organizationId,
      userId,
    });

    return this.mapAgentToResponse(savedAgent);
  }

  // ==================== AGENT EXECUTION ====================

  async executeAgent(
    id: string,
    executeDto: ExecuteAgentDto,
    organizationId: string,
    userId: string,
  ): Promise<ExecutionResponseDto> {
    const agent = await this.getAgentEntity(id, organizationId);

    if (agent.status !== AiAgentStatus.ACTIVE) {
      throw new BadRequestException('Agent is not active');
    }

    // Create execution record
    const execution = this.executionRepository.create({
      agentId: id,
      organizationId,
      conversationId: executeDto.conversationId,
      workflowId: executeDto.workflowId,
      status: AiAgentExecutionStatus.PENDING,
      input: executeDto.input,
      metadata: executeDto.context,
      startedAt: new Date(),
    });

    const savedExecution = await this.executionRepository.save(execution);

    // Update status to running
    savedExecution.status = AiAgentExecutionStatus.RUNNING;
    await this.executionRepository.save(savedExecution);

    try {
      // Execute the agent (this would integrate with the AI service)
      const result = await this.runAgentExecution(agent, executeDto, savedExecution);

      savedExecution.status = AiAgentExecutionStatus.COMPLETED;
      savedExecution.output = {
        messages: [
          {
            role: 'assistant',
            content: typeof result.output?.response === 'string' ? result.output.response : '',
            metadata: result.output,
          },
        ],
        result: result.output,
        artifacts: [],
        structuredData: null,
      };
      savedExecution.intermediateSteps = result.intermediateSteps;
      savedExecution.toolCalls = result.toolCalls;
      savedExecution.executionTimeMs = result.executionTimeMs;
      savedExecution.costUsd = result.costUsd;
      savedExecution.tokenUsage = result.tokenUsage;
      savedExecution.completedAt = new Date();

      // Update agent stats
      await this.updateAgentStats(agent.id, true, result.executionTimeMs, result.costUsd);

      this.eventEmitter.emit('agent.execution.completed', {
        executionId: savedExecution.id,
        agentId: id,
        organizationId,
        userId,
      });

    } catch (error) {
      savedExecution.status = AiAgentExecutionStatus.FAILED;
      savedExecution.error = {
        message: error.message,
        stack: error.stack,
        code: error.code,
      };
      savedExecution.completedAt = new Date();

      await this.updateAgentStats(agent.id, false, 0, 0);

      this.eventEmitter.emit('agent.execution.failed', {
        executionId: savedExecution.id,
        agentId: id,
        organizationId,
        userId,
        error: error.message,
      });

      this.logger.error(`Agent execution failed: ${error.message}`, error.stack);
    }

    await this.executionRepository.save(savedExecution);

    // Update daily analytics
    await this.updateDailyAnalytics(agent.id, organizationId);

    return this.mapExecutionToResponse(savedExecution);
  }

  private async runAgentExecution(
    agent: AiAgent,
    executeDto: ExecuteAgentDto,
    execution: AiAgentExecution,
  ): Promise<{
    output: Record<string, any>;
    intermediateSteps: Record<string, any>[];
    toolCalls: Record<string, any>[];
    executionTimeMs: number;
    costUsd: number;
    tokenUsage: Record<string, any>;
  }> {
    const startTime = Date.now();

    // This is a simplified implementation - in reality, this would:
    // 1. Load agent configuration, system prompt, tools, memory
    // 2. Prepare the conversation context
    // 3. Call the AI model with the appropriate parameters
    // 4. Handle tool calls and function calling
    // 5. Manage memory and context
    // 6. Return the result

    // For now, return a mock result
    const output = {
      response: `Agent ${agent.name} processed your request`,
      data: executeDto.input,
    };

    return {
      output,
      intermediateSteps: [],
      toolCalls: [],
      executionTimeMs: Date.now() - startTime,
      costUsd: 0.001,
      tokenUsage: { promptTokens: 100, completionTokens: 50, totalTokens: 150 },
    };
  }

  async getExecution(id: string, organizationId: string): Promise<ExecutionResponseDto> {
    const execution = await this.executionRepository.findOne({
      where: { id, organizationId },
      relations: ['agent'],
    });

    if (!execution) {
      throw new NotFoundException(`Execution ${id} not found`);
    }

    return this.mapExecutionToResponse(execution);
  }

  async getExecutions(query: ExecutionQueryDto, organizationId: string): Promise<PaginatedResponseDto<ExecutionResponseDto>> {
    const { agentId, conversationId, workflowId, status, startDate, endDate, page = 1, limit = 20 } = query;

    const qb = this.executionRepository.createQueryBuilder('execution')
      .where('execution.organizationId = :organizationId', { organizationId });

    if (agentId) qb.andWhere('execution.agentId = :agentId', { agentId });
    if (conversationId) qb.andWhere('execution.conversationId = :conversationId', { conversationId });
    if (workflowId) qb.andWhere('execution.workflowId = :workflowId', { workflowId });
    if (status) qb.andWhere('execution.status = :status', { status });
    if (startDate) qb.andWhere('execution.createdAt >= :startDate', { startDate });
    if (endDate) qb.andWhere('execution.createdAt <= :endDate', { endDate });

    qb.orderBy('execution.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [executions, total] = await qb.getManyAndCount();

    return {
      data: executions.map(this.mapExecutionToResponse),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  // ==================== WORKFLOW MANAGEMENT ====================

  async createWorkflow(
    agentId: string,
    createWorkflowDto: CreateWorkflowDto,
    organizationId: string,
    userId: string,
  ): Promise<WorkflowResponseDto> {
    await this.getAgentEntity(agentId, organizationId);

    const workflow = this.workflowRepository.create({
      ...createWorkflowDto,
      agentId,
      organizationId,
      status: AiAgentWorkflowStatus.DRAFT,
      version: 1,
    });

    const savedWorkflow = await this.workflowRepository.save(workflow);

    this.eventEmitter.emit('workflow.created', {
      workflowId: savedWorkflow.id,
      agentId,
      organizationId,
      userId,
    });

    return this.mapWorkflowToResponse(savedWorkflow);
  }

  async getWorkflow(id: string, organizationId: string): Promise<WorkflowResponseDto> {
    const workflow = await this.workflowRepository.findOne({
      where: { id, organizationId },
      relations: ['agent'],
    });

    if (!workflow) {
      throw new NotFoundException(`Workflow ${id} not found`);
    }

    return this.mapWorkflowToResponse(workflow);
  }

  async getWorkflows(agentId: string, organizationId: string): Promise<WorkflowResponseDto[]> {
    const workflows = await this.workflowRepository.find({
      where: { agentId, organizationId },
      order: { createdAt: 'DESC' },
    });

    return workflows.map(this.mapWorkflowToResponse);
  }

  async updateWorkflow(
    id: string,
    updateWorkflowDto: UpdateWorkflowDto,
    organizationId: string,
    userId: string,
  ): Promise<WorkflowResponseDto> {
    const workflow = await this.workflowRepository.findOne({
      where: { id, organizationId },
    });

    if (!workflow) {
      throw new NotFoundException(`Workflow ${id} not found`);
    }

    Object.assign(workflow, updateWorkflowDto);
    workflow.version += 1;

    const savedWorkflow = await this.workflowRepository.save(workflow);

    this.eventEmitter.emit('workflow.updated', {
      workflowId: savedWorkflow.id,
      organizationId,
      userId,
      changes: updateWorkflowDto,
    });

    return this.mapWorkflowToResponse(savedWorkflow);
  }

  async deleteWorkflow(id: string, organizationId: string, userId: string): Promise<void> {
    const workflow = await this.workflowRepository.findOne({
      where: { id, organizationId },
    });

    if (!workflow) {
      throw new NotFoundException(`Workflow ${id} not found`);
    }

    await this.workflowRepository.remove(workflow);

    this.eventEmitter.emit('workflow.deleted', {
      workflowId: id,
      organizationId,
      userId,
    });
  }

  async executeWorkflow(
    id: string,
    executeDto: ExecuteWorkflowDto,
    organizationId: string,
    userId: string,
  ): Promise<ExecutionResponseDto> {
    const workflow = await this.workflowRepository.findOne({
      where: { id, organizationId },
      relations: ['agent'],
    });

    if (!workflow) {
      throw new NotFoundException(`Workflow ${id} not found`);
    }

    if (workflow.status !== AiAgentWorkflowStatus.ACTIVE) {
      throw new BadRequestException('Workflow is not active');
    }

    // Create workflow execution
    const workflowExecution = this.workflowExecutionRepository.create({
      workflowId: id,
      organizationId,
      status: AiAgentWorkflowExecutionStatus.PENDING,
      input: executeDto.input,
      variables: executeDto.variables,
      startedAt: new Date(),
    });

    const savedExecution = await this.workflowExecutionRepository.save(workflowExecution);

    // Execute workflow steps
    try {
      savedExecution.status = AiAgentWorkflowExecutionStatus.RUNNING;
      await this.workflowExecutionRepository.save(savedExecution);

      const result = await this.runWorkflowExecution(workflow, executeDto, savedExecution);

      savedExecution.status = AiAgentWorkflowExecutionStatus.COMPLETED;
      savedExecution.output = result.output;
      savedExecution.stepOutputs = result.stepOutputs;
      savedExecution.executionTimeMs = result.executionTimeMs;
      savedExecution.costUsd = result.costUsd;
      savedExecution.completedAt = new Date();

      workflow.executionCount += 1;
      workflow.successCount += 1;
      workflow.lastExecutedAt = new Date();
      await this.workflowRepository.save(workflow);

      this.eventEmitter.emit('workflow.execution.completed', {
        executionId: savedExecution.id,
        workflowId: id,
        organizationId,
        userId,
      });

    } catch (error) {
      savedExecution.status = AiAgentWorkflowExecutionStatus.FAILED;
      savedExecution.error = {
        message: error.message,
        stack: error.stack,
      };
      savedExecution.completedAt = new Date();

      workflow.executionCount += 1;
      await this.workflowRepository.save(workflow);

      this.eventEmitter.emit('workflow.execution.failed', {
        executionId: savedExecution.id,
        workflowId: id,
        organizationId,
        userId,
        error: error.message,
      });
    }

    await this.workflowExecutionRepository.save(savedExecution);

    // Also create an agent execution record
    const agentExecution = this.executionRepository.create({
      agentId: workflow.agentId,
      organizationId,
      workflowId: id,
      status: AiAgentExecutionStatus.COMPLETED,
      input: executeDto.input,
      output: savedExecution.output,
      executionTimeMs: savedExecution.executionTimeMs,
      costUsd: savedExecution.costUsd,
      completedAt: new Date(),
    });
    await this.executionRepository.save(agentExecution);

    return this.mapExecutionToResponse(savedExecution as any);
  }

  private async runWorkflowExecution(
    workflow: AiAgentWorkflow,
    executeDto: ExecuteWorkflowDto,
    execution: AiAgentWorkflowExecution,
  ): Promise<{
    output: Record<string, any>;
    stepOutputs: Record<string, any>;
    executionTimeMs: number;
    costUsd: number;
  }> {
    const startTime = Date.now();

    // Execute workflow definition steps
    const definition = workflow.definition as any;
    const steps = definition.steps || [];
    const stepOutputs: Record<string, any> = {};

    for (const step of steps) {
      // Execute each step - this is simplified
      stepOutputs[step.id] = {
        stepId: step.id,
        status: 'completed',
        output: { result: `Step ${step.id} completed` },
      };
    }

    return {
      output: { final: 'Workflow completed', steps: stepOutputs },
      stepOutputs,
      executionTimeMs: Date.now() - startTime,
      costUsd: 0.005,
    };
  }

  // ==================== MEMORY MANAGEMENT ====================

  async createMemory(
    agentId: string,
    createMemoryDto: CreateMemoryDto,
    organizationId: string,
  ): Promise<AiAgentMemory> {
    await this.getAgentEntity(agentId, organizationId);

    const memory = this.memoryRepository.create({
      ...createMemoryDto,
      agentId,
      organizationId,
      importance: createMemoryDto.importance || 1,
      accessCount: 0,
    });

    return this.memoryRepository.save(memory);
  }

  async getMemories(agentId: string, organizationId: string, type?: AiAgentMemoryType): Promise<AiAgentMemory[]> {
    const qb = this.memoryRepository.createQueryBuilder('memory')
      .where('memory.agentId = :agentId', { agentId })
      .andWhere('memory.organizationId = :organizationId', { organizationId })
      .andWhere('(memory.expiresAt IS NULL OR memory.expiresAt > :now)', { now: new Date() });

    if (type) {
      qb.andWhere('memory.type = :type', { type });
    }

    return qb.orderBy('memory.importance', 'DESC')
      .addOrderBy('memory.createdAt', 'DESC')
      .getMany();
  }

  async searchMemories(
    agentId: string,
    organizationId: string,
    query: string,
    limit: number = 10,
  ): Promise<AiAgentMemory[]> {
    // In production, this would use vector search
    return this.memoryRepository
      .createQueryBuilder('memory')
      .where('memory.agentId = :agentId', { agentId })
      .andWhere('memory.organizationId = :organizationId', { organizationId })
      .andWhere('memory.content::text ILIKE :query', { query: `%${query}%` })
      .orderBy('memory.importance', 'DESC')
      .limit(limit)
      .getMany();
  }

  async updateMemoryAccess(id: string): Promise<void> {
    await this.memoryRepository
      .createQueryBuilder()
      .update(AiAgentMemory)
      .set({
        accessCount: () => 'access_count + 1',
        lastAccessedAt: new Date(),
      })
      .where('id = :id', { id })
      .execute();
  }

  // ==================== TOOL MANAGEMENT ====================

  async createTool(
    agentId: string,
    createToolDto: CreateToolDto,
    organizationId: string,
  ): Promise<AiAgentTool> {
    await this.getAgentEntity(agentId, organizationId);

    const tool = this.toolRepository.create({
      ...createToolDto,
      agentId,
      enabled: true,
      usageCount: 0,
    });

    return this.toolRepository.save(tool);
  }

  async getTools(agentId: string, organizationId: string): Promise<AiAgentTool[]> {
    return this.toolRepository.find({
      where: { agentId, enabled: true },
      order: { usageCount: 'DESC' },
    });
  }

  async updateToolUsage(id: string): Promise<void> {
    await this.toolRepository
      .createQueryBuilder()
      .update(AiAgentTool)
      .set({
        usageCount: () => 'usage_count + 1',
        lastUsedAt: new Date(),
      })
      .where('id = :id', { id })
      .execute();
  }

  // ==================== CONVERSATION MANAGEMENT ====================

  async createConversation(
    createConversationDto: CreateConversationDto,
    organizationId: string,
    userId: string,
  ): Promise<ConversationResponseDto> {
    if (createConversationDto.agentId) {
      await this.getAgentEntity(createConversationDto.agentId, organizationId);
    }

    const conversation = this.conversationRepository.create({
      ...createConversationDto,
      organizationId,
      userId,
      status: AiAgentConversationStatus.ACTIVE,
      messageCount: 0,
      totalTokens: 0,
      totalCostUsd: 0,
    });

    const savedConversation = await this.conversationRepository.save(conversation);

    this.eventEmitter.emit('conversation.created', {
      conversationId: savedConversation.id,
      organizationId,
      userId,
      agentId: createConversationDto.agentId,
    });

    return this.mapConversationToResponse(savedConversation);
  }

  async getConversation(id: string, organizationId: string): Promise<ConversationResponseDto> {
    const conversation = await this.conversationRepository.findOne({
      where: { id, organizationId },
    });

    if (!conversation) {
      throw new NotFoundException(`Conversation ${id} not found`);
    }

    return this.mapConversationToResponse(conversation);
  }

  async getConversations(
    organizationId: string,
    userId: string,
    agentId?: string,
    page: number = 1,
    limit: number = 20,
  ): Promise<PaginatedResponseDto<ConversationResponseDto>> {
    const qb = this.conversationRepository.createQueryBuilder('conversation')
      .where('conversation.organizationId = :organizationId', { organizationId })
      .andWhere('conversation.userId = :userId', { userId })
      .andWhere('conversation.status != :deleted', { deleted: AiAgentConversationStatus.DELETED });

    if (agentId) {
      qb.andWhere('conversation.agentId = :agentId', { agentId });
    }

    qb.orderBy('conversation.lastMessageAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [conversations, total] = await qb.getManyAndCount();

    return {
      data: conversations.map(this.mapConversationToResponse),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async sendMessage(
    conversationId: string,
    sendMessageDto: SendMessageDto,
    organizationId: string,
    userId: string,
  ): Promise<MessageResponseDto> {
    const conversation = await this.conversationRepository.findOne({
      where: { id: conversationId, organizationId },
    });

    if (!conversation) {
      throw new NotFoundException(`Conversation ${conversationId} not found`);
    }

    if (conversation.userId !== userId) {
      throw new ForbiddenException('Not authorized to access this conversation');
    }

    // Save user message
    const userMessage = this.messageRepository.create({
      conversationId,
      organizationId,
      role: AiAgentMessageRole.USER,
      content: sendMessageDto.content,
      metadata: sendMessageDto.metadata,
    });

    await this.messageRepository.save(userMessage);

    // Update conversation
    conversation.messageCount += 1;
    conversation.lastMessageAt = new Date();
    await this.conversationRepository.save(conversation);

    // If there's an agent, execute it
    let assistantMessage: AiAgentMessage | null = null;

    if (conversation.agentId) {
      const execution = await this.executeAgent(
        conversation.agentId,
        {
          input: { message: sendMessageDto.content, conversationHistory: await this.getConversationHistory(conversationId) },
          conversationId,
        },
        organizationId,
        userId,
      );

      // Save assistant response
      assistantMessage = this.messageRepository.create({
        conversationId,
        organizationId,
        role: AiAgentMessageRole.ASSISTANT,
        content: JSON.stringify(execution.output),
        metadata: { executionId: execution.id },
        tokenCount: execution.tokenUsage?.totalTokens,
        costUsd: execution.costUsd,
      });

      await this.messageRepository.save(assistantMessage);

      conversation.messageCount += 1;
      conversation.totalTokens += execution.tokenUsage?.totalTokens || 0;
      conversation.totalCostUsd += execution.costUsd;
      conversation.lastMessageAt = new Date();
      await this.conversationRepository.save(conversation);
    }

    return this.mapMessageToResponse(assistantMessage || userMessage);
  }

  async getMessages(
    conversationId: string,
    organizationId: string,
    page: number = 1,
    limit: number = 50,
  ): Promise<PaginatedResponseDto<MessageResponseDto>> {
    const qb = this.messageRepository.createQueryBuilder('message')
      .where('message.conversationId = :conversationId', { conversationId })
      .andWhere('message.organizationId = :organizationId', { organizationId })
      .orderBy('message.createdAt', 'ASC')
      .skip((page - 1) * limit)
      .take(limit);

    const [messages, total] = await qb.getManyAndCount();

    return {
      data: messages.map(this.mapMessageToResponse),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  private async getConversationHistory(conversationId: string): Promise<any[]> {
    const messages = await this.messageRepository.find({
      where: { conversationId },
      order: { createdAt: 'ASC' },
      take: 20,
    });

    return messages.map(m => ({
      role: m.role,
      content: m.content,
    }));
  }

  // ==================== TEMPLATE MANAGEMENT ====================

  async createTemplate(
    createTemplateDto: CreateTemplateDto,
    organizationId: string,
    userId: string,
  ): Promise<AiAgentTemplate> {
    const template = this.templateRepository.create({
      ...createTemplateDto,
      organizationId,
      createdById: userId,
      isPublic: createTemplateDto.isPublic || false,
      usageCount: 0,
      rating: 0,
      reviewCount: 0,
    });

    return this.templateRepository.save(template);
  }

  async getTemplates(organizationId: string, category?: string, isPublic?: boolean): Promise<AiAgentTemplate[]> {
    const qb = this.templateRepository.createQueryBuilder('template')
      .where('(template.organizationId = :organizationId OR template.isPublic = true)', { organizationId });

    if (category) {
      qb.andWhere('template.category = :category', { category });
    }

    if (isPublic !== undefined) {
      qb.andWhere('template.isPublic = :isPublic', { isPublic });
    }

    return qb.orderBy('template.usageCount', 'DESC')
      .addOrderBy('template.rating', 'DESC')
      .getMany();
  }

  async useTemplate(templateId: string, organizationId: string, userId: string): Promise<AgentResponseDto> {
    const template = await this.templateRepository.findOne({
      where: { id: templateId },
    });

    if (!template) {
      throw new NotFoundException(`Template ${templateId} not found`);
    }

    if (!template.isPublic && template.organizationId !== organizationId) {
      throw new ForbiddenException('Not authorized to use this template');
    }

    template.usageCount += 1;
    await this.templateRepository.save(template);

    return this.createAgent(
      {
        name: `${template.name} (from template)`,
        description: template.description,
        type: template.agentType,
        configuration: template.configuration,
        tools: template.defaultTools,
        memoryConfig: template.defaultMemoryConfig,
        guardrails: template.defaultGuardrails,
      },
      organizationId,
      userId,
    );
  }

  // ==================== ANALYTICS ====================

  async getAnalytics(query: AnalyticsQueryDto, organizationId: string): Promise<AnalyticsResponseDto[]> {
    const { agentId, startDate, endDate, granularity = 'day' } = query;

    const qb = this.analyticsRepository.createQueryBuilder('analytics')
      .where('analytics.organizationId = :organizationId', { organizationId });

    if (agentId) {
      qb.andWhere('analytics.agentId = :agentId', { agentId });
    }

    if (startDate) {
      qb.andWhere('analytics.date >= :startDate', { startDate });
    }

    if (endDate) {
      qb.andWhere('analytics.date <= :endDate', { endDate });
    }

    return qb.orderBy('analytics.date', 'ASC').getMany();
  }

  async getAgentSummary(agentId: string, organizationId: string): Promise<any> {
    const agent = await this.getAgentEntity(agentId, organizationId);

    const executions = await this.executionRepository
      .createQueryBuilder('execution')
      .where('execution.agentId = :agentId', { agentId })
      .andWhere('execution.organizationId = :organizationId', { organizationId })
      .getMany();

    const totalExecutions = executions.length;
    const successfulExecutions = executions.filter(e => e.status === AiAgentExecutionStatus.COMPLETED).length;
    const failedExecutions = executions.filter(e => e.status === AiAgentExecutionStatus.FAILED).length;

    const avgExecutionTime = executions.length > 0
      ? executions.reduce((sum, e) => sum + Number(e.executionTimeMs), 0) / executions.length
      : 0;

    const totalCost = executions.reduce((sum, e) => sum + Number(e.costUsd), 0);

    const conversations = await this.conversationRepository.count({
      where: { agentId, organizationId },
    });

    return {
      agent: this.mapAgentToResponse(agent),
      stats: {
        totalExecutions,
        successfulExecutions,
        failedExecutions,
        successRate: totalExecutions > 0 ? (successfulExecutions / totalExecutions) * 100 : 0,
        avgExecutionTimeMs: avgExecutionTime,
        totalCostUsd: totalCost,
        totalConversations: conversations,
      },
    };
  }

  // ==================== HELPER METHODS ====================

  private async getAgentEntity(id: string, organizationId: string): Promise<AiAgent> {
    const agent = await this.agentRepository.findOne({
      where: { id, organizationId },
    });

    if (!agent) {
      throw new NotFoundException(`Agent ${id} not found`);
    }

    return agent;
  }

  private async initializeAgentMemories(agentId: string, organizationId: string): Promise<void> {
    // Create default system memory
    const systemMemory = this.memoryRepository.create({
      agentId,
      organizationId,
      type: AiAgentMemoryType.SEMANTIC,
      content: { type: 'system', description: 'Agent system memory' },
      importance: 10,
    });

    await this.memoryRepository.save(systemMemory);
  }

  private async updateAgentStats(
    agentId: string,
    success: boolean,
    executionTimeMs: number,
    costUsd: number,
  ): Promise<void> {
    await this.agentRepository
      .createQueryBuilder()
      .update(AiAgent)
      .set({
        executionCount: () => 'execution_count + 1',
        successCount: success ? () => 'success_count + 1' : () => 'success_count',
        errorCount: success ? () => 'error_count' : () => 'error_count + 1',
        averageExecutionTimeMs: () =>
          `CASE WHEN execution_count > 0 THEN ((average_execution_time_ms * execution_count) + ${executionTimeMs}) / (execution_count + 1) ELSE ${executionTimeMs} END`,
        totalCostUsd: () => `total_cost_usd + ${costUsd}`,
        lastExecutedAt: new Date(),
      })
      .where('id = :agentId', { agentId })
      .execute();
  }

  private async updateDailyAnalytics(agentId: string, organizationId: string): Promise<void> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const executions = await this.executionRepository.find({
      where: {
        agentId,
        organizationId,
        createdAt: Between(today, tomorrow),
      },
    });

    const analytics = this.analyticsRepository.create({
      agentId,
      organizationId,
      date: today,
      executionCount: executions.length,
      successCount: executions.filter(e => e.status === AiAgentExecutionStatus.COMPLETED).length,
      errorCount: executions.filter(e => e.status === AiAgentExecutionStatus.FAILED).length,
      averageExecutionTimeMs: executions.length > 0
        ? executions.reduce((sum, e) => sum + Number(e.executionTimeMs), 0) / executions.length
        : 0,
      totalCostUsd: executions.reduce((sum, e) => sum + Number(e.costUsd), 0),
      totalTokens: executions.reduce((sum, e) => sum + (e.tokenUsage?.totalTokens || 0), 0),
      uniqueUsers: new Set(executions.map(e => e.organizationId)).size,
      uniqueConversations: new Set(executions.filter(e => e.conversationId).map(e => e.conversationId)).size,
    });

    await this.analyticsRepository
      .createQueryBuilder()
      .insert()
      .into(AiAgentAnalytics)
      .values(analytics)
      .orUpdate(['execution_count', 'success_count', 'error_count', 'average_execution_time_ms', 'total_cost_usd', 'total_tokens', 'unique_users', 'unique_conversations'], ['agent_id', 'date'])
      .execute();
  }

  // ==================== MAPPING METHODS ====================

  private mapAgentToResponse(agent: AiAgent): AgentResponseDto {
    return {
      id: agent.id,
      name: agent.name,
      description: agent.description,
      type: agent.type,
      status: agent.status,
      organizationId: agent.organizationId,
      createdById: agent.createdById,
      capabilities: agent.capabilities,
      configuration: agent.configuration,
      systemPrompt: agent.systemPrompt,
      modelConfig: agent.modelConfig,
      tools: agent.tools,
      memoryConfig: agent.memoryConfig,
      guardrails: agent.guardrails,
      metadata: agent.metadata,
      version: agent.version,
      executionCount: agent.executionCount,
      successCount: agent.successCount,
      errorCount: agent.errorCount,
      averageExecutionTimeMs: Number(agent.averageExecutionTimeMs),
      totalCostUsd: Number(agent.totalCostUsd),
      lastExecutedAt: agent.lastExecutedAt,
      createdAt: agent.createdAt,
      updatedAt: agent.updatedAt,
    };
  }

  private mapExecutionToResponse(execution: AiAgentExecution): ExecutionResponseDto {
    return {
      id: execution.id,
      agentId: execution.agentId,
      organizationId: execution.organizationId,
      conversationId: execution.conversationId,
      workflowId: execution.workflowId,
      status: execution.status,
      input: execution.input,
      output: execution.output,
      intermediateSteps: execution.intermediateSteps,
      toolCalls: execution.toolCalls,
      error: execution.error,
      executionTimeMs: Number(execution.executionTimeMs),
      costUsd: Number(execution.costUsd),
      tokenUsage: execution.tokenUsage,
      metadata: execution.metadata,
      startedAt: execution.startedAt,
      completedAt: execution.completedAt,
      createdAt: execution.createdAt,
    };
  }

  private mapWorkflowToResponse(workflow: AiAgentWorkflow): WorkflowResponseDto {
    return {
      id: workflow.id,
      agentId: workflow.agentId,
      organizationId: workflow.organizationId,
      name: workflow.name,
      description: workflow.description,
      status: workflow.status,
      definition: workflow.definition,
      variables: workflow.variables,
      triggers: workflow.triggers,
      version: workflow.version,
      executionCount: workflow.executionCount,
      successCount: workflow.successCount,
      lastExecutedAt: workflow.lastExecutedAt,
      createdAt: workflow.createdAt,
      updatedAt: workflow.updatedAt,
    };
  }

  private mapConversationToResponse(conversation: AiAgentConversation): ConversationResponseDto {
    return {
      id: conversation.id,
      organizationId: conversation.organizationId,
      agentId: conversation.agentId,
      userId: conversation.userId,
      title: conversation.title,
      status: conversation.status,
      context: conversation.context,
      metadata: conversation.metadata,
      messageCount: conversation.messageCount,
      totalTokens: conversation.totalTokens,
      totalCostUsd: Number(conversation.totalCostUsd),
      lastMessageAt: conversation.lastMessageAt,
      createdAt: conversation.createdAt,
      updatedAt: conversation.updatedAt,
    };
  }

  private mapMessageToResponse(message: AiAgentMessage): MessageResponseDto {
    return {
      id: message.id,
      conversationId: message.conversationId,
      organizationId: message.organizationId,
      role: message.role,
      content: message.content,
      toolCalls: message.toolCalls,
      toolResults: message.toolResults,
      metadata: message.metadata,
      tokenCount: message.tokenCount,
      costUsd: Number(message.costUsd),
      createdAt: message.createdAt,
    };
  }

  // ==================== SCHEDULED TASKS ====================

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async cleanupOldData(): Promise<void> {
    this.logger.log('Running daily cleanup of old data...');

    // Clean up old executions (older than 90 days)
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - 90);

    await this.executionRepository
      .createQueryBuilder()
      .delete()
      .where('createdAt < :cutoffDate', { cutoffDate })
      .andWhere('status IN (:...statuses)', { statuses: [AiAgentExecutionStatus.COMPLETED, AiAgentExecutionStatus.FAILED, AiAgentExecutionStatus.CANCELLED] })
      .execute();

    // Clean up expired memories
    await this.memoryRepository
      .createQueryBuilder()
      .delete()
      .where('expiresAt IS NOT NULL')
      .andWhere('expiresAt < :now', { now: new Date() })
      .execute();

    this.logger.log('Daily cleanup completed');
  }

  @Cron(CronExpression.EVERY_HOUR)
  async updateAnalytics(): Promise<void> {
    // This would update real-time analytics
    this.logger.debug('Updating real-time analytics...');
  }

  // ==================== COLLABORATION DELEGATION ====================

  async createCollaboration(dto: {
    participant1Id: string;
    participant2Id: string;
    organizationId: string;
  }) {
    const participants = [
      dto.participant1Id ? { agentId: dto.participant1Id, role: AgentRole.COORDINATOR, order: 0 } : null,
      dto.participant2Id ? { agentId: dto.participant2Id, role: AgentRole.EXECUTOR, order: 1 } : null,
    ].filter((p): p is { agentId: string; role: AgentRole; order: number } => Boolean(p));

    return this.collaborationService.createCollaboration(
      {
        name: `Collaboration ${new Date().toISOString()}`,
        type: CollaborationType.SEQUENTIAL,
        participants,
      },
      dto.organizationId,
      dto.participant1Id || 'system',
    );
  }

  async getCollaboration(sessionId: string, organizationId: string) {
    return this.collaborationService.getCollaboration(sessionId, organizationId);
  }
}