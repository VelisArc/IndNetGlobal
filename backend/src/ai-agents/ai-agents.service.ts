import { forwardRef, Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, LessThan } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Agent, AgentType, AgentStatus, AgentCapability } from './entities/agent.entity';
import { AgentExecution, AgentExecutionStatus, ExecutionTrigger } from './entities/agent-execution.entity';
import { AgentStep, StepStatus, StepType } from './entities/agent-step.entity';
import { AgentTemplate, TemplateCategory } from './entities/agent-template.entity';
import { AgentTool, ToolCategory, ToolStatus } from './entities/agent-tool.entity';
import { AgentMemory, MemoryType, MemoryScope } from './entities/agent-memory.entity';
import { AgentMessage, MessageType, MessagePriority } from './entities/agent-message.entity';
import { AgentWorkflow, WorkflowStatus, WorkflowTrigger } from './entities/agent-workflow.entity';
import { AgentWorkflowStep, WorkflowStepStatus, StepExecutionMode } from './entities/agent-workflow-step.entity';
import { AgentMarketplaceListing, ListingStatus, PricingModel } from './entities/agent-marketplace-listing.entity';
import { AgentOrchestratorService } from './agent-orchestrator.service';
import { AgentRegistryService } from './agent-registry.service';
import { AgentMemoryService } from './agent-memory.service';
import { AgentToolsService } from './agent-tools.service';
import { AgentCommunicationService } from './agent-communication.service';
import { AgentMonitoringService } from './agent-monitoring.service';
import { AgentMarketplaceService } from './agent-marketplace.service';

@Injectable()
export class AiAgentsService implements OnModuleInit {
  private readonly logger = new Logger(AiAgentsService.name);

