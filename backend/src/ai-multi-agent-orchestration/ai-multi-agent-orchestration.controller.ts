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
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../iam/entities/user.entity';
import { AIAgentOrchestrationService } from './ai-multi-agent-orchestration.service';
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

@ApiTags('AI Multi-Agent Orchestration')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/ai-multi-agent-orchestration')
export class AIAgentOrchestrationController {
  constructor(private readonly service: AIAgentOrchestrationService) {}

  // ==================== AGENT ENDPOINTS ====================

  @Post('agents')
  @Roles('admin', 'manager', 'ai_operator')
  @ApiOperation({ summary: 'Create a new AI agent' })
  @ApiResponse({ status: 201, type: AIAgentEntity })
  async createAgent(
    @CurrentUser() user: User,
    @Body() data: {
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
    return this.service.createAgent(user.organizationId, user.id, data);
  }

  @Get('agents')
  @Roles('admin', 'manager', 'ai_operator', 'viewer')
  @ApiOperation({ summary: 'List AI agents' })
  @ApiQuery({ name: 'type', required: false, enum: AgentType })
  @ApiQuery({ name: 'status', required: false, enum: AgentStatus })
  @ApiQuery({ name: 'isActive', required: false, type: Boolean })
  @ApiQuery({ name: 'isSystem', required: false, type: Boolean })
  @ApiResponse({ status: 200, type: [AIAgentEntity] })
  async listAgents(
    @CurrentUser() user: User,
    @Query('type') type?: AgentType,
    @Query('status') status?: AgentStatus,
    @Query('isActive') isActive?: boolean,
    @Query('isSystem') isSystem?: boolean,
  ): Promise<AIAgentEntity[]> {
    return this.service.listAgents(user.organizationId, { type, status, isActive, isSystem });
  }

  @Get('agents/:agentId')
  @Roles('admin', 'manager', 'ai_operator', 'viewer')
  @ApiOperation({ summary: 'Get an AI agent by ID' })
  @ApiResponse({ status: 200, type: AIAgentEntity })
  async getAgent(
    @CurrentUser() user: User,
    @Param('agentId') agentId: string,
  ): Promise<AIAgentEntity> {
    return this.service.getAgent(user.organizationId, agentId);
  }

  @Put('agents/:agentId')
  @Roles('admin', 'manager', 'ai_operator')
  @ApiOperation({ summary: 'Update an AI agent' })
  @ApiResponse({ status: 200, type: AIAgentEntity })
  async updateAgent(
    @CurrentUser() user: User,
    @Param('agentId') agentId: string,
    @Body() data: Partial<AIAgentEntity>,
  ): Promise<AIAgentEntity> {
    return this.service.updateAgent(user.organizationId, agentId, user.id, data);
  }

  @Delete('agents/:agentId')
  @Roles('admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an AI agent' })
  @ApiResponse({ status: 204 })
  async deleteAgent(
    @CurrentUser() user: User,
    @Param('agentId') agentId: string,
  ): Promise<void> {
    return this.service.deleteAgent(user.organizationId, agentId, user.id);
  }

  @Get('agents/:agentId/analytics')
  @Roles('admin', 'manager', 'ai_operator', 'viewer')
  @ApiOperation({ summary: 'Get agent performance analytics' })
  async getAgentAnalytics(
    @CurrentUser() user: User,
    @Param('agentId') agentId: string,
  ) {
    return this.service.getAgentAnalytics(user.organizationId, agentId);
  }

  // ==================== WORKFLOW ENDPOINTS ====================

