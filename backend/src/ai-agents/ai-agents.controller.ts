import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  UseGuards,
  ForbiddenException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiParam, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../iam/entities/user.entity';
import { AiAgentsService } from './ai-agents.service';
import { AgentOrchestratorService } from './agent-orchestrator.service';
import { AgentRegistryService } from './agent-registry.service';
import { AgentToolsService } from './agent-tools.service';
import { AgentMemoryService } from './agent-memory.service';
import { AgentCommunicationService } from './agent-communication.service';
import { AgentMonitoringService } from './agent-monitoring.service';
import { AgentMarketplaceService } from './agent-marketplace.service';
import {
  Agent,
  AgentType,
  AgentStatus,
  AgentCapability,
} from './entities/agent.entity';
import { AgentExecution, AgentExecutionStatus, ExecutionTrigger } from './entities/agent-execution.entity';
import { AgentTemplate, TemplateCategory } from './entities/agent-template.entity';
import { AgentTool, ToolCategory, ToolStatus } from './entities/agent-tool.entity';
import { AgentMemory, MemoryType, MemoryScope } from './entities/agent-memory.entity';
import { AgentMessage, MessageType, MessagePriority } from './entities/agent-message.entity';
import { AgentWorkflow, WorkflowStatus, WorkflowTrigger } from './entities/agent-workflow.entity';
import { AgentMarketplaceListing, ListingStatus, PricingModel } from './entities/agent-marketplace-listing.entity';

interface Actor {
  id: string;
  organization_id: string;
  role: string;
  first_name?: string;
  last_name?: string;
}