  constructor(
    @InjectRepository(Agent)
    private readonly agentRepository: Repository<Agent>,
    @InjectRepository(AgentExecution)
    private readonly executionRepository: Repository<AgentExecution>,
    @InjectRepository(AgentStep)
    private readonly stepRepository: Repository<AgentStep>,
    @InjectRepository(AgentTemplate)
    private readonly templateRepository: Repository<AgentTemplate>,
    @InjectRepository(AgentTool)
    private readonly toolRepository: Repository<AgentTool>,
    @InjectRepository(AgentMemory)
    private readonly memoryRepository: Repository<AgentMemory>,
    @InjectRepository(AgentMessage)
    private readonly messageRepository: Repository<AgentMessage>,
    @InjectRepository(AgentWorkflow)
    private readonly workflowRepository: Repository<AgentWorkflow>,
    @InjectRepository(AgentWorkflowStep)
    private readonly workflowStepRepository: Repository<AgentWorkflowStep>,
    @InjectRepository(AgentMarketplaceListing)
    private readonly marketplaceRepository: Repository<AgentMarketplaceListing>,
    private readonly orchestrator: AgentOrchestratorService,
    private readonly registry: AgentRegistryService,
    private readonly memoryService: AgentMemoryService,
    private readonly toolsService: AgentToolsService,
    private readonly communication: AgentCommunicationService,
    private readonly monitoring: AgentMonitoringService,
    @Inject(forwardRef(() => AgentMarketplaceService))
    private readonly marketplace: AgentMarketplaceService,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async onModuleInit() {
    this.logger.log('AI Agents Service initialized');
  }

  // ============ AGENT MANAGEMENT ============

  async createAgent(data: {
    organizationId: string;
    createdBy: string;
    name: string;
    description?: string;
    type: AgentType;
    capabilities: AgentCapability[];
    systemPrompt?: string;
    personality?: any;
    goals?: any[];
    constraints?: any[];
    tools?: any[];
    knowledgeBases?: any[];
    memoryConfig?: any;
    learningConfig?: any;
    communicationConfig?: any;
    executionConfig?: any;
    securityConfig?: any;
    monitoringConfig?: any;
    templateId?: string;
    metadata?: Record<string, any>;
  }): Promise<Agent> {
    const agent = this.agentRepository.create({
      id: randomUUID(),
      organizationId: data.organizationId,
      createdBy: data.createdBy,
      name: data.name,
      description: data.description,
      type: data.type,
      capabilities: data.capabilities,
      systemPrompt: data.systemPrompt,
      personality: data.personality,
      goals: data.goals,
      constraints: data.constraints,
      tools: data.tools,
      knowledgeBases: data.knowledgeBases,
      memoryConfig: data.memoryConfig,
      learningConfig: data.learningConfig,
      communicationConfig: data.communicationConfig,
      executionConfig: data.executionConfig,
      securityConfig: data.securityConfig,
      monitoringConfig: data.monitoringConfig,
      templateId: data.templateId,
      metadata: data.metadata,
      status: AgentStatus.DRAFT,
    });

    const saved = await this.agentRepository.save(agent);

    // Register agent
    await this.registry.registerAgent(saved);

    this.eventEmitter.emit('agent.created', { agentId: saved.id });
    return saved;
  }

  async getAgent(id: string): Promise<Agent | null> {
    return this.agentRepository.findOne({ where: { id } });
  }

  async listAgents(organizationId: string, filters?: {
    status?: AgentStatus;
    type?: AgentType;
    createdBy?: string;
    limit?: number;
    offset?: number;
  }): Promise<Agent[]> {
    const query = this.agentRepository.createQueryBuilder('a')
      .where('a.organizationId = :organizationId', { organizationId });

    if (filters?.status) query.andWhere('a.status = :status', { status: filters.status });
    if (filters?.type) query.andWhere('a.type = :type', { type: filters.type });
    if (filters?.createdBy) query.andWhere('a.createdBy = :createdBy', { createdBy: filters.createdBy });

    query.orderBy('a.createdAt', 'DESC');
    if (filters?.limit) query.limit(filters.limit);
    if (filters?.offset) query.offset(filters.offset);

    return query.getMany();
  }

  async updateAgent(id: string, updates: Partial<Agent>): Promise<Agent> {
    await this.agentRepository.update(id, updates);
    const agent = await this.getAgent(id);

    // Re-register if config changed
    if (updates.tools || updates.capabilities || updates.executionConfig) {
      await this.registry.registerAgent(agent!);
    }

    return agent!;
  }

  async deleteAgent(id: string): Promise<void> {
    await this.registry.unregisterAgent(id);
    await this.agentRepository.delete(id);
    this.eventEmitter.emit('agent.deleted', { agentId: id });
  }

  async deployAgent(id: string): Promise<Agent> {
    const agent = await this.getAgent(id);
    if (!agent) throw new Error('Agent not found');

    agent.status = AgentStatus.ACTIVE;
    agent.deployedAt = new Date();
    await this.agentRepository.save(agent);

    await this.orchestrator.deployAgent(agent);
    this.eventEmitter.emit('agent.deployed', { agentId: id });
    return agent;
  }

  async undeployAgent(id: string): Promise<Agent> {
    const agent = await this.getAgent(id);
    if (!agent) throw new Error('Agent not found');

    agent.status = AgentStatus.INACTIVE;
    await this.agentRepository.save(agent);

    await this.orchestrator.undeployAgent(agent);
    this.eventEmitter.emit('agent.undeployed', { agentId: id });
    return agent;
  }

  // ============ AGENT EXECUTION ============

  async executeAgent(data: {
    agentId: string;
    input: Record<string, any>;
    parameters?: Record<string, any>;
    trigger?: ExecutionTrigger;
    triggeredBy: string;
    context?: Record<string, any>;
  }): Promise<AgentExecution> {
    const agent = await this.getAgent(data.agentId);
    if (!agent) throw new Error('Agent not found');

    if (agent.status !== AgentStatus.ACTIVE) {
      throw new Error('Agent is not active');
    }

    const execution = this.executionRepository.create({
      id: randomUUID(),
      agentId: data.agentId,
      executionId: `exec-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      trigger: data.trigger || ExecutionTrigger.API,
      input: data.input,
      parameters: data.parameters,
      context: data.context,
      triggeredBy: data.triggeredBy,
      status: AgentExecutionStatus.PENDING,
    });

    const saved = await this.executionRepository.save(execution);

    // Execute asynchronously
    this.executeAgentAsync(saved.id);

    return saved;
  }

  private async executeAgentAsync(executionId: string): Promise<void> {
    const execution = await this.executionRepository.findOne({ where: { id: executionId } });
    if (!execution) return;

    execution.status = AgentExecutionStatus.RUNNING;
    execution.startedAt = new Date();
    await this.executionRepository.save(execution);

    try {
      const result = await this.orchestrator.execute(execution);

      execution.status = AgentExecutionStatus.COMPLETED;
      execution.output = result.output;
      execution.completedAt = new Date();
      execution.durationMs = (execution.completedAt.getTime() - execution.startedAt.getTime()).toString();
      execution.steps = result.steps;
      execution.metrics = result.metrics;
      execution.resourceUsage = result.resourceUsage;
      execution.costAnalysis = result.costAnalysis;

      await this.executionRepository.save(execution);
      this.eventEmitter.emit('execution.completed', { executionId });
    } catch (error) {
      execution.status = AgentExecutionStatus.FAILED;
      execution.error = error.message;
      execution.errorDetails = {
        code: error.code || 'EXECUTION_FAILED',
        message: error.message,
        stackTrace: error.stack,
        recoverable: false,
        suggestedActions: [],
        relatedErrors: [],
      };
      execution.completedAt = new Date();
      await this.executionRepository.save(execution);

      this.eventEmitter.emit('execution.failed', { executionId, error: error.message });
    }
  }

  async getExecution(id: string): Promise<AgentExecution | null> {
    return this.executionRepository.findOne({ where: { id } });
  }

  async listExecutions(agentId: string, filters?: {
    status?: AgentExecutionStatus;
    limit?: number;
    offset?: number;
  }): Promise<AgentExecution[]> {
    const query = this.executionRepository.createQueryBuilder('e')
      .where('e.agentId = :agentId', { agentId });

    if (filters?.status) query.andWhere('e.status = :status', { status: filters.status });
    query.orderBy('e.createdAt', 'DESC');
    if (filters?.limit) query.limit(filters.limit);
    if (filters?.offset) query.offset(filters.offset);

    return query.getMany();
  }

  // ============ AGENT TEMPLATES ============

  async createTemplate(data: {
    organizationId?: string;
    createdBy: string;
    name: string;
    category: TemplateCategory;
    description?: string;
    agentConfig: any;
    defaultParameters?: Record<string, any>;
    parameterSchema?: any[];
    exampleInputs?: any[];
    exampleOutputs?: any[];
    testCases?: any[];
    documentation?: any;
    requirements?: any;
    dependencies?: any[];
    tags?: string[];
  }): Promise<AgentTemplate> {
    const template = this.templateRepository.create({
      id: randomUUID(),
      organizationId: data.organizationId,
      createdBy: data.createdBy,
      name: data.name,
      description: data.description,
      category: data.category,
      agentConfig: data.agentConfig,
      defaultParameters: data.defaultParameters,
      parameterSchema: data.parameterSchema,
      exampleInputs: data.exampleInputs,
      exampleOutputs: data.exampleOutputs,
      testCases: data.testCases,
      documentation: data.documentation,
      requirements: data.requirements,
      dependencies: data.dependencies,
      tags: data.tags,
      status: 'draft',
    });

    return this.templateRepository.save(template);
  }

  async getTemplate(id: string): Promise<AgentTemplate | null> {
    return this.templateRepository.findOne({ where: { id } });
  }

  async listTemplates(filters?: {
    category?: TemplateCategory;
    status?: string;
    createdBy?: string;
    organizationId?: string;
    limit?: number;
    offset?: number;
  }): Promise<AgentTemplate[]> {
    const query = this.templateRepository.createQueryBuilder('t');

    if (filters?.category) query.andWhere('t.category = :category', { category: filters.category });
    if (filters?.status) query.andWhere('t.status = :status', { status: filters.status });
    if (filters?.createdBy) query.andWhere('t.createdBy = :createdBy', { createdBy: filters.createdBy });
    if (filters?.organizationId) query.andWhere('t.organizationId = :organizationId', { organizationId: filters.organizationId });

    query.orderBy('t.createdAt', 'DESC');
    if (filters?.limit) query.limit(filters.limit);
    if (filters?.offset) query.offset(filters.offset);

    return query.getMany();
  }

  async createAgentFromTemplate(data: {
    templateId: string;
    organizationId: string;
    createdBy: string;
    name: string;
    parameters: Record<string, any>;
    overrides?: Partial<any>;
  }): Promise<Agent> {
    const template = await this.getTemplate(data.templateId);
    if (!template) throw new Error('Template not found');

    const agentConfig = { ...template.agentConfig, ...data.overrides };

    return this.createAgent({
      organizationId: data.organizationId,
      createdBy: data.createdBy,
      name: data.name,
      type: (agentConfig.type || AgentType.AUTONOMOUS) as AgentType,
      capabilities: (agentConfig.capabilities || []) as AgentCapability[],
      systemPrompt: agentConfig.systemPrompt,
      personality: agentConfig.personality,
      goals: agentConfig.goals,
      constraints: agentConfig.constraints,
      tools: agentConfig.tools,
      knowledgeBases: agentConfig.knowledgeBases,
      memoryConfig: agentConfig.memoryConfig,
      learningConfig: agentConfig.learningConfig,
      communicationConfig: agentConfig.communicationConfig,
      executionConfig: agentConfig.executionConfig,
      securityConfig: agentConfig.securityConfig,
      monitoringConfig: agentConfig.monitoringConfig,
      templateId: data.templateId,
    });
  }

  // ============ AGENT TOOLS ============

  async registerTool(data: {
    organizationId?: string;
    createdBy: string;
    name: string;
    category: ToolCategory;
    description?: string;
    schema: any;
    implementation?: any;
    configuration?: any;
    permissions?: any[];
    rateLimits?: any[];
    authentication?: any;
    errorHandling?: any;
    monitoring?: any;
    testing?: any;
    documentation?: any;
    examples?: any[];
    tags?: string[];
  }): Promise<AgentTool> {
    const tool = this.toolRepository.create({
      id: randomUUID(),
      organizationId: data.organizationId,
      createdBy: data.createdBy,
      name: data.name,
      category: data.category,
      description: data.description,
      schema: data.schema,
      implementation: data.implementation,
      configuration: data.configuration,
      permissions: data.permissions,
      rateLimits: data.rateLimits,
      authentication: data.authentication,
      errorHandling: data.errorHandling,
      monitoring: data.monitoring,
      testing: data.testing,
      documentation: data.documentation,
      examples: data.examples,
      tags: data.tags,
      status: ToolStatus.ACTIVE,
    });

    const saved = await this.toolRepository.save(tool);
    await this.toolsService.registerTool(saved);
    return saved;
  }

  async getTool(id: string): Promise<AgentTool | null> {
    return this.toolRepository.findOne({ where: { id } });
  }

  async listTools(filters?: {
    category?: ToolCategory;
    status?: ToolStatus;
    createdBy?: string;
    organizationId?: string;
    limit?: number;
    offset?: number;
  }): Promise<AgentTool[]> {
    const query = this.toolRepository.createQueryBuilder('t');

    if (filters?.category) query.andWhere('t.category = :category', { category: filters.category });
    if (filters?.status) query.andWhere('t.status = :status', { status: filters.status });
    if (filters?.createdBy) query.andWhere('t.createdBy = :createdBy', { createdBy: filters.createdBy });
    if (filters?.organizationId) query.andWhere('t.organizationId = :organizationId', { organizationId: filters.organizationId });

    query.orderBy('t.createdAt', 'DESC');
    if (filters?.limit) query.limit(filters.limit);
    if (filters?.offset) query.offset(filters.offset);

    return query.getMany();
  }

  async executeTool(data: {
    toolId: string;
    input: Record<string, any>;
    context?: Record<string, any>;
    timeout?: number;
  }): Promise<any> {
    return this.toolsService.executeTool({
      toolId: data.toolId,
      input: data.input,
      context: data.context,
      timeout: data.timeout,
    });
  }

  // ============ AGENT MEMORY ============

  async storeMemory(data: {
    agentId: string;
    type: MemoryType;
    scope: MemoryScope;
    key: string;
    value: any;
    importance?: number;
    confidence?: number;
    metadata?: any;
    tags?: string[];
    ttl?: number;
  }): Promise<any> {
    return this.memoryService.store(data);
  }

  async retrieveMemory(data: {
    agentId: string;
    query: string;
    type?: MemoryType;
    limit?: number;
    threshold?: number;
  }): Promise<any[]> {
    const result = await this.memoryService.retrieve(data);
    return result.memories;
  }

  async consolidateMemory(data: {
    agentId: string;
    types?: MemoryType[];
    minImportance?: number;
    maxAge?: number;
    strategy?: 'importance' | 'recency' | 'frequency' | 'custom';
  }): Promise<any> {
    return this.memoryService.consolidate(data);
  }

  async getMemoryStats(agentId: string): Promise<any> {
    return this.memoryService.getStats(agentId);
  }

  // ============ AGENT COMMUNICATION ============

  async sendMessage(data: {
    fromAgentId: string;
    toAgentId: string;
    type: MessageType;
    priority?: MessagePriority;
    payload: any;
    conversationId?: string;
    headers?: Record<string, string>;
    requiresAck?: boolean;
    ttl?: number;
    triggeredBy?: string;
  }): Promise<any> {
    const { triggeredBy, ...message } = data;
    return this.communication.sendMessage({
      ...message,
      headers: triggeredBy ? { ...message.headers, 'x-triggered-by': triggeredBy } : message.headers,
    });
  }

  async broadcastMessage(data: {
    fromAgentId: string;
    agentIds: string[];
    type: MessageType;
    payload: any;
    priority?: MessagePriority;
  }): Promise<void> {
    await this.communication.broadcast(data);
  }

  // ============ AGENT WORKFLOWS ============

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
    createdBy?: string;
  }): Promise<any> {
    const { createdBy, ...workflow } = data;
    return this.orchestrator.createWorkflow({ ...workflow, metadata: createdBy ? { createdBy } : undefined });
  }

  async executeWorkflow(data: {
    workflowId: string;
    parameters?: Record<string, any>;
    triggeredBy: string;
    trigger?: WorkflowTrigger;
  }): Promise<any> {
    return this.orchestrator.executeWorkflow(data);
  }

  async runWorkflow(data: {
    workflowId: string;
    parameters?: Record<string, any>;
    triggeredBy: string;
    trigger?: WorkflowTrigger;
  }): Promise<any> {
    return this.executeWorkflow(data);
  }

  async getStats(organizationId: string): Promise<Record<string, number>> {
    const [agents, activeAgents, executions, runningExecutions, workflows, tools] = await Promise.all([
      this.agentRepository.count({ where: { organizationId } }),
      this.agentRepository.count({ where: { organizationId, status: AgentStatus.ACTIVE } }),
      this.executionRepository.count({ where: { agent: { organizationId } as any } }),
      this.executionRepository.count({ where: { agent: { organizationId } as any, status: AgentExecutionStatus.RUNNING } }),
      this.workflowRepository.count({ where: { organizationId } }),
      this.toolRepository.count({ where: { organizationId } }),
    ]);
    return { agents, activeAgents, executions, runningExecutions, workflows, tools };
  }

  // ============ MARKETPLACE ============

  async publishToMarketplace(data: {
    publisherId: string;
    name: string;
    version: string;
    description: string;
    category: string;
    pricingModel: PricingModel;
    pricing: any;
    agentTemplateId?: string;
    agentConfig?: any;
    requirements?: any;
    screenshots?: any[];
    videos?: any[];
    documentation?: any[];
    changelog?: any[];
  }): Promise<any> {
    return this.marketplace.publish(data);
  }

  async searchMarketplace(filters: {
    query?: string;
    category?: string;
    pricingModel?: PricingModel;
    minRating?: number;
    tags?: string[];
    limit?: number;
    offset?: number;
  }): Promise<any[]> {
    return this.marketplace.search(filters);
  }

  async installFromMarketplace(data: {
    listingId: string;
    organizationId: string;
    installedBy: string;
    parameters?: Record<string, any>;
  }): Promise<any> {
    const result = await this.marketplace.install(data);
    if (!result.agent) throw new Error(result.message || 'Marketplace installation did not create an agent');
    return result.agent;
  }

  // ============ MONITORING ============

  async getAgentHealth(agentId: string): Promise<any> {
    return this.monitoring.getHealth(agentId);
  }

  async getAgentMetrics(agentId: string, from: Date, to: Date): Promise<any> {
    return this.monitoring.getAgentMetrics(agentId, from, to);
  }

  async getSystemHealth(): Promise<any> {
    const [
      totalAgents,
      activeAgents,
      runningExecutions,
      failedExecutions,
      avgLatency,
      totalExecutions,
      successRate,
    ] = await Promise.all([
      this.agentRepository.count(),
      this.agentRepository.count({ where: { status: AgentStatus.ACTIVE } }),
      this.executionRepository.count({ where: { status: AgentExecutionStatus.RUNNING } }),
      this.executionRepository.count({ where: { status: AgentExecutionStatus.FAILED } }),
      this.executionRepository
        .createQueryBuilder('e')
        .where('e.status = :status', { status: AgentExecutionStatus.COMPLETED })
        .select('AVG(CAST(e.durationMs AS FLOAT))', 'avg')
        .getRawOne(),
      this.executionRepository.count(),
      this.executionRepository
        .createQueryBuilder('e')
        .where('e.status = :status', { status: AgentExecutionStatus.COMPLETED })
        .getCount().then(completed => totalExecutions > 0 ? completed / totalExecutions : 0),
    ]);

    return {
      totalAgents,
      activeAgents,
      runningExecutions,
      failedExecutions,
      avgLatencyMs: avgLatency?.avg || 0,
      totalExecutions,
      successRate,
    };
  }

  // ============ SCHEDULED TASKS ============

  @Cron(CronExpression.EVERY_5_MINUTES)
  async checkAgentHealth() {
    const agents = await this.agentRepository.find({ where: { status: AgentStatus.ACTIVE } });

    for (const agent of agents) {
      await this.monitoring.checkHealth(agent.id);
    }
  }

  @Cron(CronExpression.EVERY_HOUR)
  async cleanupOldExecutions() {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    await this.executionRepository.delete({
      status: In([AgentExecutionStatus.COMPLETED, AgentExecutionStatus.FAILED, AgentExecutionStatus.CANCELLED]),
      createdAt: LessThan(thirtyDaysAgo),
    });
  }

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async cleanupOldMessages() {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    await this.messageRepository.delete({
      createdAt: { $lt: thirtyDaysAgo } as any,
    });
  }
}