  @Post('workflows')
  @Roles('admin', 'manager', 'ai_operator')
  @ApiOperation({ summary: 'Create a new AI agent workflow' })
  @ApiResponse({ status: 201, type: AIAgentWorkflowEntity })
  async createWorkflow(
    @CurrentUser() user: User,
    @Body() data: {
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
    return this.service.createWorkflow(user.organizationId, user.id, data);
  }

  @Get('workflows')
  @Roles('admin', 'manager', 'ai_operator', 'viewer')
  @ApiOperation({ summary: 'List AI agent workflows' })
  @ApiQuery({ name: 'status', required: false, enum: WorkflowStatus })
  @ApiQuery({ name: 'isTemplate', required: false, type: Boolean })
  @ApiQuery({ name: 'tags', required: false, type: [String] })
  @ApiResponse({ status: 200, type: [AIAgentWorkflowEntity] })
  async listWorkflows(
    @CurrentUser() user: User,
    @Query('status') status?: WorkflowStatus,
    @Query('isTemplate') isTemplate?: boolean,
    @Query('tags') tags?: string[],
  ): Promise<AIAgentWorkflowEntity[]> {
    return this.service.listWorkflows(user.organizationId, { status, isTemplate, tags });
  }

  @Get('workflows/:workflowId')
  @Roles('admin', 'manager', 'ai_operator', 'viewer')
  @ApiOperation({ summary: 'Get an AI agent workflow by ID' })
  @ApiResponse({ status: 200, type: AIAgentWorkflowEntity })
  async getWorkflow(
    @CurrentUser() user: User,
    @Param('workflowId') workflowId: string,
  ): Promise<AIAgentWorkflowEntity> {
    return this.service.getWorkflow(user.organizationId, workflowId);
  }

  @Put('workflows/:workflowId')
  @Roles('admin', 'manager', 'ai_operator')
  @ApiOperation({ summary: 'Update an AI agent workflow (draft only)' })
  @ApiResponse({ status: 200, type: AIAgentWorkflowEntity })
  async updateWorkflow(
    @CurrentUser() user: User,
    @Param('workflowId') workflowId: string,
    @Body() data: Partial<AIAgentWorkflowEntity>,
  ): Promise<AIAgentWorkflowEntity> {
    return this.service.updateWorkflow(user.organizationId, workflowId, user.id, data);
  }

  @Delete('workflows/:workflowId')
  @Roles('admin', 'manager', 'ai_operator')
  @ApiOperation({ summary: 'Delete a draft workflow without execution history' })
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteWorkflow(
    @CurrentUser() user: User,
    @Param('workflowId') workflowId: string,
  ): Promise<void> {
    return this.service.deleteWorkflow(user.organizationId, workflowId, user.id);
  }

  @Post('workflows/:workflowId/publish')
  @Roles('admin', 'manager', 'ai_operator')
  @ApiOperation({ summary: 'Publish a workflow for execution' })
  @ApiResponse({ status: 200, type: AIAgentWorkflowEntity })
  async publishWorkflow(
    @CurrentUser() user: User,
    @Param('workflowId') workflowId: string,
  ): Promise<AIAgentWorkflowEntity> {
    return this.service.publishWorkflow(user.organizationId, workflowId, user.id);
  }

  @Get('workflows/:workflowId/analytics')
  @Roles('admin', 'manager', 'ai_operator', 'viewer')
  @ApiOperation({ summary: 'Get workflow execution analytics' })
  async getWorkflowAnalytics(
    @CurrentUser() user: User,
    @Param('workflowId') workflowId: string,
  ) {
    return this.service.getWorkflowAnalytics(user.organizationId, workflowId);
  }

  // ==================== EXECUTION ENDPOINTS ====================

  @Post('workflows/:workflowId/execute')
  @Roles('admin', 'manager', 'ai_operator')
  @ApiOperation({ summary: 'Execute a workflow' })
  @ApiResponse({ status: 201, type: AIWorkflowExecutionEntity })
  async executeWorkflow(
    @CurrentUser() user: User,
    @Param('workflowId') workflowId: string,
    @Body() data: {
      input: Record<string, any>;
      correlationId?: string;
      overrideAgents?: Record<string, string>;
      globalConfig?: Partial<AIAgentWorkflowEntity['globalConfig']>;
    },
  ): Promise<AIWorkflowExecutionEntity> {
    return this.service.executeWorkflow(
      user.organizationId,
      workflowId,
      user.id,
      data.input,
      {
        correlationId: data.correlationId,
        overrideAgents: data.overrideAgents,
        globalConfig: data.globalConfig,
      },
    );
  }

  @Get('executions')
  @Roles('admin', 'manager', 'ai_operator', 'viewer')
  @ApiOperation({ summary: 'List workflow executions' })
  @ApiQuery({ name: 'workflowId', required: false })
  @ApiQuery({ name: 'status', required: false, enum: WorkflowStatus })
  @ApiQuery({ name: 'correlationId', required: false })
  @ApiQuery({ name: 'dateFrom', required: false })
  @ApiQuery({ name: 'dateTo', required: false })
  @ApiResponse({ status: 200, type: [AIWorkflowExecutionEntity] })
  async listExecutions(
    @CurrentUser() user: User,
    @Query('workflowId') workflowId?: string,
    @Query('status') status?: WorkflowStatus,
    @Query('correlationId') correlationId?: string,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
  ): Promise<AIWorkflowExecutionEntity[]> {
    return this.service.listExecutions(user.organizationId, {
      workflowId,
      status,
      correlationId,
      dateFrom: dateFrom ? new Date(dateFrom) : undefined,
      dateTo: dateTo ? new Date(dateTo) : undefined,
    });
  }

  @Get('executions/:executionId')
  @Roles('admin', 'manager', 'ai_operator', 'viewer')
  @ApiOperation({ summary: 'Get execution details' })
  @ApiResponse({ status: 200, type: AIWorkflowExecutionEntity })
  async getExecution(
    @CurrentUser() user: User,
    @Param('executionId') executionId: string,
  ): Promise<AIWorkflowExecutionEntity> {
    return this.service.getExecution(user.organizationId, executionId);
  }

  @Get('executions/:executionId/tasks')
  @Roles('admin', 'manager', 'ai_operator', 'viewer')
  @ApiOperation({ summary: 'Get execution tasks' })
  @ApiResponse({ status: 200, type: [AIAgentTaskEntity] })
  async getExecutionTasks(
    @CurrentUser() user: User,
    @Param('executionId') executionId: string,
  ): Promise<AIAgentTaskEntity[]> {
    return this.service.getExecutionTasks(user.organizationId, executionId);
  }

  @Post('executions/:executionId/pause')
  @Roles('admin', 'manager', 'ai_operator')
  @ApiOperation({ summary: 'Pause a running execution' })
  @ApiResponse({ status: 200, type: AIWorkflowExecutionEntity })
  async pauseExecution(
    @CurrentUser() user: User,
    @Param('executionId') executionId: string,
  ): Promise<AIWorkflowExecutionEntity> {
    return this.service.pauseExecution(user.organizationId, executionId, user.id);
  }

  @Post('executions/:executionId/resume')
  @Roles('admin', 'manager', 'ai_operator')
  @ApiOperation({ summary: 'Resume a paused execution' })
  @ApiResponse({ status: 200, type: AIWorkflowExecutionEntity })
  async resumeExecution(
    @CurrentUser() user: User,
    @Param('executionId') executionId: string,
  ): Promise<AIWorkflowExecutionEntity> {
    return this.service.resumeExecution(user.organizationId, executionId, user.id);
  }

  @Post('executions/:executionId/cancel')
  @Roles('admin', 'manager', 'ai_operator')
  @ApiOperation({ summary: 'Cancel an execution' })
  @ApiResponse({ status: 200, type: AIWorkflowExecutionEntity })
  async cancelExecution(
    @CurrentUser() user: User,
    @Param('executionId') executionId: string,
  ): Promise<AIWorkflowExecutionEntity> {
    return this.service.cancelExecution(user.organizationId, executionId, user.id);
  }

  // ==================== COMMUNICATION ENDPOINTS ====================

  @Post('communications')
  @Roles('admin', 'manager', 'ai_operator')
  @ApiOperation({ summary: 'Send a message between agents' })
  @ApiResponse({ status: 201, type: AIAgentCommunicationEntity })
  async sendMessage(
    @CurrentUser() user: User,
    @Body() data: {
      fromAgentId?: string;
      toAgentId?: string;
      type: CommunicationType;
      payload: Record<string, any>;
      executionId?: string;
      subject?: string;
    },
  ): Promise<AIAgentCommunicationEntity> {
    return this.service.sendMessage(
      user.organizationId,
      data.fromAgentId || null,
      data.toAgentId || null,
      data.type,
      data.payload,
      data.executionId,
      data.subject,
    );
  }

  @Get('communications')
  @Roles('admin', 'manager', 'ai_operator', 'viewer')
  @ApiOperation({ summary: 'Get agent communications' })
  @ApiQuery({ name: 'executionId', required: false })
  @ApiQuery({ name: 'agentId', required: false })
  @ApiQuery({ name: 'type', required: false, enum: CommunicationType })
  @ApiQuery({ name: 'unreadOnly', required: false, type: Boolean })
  @ApiResponse({ status: 200, type: [AIAgentCommunicationEntity] })
  async getMessages(
    @CurrentUser() user: User,
    @Query('executionId') executionId?: string,
    @Query('agentId') agentId?: string,
    @Query('type') type?: CommunicationType,
    @Query('unreadOnly') unreadOnly?: boolean,
  ): Promise<AIAgentCommunicationEntity[]> {
    return this.service.getMessages(user.organizationId, { executionId, agentId, type, unreadOnly });
  }

  @Post('communications/:messageId/read')
  @Roles('admin', 'manager', 'ai_operator', 'viewer')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Mark a message as read' })
  async markMessageRead(
    @CurrentUser() user: User,
    @Param('messageId') messageId: string,
  ): Promise<void> {
    return this.service.markMessageRead(user.organizationId, messageId);
  }

  // ==================== MEMORY ENDPOINTS ====================

  @Post('agents/:agentId/memory')
  @Roles('admin', 'manager', 'ai_operator')
  @ApiOperation({ summary: 'Store a memory for an agent' })
  @ApiResponse({ status: 201, type: AIAgentMemoryEntity })
  async storeMemory(
    @CurrentUser() user: User,
    @Param('agentId') agentId: string,
    @Body() data: {
      type: string;
      key: string;
      value: Record<string, any>;
      embedding?: number[];
      importance?: number;
      executionId?: string;
      expiresAt?: Date;
    },
  ): Promise<AIAgentMemoryEntity> {
    return this.service.storeMemory(user.organizationId, agentId, data);
  }

  @Get('agents/:agentId/memory')
  @Roles('admin', 'manager', 'ai_operator', 'viewer')
  @ApiOperation({ summary: 'Retrieve agent memories' })
  @ApiQuery({ name: 'type', required: false })
  @ApiQuery({ name: 'key', required: false })
  @ApiQuery({ name: 'searchText', required: false })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'minImportance', required: false, type: Number })
  @ApiResponse({ status: 200, type: [AIAgentMemoryEntity] })
  async retrieveMemory(
    @CurrentUser() user: User,
    @Param('agentId') agentId: string,
    @Query('type') type?: string,
    @Query('key') key?: string,
    @Query('searchText') searchText?: string,
    @Query('limit') limit?: number,
    @Query('minImportance') minImportance?: number,
  ): Promise<AIAgentMemoryEntity[]> {
    return this.service.retrieveMemory(user.organizationId, agentId, { type, key, searchText, limit, minImportance });
  }

  // ==================== BENCHMARK ENDPOINTS ====================

  @Post('benchmarks')
  @Roles('admin', 'manager', 'ai_operator')
  @ApiOperation({ summary: 'Create a benchmark for agent evaluation' })
  @ApiResponse({ status: 201, type: AIAgentBenchmarkEntity })
  async createBenchmark(
    @CurrentUser() user: User,
    @Body() data: {
      agentType: AgentType;
      benchmarkName: string;
      benchmarkVersion?: string;
      testCases: AIAgentBenchmarkEntity['testCases'];
    },
  ): Promise<AIAgentBenchmarkEntity> {
    return this.service.createBenchmark(user.organizationId, user.id, data);
  }

  @Post('benchmarks/:benchmarkId/run')
  @Roles('admin', 'manager', 'ai_operator')
  @ApiOperation({ summary: 'Run a benchmark against an agent' })
  @ApiResponse({ status: 200, type: AIAgentBenchmarkEntity })
  async runBenchmark(
    @CurrentUser() user: User,
    @Param('benchmarkId') benchmarkId: string,
    @Body() data: { agentId: string },
  ): Promise<AIAgentBenchmarkEntity> {
    return this.service.runBenchmark(user.organizationId, benchmarkId, user.id, data.agentId);
  }
}