@ApiTags('ai-agents')
@ApiBearerAuth()
@Controller('api/v1/private/ai-agents')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class AiAgentsController {
  constructor(
    private readonly aiAgentsService: AiAgentsService,
    private readonly orchestrator: AgentOrchestratorService,
    private readonly registry: AgentRegistryService,
    private readonly toolsService: AgentToolsService,
    private readonly memoryService: AgentMemoryService,
    private readonly communication: AgentCommunicationService,
    private readonly monitoring: AgentMonitoringService,
    private readonly marketplace: AgentMarketplaceService,
  ) {}

  private getActor(user: User): Actor {
    return {
      id: user.id,
      organization_id: user.organization_id,
      role: user.role,
      first_name: user.first_name,
      last_name: user.last_name,
    };
  }

  // ============ AGENTS ============

  @Post('agents')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'ai_admin', 'ai_operator')
  @ApiOperation({ summary: 'Create AI agent' })
  async createAgent(
    @CurrentUser() user: User,
    @Body() dto: {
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
    }
  ) {
    return this.aiAgentsService.createAgent({
      ...dto,
      organizationId: this.getActor(user).organization_id,
      createdBy: this.getActor(user).id,
    });
  }

  @Get('agents')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'ai_admin', 'ai_operator', 'ai_viewer')
  @ApiOperation({ summary: 'List AI agents' })
  @ApiQuery({ name: 'status', required: false, enum: AgentStatus })
  @ApiQuery({ name: 'type', required: false, enum: AgentType })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  async listAgents(
    @CurrentUser() user: User,
    @Query() query: {
      status?: AgentStatus;
      type?: AgentType;
      limit?: number;
      offset?: number;
    }
  ) {
    return this.aiAgentsService.listAgents(this.getActor(user).organization_id, query);
  }

  @Get('agents/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'ai_admin', 'ai_operator', 'ai_viewer')
  @ApiOperation({ summary: 'Get agent details' })
  @ApiParam({ name: 'id', description: 'Agent ID' })
  async getAgent(@Param('id') id: string) {
    return this.aiAgentsService.getAgent(id);
  }

  @Put('agents/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'ai_admin', 'ai_operator')
  @ApiOperation({ summary: 'Update agent' })
  @ApiParam({ name: 'id', description: 'Agent ID' })
  async updateAgent(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: Partial<any>
  ) {
    return this.aiAgentsService.updateAgent(id, dto);
  }

  @Post('agents/:id/deploy')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'ai_admin', 'ai_operator')
  @ApiOperation({ summary: 'Deploy agent' })
  @ApiParam({ name: 'id', description: 'Agent ID' })
  @HttpCode(HttpStatus.OK)
  async deployAgent(@Param('id') id: string) {
    return this.aiAgentsService.deployAgent(id);
  }

  @Post('agents/:id/undeploy')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'ai_admin', 'ai_operator')
  @ApiOperation({ summary: 'Undeploy agent' })
  @ApiParam({ name: 'id', description: 'Agent ID' })
  @HttpCode(HttpStatus.OK)
  async undeployAgent(@Param('id') id: string) {
    return this.aiAgentsService.undeployAgent(id);
  }

  @Delete('agents/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'ai_admin')
  @ApiOperation({ summary: 'Delete agent' })
  @ApiParam({ name: 'id', description: 'Agent ID' })
  @HttpCode(HttpStatus.OK)
  async deleteAgent(@Param('id') id: string) {
    return this.aiAgentsService.deleteAgent(id);
  }

  @Post('agents/from-template')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'ai_admin', 'ai_operator')
  @ApiOperation({ summary: 'Create agent from template' })
  async createAgentFromTemplate(
    @CurrentUser() user: User,
    @Body() dto: {
      templateId: string;
      name: string;
      parameters: Record<string, any>;
      overrides?: any;
    }
  ) {
    return this.aiAgentsService.createAgentFromTemplate({
      ...dto,
      organizationId: this.getActor(user).organization_id,
      createdBy: this.getActor(user).id,
    });
  }

  // ============ AGENT EXECUTION ============

  @Post('agents/:id/execute')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'ai_admin', 'ai_operator', 'ai_user')
  @ApiOperation({ summary: 'Execute agent' })
  @ApiParam({ name: 'id', description: 'Agent ID' })
  @HttpCode(HttpStatus.OK)
  async executeAgent(
    @CurrentUser() user: User,
    @Param('id') agentId: string,
    @Body() dto: {
      input: Record<string, any>;
      parameters?: Record<string, any>;
      trigger?: ExecutionTrigger;
      context?: Record<string, any>;
    }
  ) {
    return this.aiAgentsService.executeAgent({
      ...dto,
      agentId,
      triggeredBy: this.getActor(user).id,
    });
  }

  @Get('executions')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'ai_admin', 'ai_operator', 'ai_viewer')
  @ApiOperation({ summary: 'List executions' })
  @ApiQuery({ name: 'agentId', required: true })
  @ApiQuery({ name: 'status', required: false, enum: ['pending', 'running', 'completed', 'failed'] })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  async listExecutions(
    @Query('agentId') agentId: string,
    @Query() query: { status?: AgentExecutionStatus; limit?: number; offset?: number }
  ) {
    return this.aiAgentsService.listExecutions(agentId, query);
  }

  @Get('executions/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'ai_admin', 'ai_operator', 'ai_viewer')
  @ApiOperation({ summary: 'Get execution details' })
  @ApiParam({ name: 'id', description: 'Execution ID' })
  async getExecution(@Param('id') id: string) {
    return this.aiAgentsService.getExecution(id);
  }

  // ============ AGENT TEMPLATES ============

  @Post('templates')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'ai_admin')
  @ApiOperation({ summary: 'Create agent template' })
  async createTemplate(
    @CurrentUser() user: User,
    @Body() dto: {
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
    }
  ) {
    return this.aiAgentsService.createTemplate({
      ...dto,
      organizationId: this.getActor(user).organization_id,
      createdBy: this.getActor(user).id,
    });
  }

  @Get('templates')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'ai_admin', 'ai_operator', 'ai_viewer')
  @ApiOperation({ summary: 'List agent templates' })
  @ApiQuery({ name: 'category', required: false, enum: TemplateCategory })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  async listTemplates(
    @CurrentUser() user: User,
    @Query() query: { category?: TemplateCategory; status?: string; limit?: number; offset?: number }
  ) {
    return this.aiAgentsService.listTemplates(query);
  }

  @Get('templates/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'ai_admin', 'ai_operator', 'ai_viewer')
  @ApiOperation({ summary: 'Get template details' })
  @ApiParam({ name: 'id', description: 'Template ID' })
  async getTemplate(@Param('id') id: string) {
    return this.aiAgentsService.getTemplate(id);
  }

  // ============ AGENT TOOLS ============

  @Post('tools')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'ai_admin', 'ai_operator')
  @ApiOperation({ summary: 'Register tool' })
  async registerTool(
    @CurrentUser() user: User,
    @Body() dto: {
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
    }
  ) {
    return this.aiAgentsService.registerTool({
      ...dto,
      organizationId: this.getActor(user).organization_id,
      createdBy: this.getActor(user).id,
    });
  }

  @Get('tools')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'ai_admin', 'ai_operator', 'ai_viewer')
  @ApiOperation({ summary: 'List tools' })
  @ApiQuery({ name: 'category', required: false, enum: ToolCategory })
  @ApiQuery({ name: 'status', required: false, enum: ToolStatus })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  async listTools(
    @CurrentUser() user: User,
    @Query() query: { category?: ToolCategory; status?: ToolStatus; limit?: number; offset?: number }
  ) {
    return this.aiAgentsService.listTools(query);
  }

  @Get('tools/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'ai_admin', 'ai_operator', 'ai_viewer')
  @ApiOperation({ summary: 'Get tool details' })
  @ApiParam({ name: 'id', description: 'Tool ID' })
  async getTool(@Param('id') id: string) {
    return this.aiAgentsService.getTool(id);
  }

  @Post('tools/:id/execute')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'ai_admin', 'ai_operator', 'ai_user')
  @ApiOperation({ summary: 'Execute tool' })
  @ApiParam({ name: 'id', description: 'Tool ID' })
  @HttpCode(HttpStatus.OK)
  async executeTool(
    @CurrentUser() user: User,
    @Param('id') toolId: string,
    @Body() dto: {
      input: Record<string, any>;
      context?: Record<string, any>;
      timeout?: number;
    }
  ) {
    return this.aiAgentsService.executeTool({
      ...dto,
      toolId,
    });
  }

  @Get('tools/:id/metrics')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'ai_admin', 'ai_operator', 'ai_viewer')
  @ApiOperation({ summary: 'Get tool metrics' })
  @ApiParam({ name: 'id', description: 'Tool ID' })
  @ApiQuery({ name: 'from', required: true })
  @ApiQuery({ name: 'to', required: true })
  async getToolMetrics(
    @Param('id') toolId: string,
    @Query('from') from: string,
    @Query('to') to: string
  ) {
    return this.toolsService.getToolMetrics(toolId, new Date(from), new Date(to));
  }

  @Get('tools/:id/executions')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'ai_admin', 'ai_operator', 'ai_viewer')
  @ApiOperation({ summary: 'Get tool executions' })
  @ApiParam({ name: 'id', description: 'Tool ID' })
  @ApiQuery({ name: 'from', required: false })
  @ApiQuery({ name: 'to', required: false })
  @ApiQuery({ name: 'success', required: false, type: Boolean })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  async getToolExecutions(
    @Param('id') toolId: string,
    @Query() query: { from?: string; to?: string; success?: boolean | string; limit?: number; offset?: number }
  ) {
    return this.toolsService.getToolExecutions(toolId, {
      from: query.from ? new Date(query.from) : undefined,
      to: query.to ? new Date(query.to) : undefined,
      success: query.success !== undefined ? query.success === true || query.success === 'true' : undefined,
      limit: query.limit,
      offset: query.offset,
    });
  }

  // ============ AGENT MEMORY ============

  @Post('agents/:id/memory')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'ai_admin', 'ai_operator', 'ai_user')
  @ApiOperation({ summary: 'Store memory' })
  @ApiParam({ name: 'id', description: 'Agent ID' })
  @HttpCode(HttpStatus.OK)
  async storeMemory(
    @CurrentUser() user: User,
    @Param('id') agentId: string,
    @Body() dto: {
      type: MemoryType;
      scope: MemoryScope;
      key: string;
      value: any;
      importance?: number;
      confidence?: number;
      metadata?: any;
      tags?: string[];
      ttl?: number;
    }
  ) {
    return this.aiAgentsService.storeMemory({
      ...dto,
      agentId,
    });
  }

  @Post('agents/:id/memory/retrieve')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'ai_admin', 'ai_operator', 'ai_user')
  @ApiOperation({ summary: 'Retrieve memory' })
  @ApiParam({ name: 'id', description: 'Agent ID' })
  @HttpCode(HttpStatus.OK)
  async retrieveMemory(
    @CurrentUser() user: User,
    @Param('id') agentId: string,
    @Body() dto: {
      query: string;
      type?: MemoryType;
      scope?: MemoryScope;
      limit?: number;
      threshold?: number;
    }
  ) {
    return this.aiAgentsService.retrieveMemory({
      ...dto,
      agentId,
    });
  }

  @Post('agents/:id/memory/consolidate')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'ai_admin')
  @ApiOperation({ summary: 'Consolidate memory' })
  @ApiParam({ name: 'id', description: 'Agent ID' })
  @HttpCode(HttpStatus.OK)
  async consolidateMemory(
    @Param('id') agentId: string,
    @Body() dto: {
      types?: MemoryType[];
      minImportance?: number;
      maxAge?: number;
      strategy?: 'importance' | 'recency' | 'frequency' | 'custom';
    }
  ) {
    return this.aiAgentsService.consolidateMemory({
      ...dto,
      agentId,
    });
  }

  @Get('agents/:id/memory/stats')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'ai_admin', 'ai_operator', 'ai_viewer')
  @ApiOperation({ summary: 'Get memory stats' })
  @ApiParam({ name: 'id', description: 'Agent ID' })
  async getMemoryStats(@Param('id') agentId: string) {
    return this.aiAgentsService.getMemoryStats(agentId);
  }

  // ============ AGENT COMMUNICATION ============

  @Post('messages')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'ai_admin', 'ai_operator', 'ai_user')
  @ApiOperation({ summary: 'Send message' })
  @HttpCode(HttpStatus.OK)
  async sendMessage(
    @CurrentUser() user: User,
    @Body() dto: {
      fromAgentId: string;
      toAgentId: string;
      type: MessageType;
      priority?: MessagePriority;
      payload: any;
      conversationId?: string;
      headers?: Record<string, string>;
      requiresAck?: boolean;
      ttl?: number;
    }
  ) {
    const sender = await this.aiAgentsService.getAgent(dto.fromAgentId);
    if (!sender || sender.organizationId !== this.getActor(user).organization_id) {
      throw new ForbiddenException('Sender agent is not available in this organization');
    }
    return this.aiAgentsService.sendMessage({
      ...dto,
      triggeredBy: this.getActor(user).id,
    });
  }

  @Post('messages/broadcast')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'ai_admin')
  @ApiOperation({ summary: 'Broadcast message' })
  @HttpCode(HttpStatus.OK)
  async broadcastMessage(
    @CurrentUser() user: User,
    @Body() dto: {
      fromAgentId: string;
      agentIds: string[];
      type: MessageType;
      payload: any;
      priority?: MessagePriority;
      conversationId?: string;
    }
  ) {
    const sender = await this.aiAgentsService.getAgent(dto.fromAgentId);
    if (!sender || sender.organizationId !== this.getActor(user).organization_id) {
      throw new ForbiddenException('Sender agent is not available in this organization');
    }
    return this.aiAgentsService.broadcastMessage({
      ...dto,
    });
  }

  @Post('conversations')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'ai_admin', 'ai_operator', 'ai_user')
  @ApiOperation({ summary: 'Create conversation' })
  async createConversation(
    @CurrentUser() user: User,
    @Body() dto: {
      participantIds: string[];
      subject?: string;
      initialMessage?: any;
      type?: 'direct' | 'group' | 'channel' | 'thread';
      metadata?: Record<string, any>;
    }
  ) {
    return this.communication.createConversation({
      ...dto,
      participantIds: [this.getActor(user).id, ...dto.participantIds],
    });
  }

  @Get('conversations')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'ai_admin', 'ai_operator', 'ai_user')
  @ApiOperation({ summary: 'List conversations' })
  async getConversations(@CurrentUser() user: User) {
    const actor = this.getActor(user);
    const [userConversations, ownedAgents] = await Promise.all([
      this.communication.getConversations(actor.id),
      this.aiAgentsService.listAgents(actor.organization_id, { createdBy: actor.id }),
    ]);
    const agentConversations = await Promise.all(
      ownedAgents.map(agent => this.communication.getConversations(agent.id)),
    );
    return Array.from(new Map([...userConversations, ...agentConversations.flat()].map(conversation => [conversation.id, conversation])).values());
  }

  // ============ AGENT WORKFLOWS ============

  @Post('workflows')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'ai_admin', 'ai_operator')
  @ApiOperation({ summary: 'Create workflow' })
  async createWorkflow(
    @CurrentUser() user: User,
    @Body() dto: {
      name: string;
      description?: string;
      trigger: WorkflowTrigger;
      triggerConfig?: any;
      dag: any;
      parameters?: any[];
      resources?: any;
      notifications?: any;
      retryPolicy?: any;
      timeoutConfig?: any;
      compensation?: any;
    }
  ) {
    return this.aiAgentsService.createWorkflow({
      ...dto,
      organizationId: this.getActor(user).organization_id,
      createdBy: this.getActor(user).id,
    });
  }

  @Post('workflows/:id/execute')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'ai_admin', 'ai_operator')
  @ApiOperation({ summary: 'Execute workflow' })
  @ApiParam({ name: 'id', description: 'Workflow ID' })
  @HttpCode(HttpStatus.OK)
  async executeWorkflow(
    @CurrentUser() user: User,
    @Param('id') workflowId: string,
    @Body() dto: {
      parameters?: Record<string, any>;
      trigger?: WorkflowTrigger;
    }
  ) {
    return this.aiAgentsService.runWorkflow({
      ...dto,
      workflowId,
      triggeredBy: this.getActor(user).id,
    });
  }

  // ============ MARKETPLACE ============

  @Post('marketplace/listings')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'ai_admin', 'marketplace_publisher')
  @ApiOperation({ summary: 'Publish agent to marketplace' })
  async publishToMarketplace(
    @CurrentUser() user: User,
    @Body() dto: {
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
    }
  ) {
    return this.marketplace.publish({
      ...dto,
      publisherId: this.getActor(user).id,
      organizationId: this.getActor(user).organization_id,
    });
  }

  @Get('marketplace/search')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'ai_admin', 'ai_operator', 'ai_viewer', 'marketplace_buyer')
  @ApiOperation({ summary: 'Search marketplace' })
  @ApiQuery({ name: 'query', required: false })
  @ApiQuery({ name: 'category', required: false })
  @ApiQuery({ name: 'pricingModel', required: false, enum: PricingModel })
  @ApiQuery({ name: 'minRating', required: false, type: Number })
  @ApiQuery({ name: 'tags', required: false, type: [String] })
  @ApiQuery({ name: 'verified', required: false, type: Boolean })
  @ApiQuery({ name: 'official', required: false, type: Boolean })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  @ApiQuery({ name: 'sortBy', required: false, enum: ['relevance', 'rating', 'downloads', 'updated', 'price'] })
  @ApiQuery({ name: 'sortOrder', required: false, enum: ['asc', 'desc'] })
  async searchMarketplace(
    @CurrentUser() user: User,
    @Query() query: {
      query?: string;
      category?: string;
      pricingModel?: PricingModel;
      minRating?: number;
      tags?: string[];
      verified?: boolean;
      official?: boolean;
      limit?: number;
      offset?: number;
      sortBy?: 'relevance' | 'rating' | 'downloads' | 'updated' | 'price';
      sortOrder?: 'asc' | 'desc';
    }
  ) {
    return this.marketplace.search(query);
  }

  @Post('marketplace/install')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'ai_admin', 'marketplace_buyer')
  @ApiOperation({ summary: 'Install agent from marketplace' })
  @HttpCode(HttpStatus.OK)
  async installFromMarketplace(
    @CurrentUser() user: User,
    @Body() dto: {
      listingId: string;
      autoDeploy?: boolean;
    }
  ) {
    return this.marketplace.install({
      ...dto,
      organizationId: this.getActor(user).organization_id,
      installedBy: this.getActor(user).id,
    });
  }

  // ============ MONITORING ============

  @Get('monitoring/health/:agentId')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'ai_admin', 'ai_operator', 'monitoring_viewer')
  @ApiOperation({ summary: 'Get agent health' })
  @ApiParam({ name: 'agentId', description: 'Agent ID' })
  async getAgentHealth(@Param('agentId') agentId: string) {
    return this.monitoring.getHealth(agentId);
  }

  @Get('monitoring/metrics/:agentId')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'ai_admin', 'ai_operator', 'monitoring_viewer')
  @ApiOperation({ summary: 'Get agent metrics' })
  @ApiParam({ name: 'agentId', description: 'Agent ID' })
  @ApiQuery({ name: 'from', required: true })
  @ApiQuery({ name: 'to', required: true })
  async getAgentMetrics(
    @Param('agentId') agentId: string,
    @Query('from') from: string,
    @Query('to') to: string
  ) {
    return this.monitoring.getAgentMetrics(agentId, new Date(from), new Date(to));
  }

  @Get('monitoring/system')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'ai_admin', 'monitoring_viewer')
  @ApiOperation({ summary: 'Get system health' })
  async getSystemHealth() {
    return this.monitoring.getSystemHealth();
  }

  @Get('monitoring/alerts')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'ai_admin', 'monitoring_viewer')
  @ApiOperation({ summary: 'Get active alerts' })
  @ApiQuery({ name: 'agentId', required: false })
  async getActiveAlerts(@Query('agentId') agentId?: string) {
    return this.monitoring.getActiveAlerts(agentId);
  }

  @Post('monitoring/alerts/:id/acknowledge')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'ai_admin', 'monitoring_operator')
  @ApiOperation({ summary: 'Acknowledge alert' })
  @ApiParam({ name: 'id', description: 'Alert ID' })
  @HttpCode(HttpStatus.OK)
  async acknowledgeAlert(
    @CurrentUser() user: User,
    @Param('id') alertId: string
  ) {
    return this.monitoring.acknowledgeAlert(alertId, this.getActor(user).id);
  }

  @Post('monitoring/alerts/rules')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'ai_admin', 'monitoring_admin')
  @ApiOperation({ summary: 'Create alert rule' })
  async createAlertRule(
    @CurrentUser() user: User,
    @Body() dto: {
      name: string;
      metric: string;
      condition: 'gt' | 'lt' | 'eq' | 'neq' | 'rate_of_change' | 'anomaly';
      threshold: number;
      duration: string;
      severity: 'info' | 'warning' | 'critical';
      channels: string[];
      agentIds?: string[];
      enabled?: boolean;
    }
  ) {
    return this.monitoring.createAlertRule(dto);
  }

  // ============ REGISTRY ============

  @Get('registry/agents')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'ai_admin', 'ai_operator', 'ai_viewer')
  @ApiOperation({ summary: 'List registered agents' })
  async listRegisteredAgents() {
    return this.registry.getAllAgents();
  }

  @Get('registry/agents/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'ai_admin', 'ai_operator', 'ai_viewer')
  @ApiOperation({ summary: 'Get registered agent details' })
  @ApiParam({ name: 'id', description: 'Agent ID' })
  async getRegisteredAgent(@Param('id') id: string) {
    return this.registry.getAgent(id);
  }

  @Get('registry/agents/:id/capabilities')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'ai_admin', 'ai_operator', 'ai_viewer')
  @ApiOperation({ summary: 'Get agent capabilities' })
  @ApiParam({ name: 'id', description: 'Agent ID' })
  async getAgentCapabilities(@Param('id') id: string) {
    return this.registry.getAgentCapabilities(id);
  }

  @Get('registry/agents/:id/health')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'ai_admin', 'ai_operator', 'ai_viewer')
  @ApiOperation({ summary: 'Get agent health' })
  @ApiParam({ name: 'id', description: 'Agent ID' })
  async getRegisteredAgentHealth(@Param('id') id: string) {
    return this.registry.getAgentHealth(id);
  }

  @Post('registry/agents/:id/heartbeat')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'ai_admin', 'ai_operator', 'ai_user')
  @ApiOperation({ summary: 'Agent heartbeat' })
  @ApiParam({ name: 'id', description: 'Agent ID' })
  @HttpCode(HttpStatus.OK)
  async agentHeartbeat(
    @Param('id') agentId: string,
    @Body() dto: { metrics?: any }
  ) {
    return this.registry.heartbeat(agentId, dto.metrics);
  }

  // ============ STATISTICS ============

  @Get('stats')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'ai_admin', 'ai_operator', 'analytics_viewer')
  @ApiOperation({ summary: 'Get AI agents statistics' })
  async getStats(@CurrentUser() user: User) {
    return this.aiAgentsService.getStats(this.getActor(user).organization_id);
  }
}
