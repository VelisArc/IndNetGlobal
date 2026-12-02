import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  UseGuards,
  Req,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';

import { LLMOrchestrationService } from './llm-orchestration.service';
import {
  LLMProvider,
  LLMModelType,
  ModelPurpose,
  PromptTemplateType,
  ChainStepType,
  ExecutionStatus,
  LLMModelEntity,
  PromptTemplateEntity,
  LLMChainEntity,
  LLMExecutionEntity,
  RAGKnowledgeBaseEntity,
  RAGDocumentEntity,
} from './entities/llm-orchestration.entity';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../iam/entities/user.entity';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

interface AuthenticatedRequest extends Request {
  user: User;
}

@ApiTags('LLM Orchestration')
@ApiBearerAuth()
@Controller('api/v1/private/llm-orchestration')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class LLMOrchestrationController {
  constructor(private readonly service: LLMOrchestrationService) {}

  // ==================== MODEL MANAGEMENT ====================

  @Post('models')
  @Roles('admin', 'llm_admin')
  @ApiOperation({ summary: 'Register a new LLM model' })
  @ApiResponse({ status: 201, type: LLMModelEntity })
  async registerModel(
    @CurrentUser() user: User,
    @Body() data: {
      provider: LLMProvider;
      modelId: string;
      displayName: string;
      modelType: LLMModelType;
      purposes?: ModelPurpose[];
      maxTokens?: number;
      maxOutputTokens?: number;
      temperature?: number;
      topP?: number;
      frequencyPenalty?: number;
      presencePenalty?: number;
      supportsFunctions?: boolean;
      supportsVision?: boolean;
      supportsStreaming?: boolean;
      contextWindow?: number;
      costPer1kInputTokens?: number;
      costPer1kOutputTokens?: number;
      rateLimitRpm?: number;
      rateLimitTpm?: number;
      apiEndpoint?: string;
      apiKey?: string;
      deploymentName?: string;
      apiVersion?: string;
      customHeaders?: Record<string, string>;
      capabilities?: Record<string, any>;
      isDefault?: boolean;
      priority?: number;
    },
  ): Promise<LLMModelEntity> {
    return this.service.registerModel(user.organization_id, user.id, data);
  }

  @Get('models')
  @Roles('admin', 'llm_admin', 'llm_user', 'viewer')
  @ApiOperation({ summary: 'List all LLM models' })
  @ApiResponse({ status: 200, type: [LLMModelEntity] })
  @ApiQuery({ name: 'provider', required: false, enum: LLMProvider })
  @ApiQuery({ name: 'modelType', required: false, enum: LLMModelType })
  @ApiQuery({ name: 'purpose', required: false, enum: ModelPurpose })
  @ApiQuery({ name: 'isActive', required: false, type: Boolean })
  @ApiQuery({ name: 'isDefault', required: false, type: Boolean })
  async getModels(
    @CurrentUser() user: User,
    @Query('provider') provider?: LLMProvider,
    @Query('modelType') modelType?: LLMModelType,
    @Query('purpose') purpose?: ModelPurpose,
    @Query('isActive') isActive?: boolean,
    @Query('isDefault') isDefault?: boolean,
  ): Promise<LLMModelEntity[]> {
    return this.service.getModels(user.organization_id, { provider, modelType, purpose, isActive, isDefault });
  }

  @Get('models/default/:purpose')
  @Roles('admin', 'llm_admin', 'llm_user')
  @ApiOperation({ summary: 'Get default model for a purpose' })
  @ApiResponse({ status: 200, type: LLMModelEntity })
  async getDefaultModel(
    @CurrentUser() user: User,
    @Param('purpose') purpose: ModelPurpose,
  ): Promise<LLMModelEntity | null> {
    return this.service.getDefaultModel(user.organization_id, purpose);
  }

  @Get('models/best-for-task')
  @Roles('admin', 'llm_admin', 'llm_user')
  @ApiOperation({ summary: 'Get best model for a specific task' })
  @ApiResponse({ status: 200, type: LLMModelEntity })
  @ApiQuery({ name: 'purpose', enum: ModelPurpose })
  @ApiQuery({ name: 'minContextWindow', required: false, type: Number })
  @ApiQuery({ name: 'requireFunctions', required: false, type: Boolean })
  @ApiQuery({ name: 'requireVision', required: false, type: Boolean })
  @ApiQuery({ name: 'maxCostPer1kTokens', required: false, type: Number })
  async getBestModelForTask(
    @CurrentUser() user: User,
    @Query('purpose') purpose: ModelPurpose,
    @Query('minContextWindow') minContextWindow?: number,
    @Query('requireFunctions') requireFunctions?: boolean,
    @Query('requireVision') requireVision?: boolean,
    @Query('maxCostPer1kTokens') maxCostPer1kTokens?: number,
  ): Promise<LLMModelEntity | null> {
    return this.service.getBestModelForTask(user.organization_id, purpose, {
      minContextWindow,
      requireFunctions,
      requireVision,
      maxCostPer1kTokens,
    });
  }

  @Patch('models/:id')
  @Roles('admin', 'llm_admin')
  @ApiOperation({ summary: 'Update an LLM model' })
  @ApiResponse({ status: 200, type: LLMModelEntity })
  async updateModel(
    @CurrentUser() user: User,
    @Param('id') modelId: string,
    @Body() data: Partial<LLMModelEntity>,
  ): Promise<LLMModelEntity> {
    return this.service.updateModel(user.organization_id, modelId, user.id, data);
  }

  @Delete('models/:id')
  @Roles('admin', 'llm_admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an LLM model' })
  @ApiResponse({ status: 204 })
  async deleteModel(
    @CurrentUser() user: User,
    @Param('id') modelId: string,
  ): Promise<void> {
    return this.service.deleteModel(user.organization_id, modelId, user.id);
  }

  // ==================== PROMPT TEMPLATES ====================

  @Post('prompt-templates')
  @Roles('admin', 'llm_admin', 'llm_user')
  @ApiOperation({ summary: 'Create a prompt template' })
  @ApiResponse({ status: 201, type: PromptTemplateEntity })
  async createPromptTemplate(
    @CurrentUser() user: User,
    @Body() data: {
      name: string;
      description?: string;
      type: PromptTemplateType;
      template: string;
      variables?: Record<string, any>;
      systemPrompt?: string;
      fewShotExamples?: Array<{ input: Record<string, any>; output: string }>;
      modelPreferences?: PromptTemplateEntity['modelPreferences'];
      outputSchema?: Record<string, any>;
      tags?: string[];
      isSystem?: boolean;
    },
  ): Promise<PromptTemplateEntity> {
    return this.service.createPromptTemplate(user.organization_id, user.id, data);
  }

  @Get('prompt-templates/:name')
  @Roles('admin', 'llm_admin', 'llm_user', 'viewer')
  @ApiOperation({ summary: 'Get a prompt template by name' })
  @ApiResponse({ status: 200, type: PromptTemplateEntity })
  @ApiQuery({ name: 'version', required: false, type: Number })
  async getPromptTemplate(
    @CurrentUser() user: User,
    @Param('name') name: string,
    @Query('version') version?: number,
  ): Promise<PromptTemplateEntity | null> {
    return this.service.getPromptTemplate(user.organization_id, name, version);
  }

  @Post('prompt-templates/:name/render')
  @Roles('admin', 'llm_admin', 'llm_user')
  @ApiOperation({ summary: 'Render a prompt template with variables' })
  @ApiResponse({ status: 200 })
  async renderPrompt(
    @CurrentUser() user: User,
    @Param('name') name: string,
    @Body() data: { variables: Record<string, any>; version?: number },
  ): Promise<{ systemPrompt: string; userPrompt: string; messages: any[] }> {
    return this.service.renderPrompt(user.organization_id, name, data.variables, data.version);
  }

  // ==================== CHAINS ====================

  @Post('chains')
  @Roles('admin', 'llm_admin')
  @ApiOperation({ summary: 'Create an LLM chain' })
  @ApiResponse({ status: 201, type: LLMChainEntity })
  async createChain(
    @CurrentUser() user: User,
    @Body() data: {
      name: string;
      description?: string;
      steps: Array<{
        id: string;
        name: string;
        type: ChainStepType;
        description?: string;
        config: Record<string, any>;
        dependsOn: string[];
        retryPolicy?: { maxRetries: number; backoffMs: number; retryOn?: string[] };
        fallbackStepId?: string;
      }>;
      inputSchema?: Record<string, any>;
      outputSchema?: Record<string, any>;
      globalConfig?: LLMChainEntity['globalConfig'];
      tags?: string[];
    },
  ): Promise<LLMChainEntity> {
    return this.service.createChain(user.organization_id, user.id, data);
  }

  @Get('chains')
  @Roles('admin', 'llm_admin', 'llm_user', 'viewer')
  @ApiOperation({ summary: 'List all LLM chains' })
  @ApiResponse({ status: 200, type: [LLMChainEntity] })
  async getChains(@CurrentUser() user: User): Promise<LLMChainEntity[]> {
    // Implementation would query chains
    return [];
  }

  @Post('chains/:id/execute')
  @Roles('admin', 'llm_admin', 'llm_user')
  @ApiOperation({ summary: 'Execute an LLM chain' })
  @ApiResponse({ status: 201, type: LLMExecutionEntity })
  async executeChain(
    @CurrentUser() user: User,
    @Param('id') chainId: string,
    @Body() data: {
      input: Record<string, any>;
      correlationId?: string;
      traceId?: string;
      enableTracing?: boolean;
      overrideModel?: string;
    },
  ): Promise<LLMExecutionEntity> {
    return this.service.executeChain(user.organization_id, user.id, chainId, data.input, data);
  }

  @Get('executions')
  @Roles('admin', 'llm_admin', 'llm_user', 'viewer')
  @ApiOperation({ summary: 'Get execution history' })
  @ApiResponse({ status: 200 })
  @ApiQuery({ name: 'chainId', required: false })
  @ApiQuery({ name: 'userId', required: false })
  @ApiQuery({ name: 'status', required: false, enum: ExecutionStatus })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  async getExecutionHistory(
    @CurrentUser() user: User,
    @Query('chainId') chainId?: string,
    @Query('userId') userId?: string,
    @Query('status') status?: ExecutionStatus,
    @Query('startDate') startDate?: Date,
    @Query('endDate') endDate?: Date,
    @Query('limit') limit?: number,
    @Query('offset') offset?: number,
  ): Promise<{ executions: LLMExecutionEntity[]; total: number }> {
    return this.service.getExecutionHistory(user.organization_id, {
      chainId,
      userId,
      status,
      startDate,
      endDate,
      limit,
      offset,
    });
  }

  @Get('executions/:id')
  @Roles('admin', 'llm_admin', 'llm_user', 'viewer')
  @ApiOperation({ summary: 'Get execution details' })
  @ApiResponse({ status: 200, type: LLMExecutionEntity })
  async getExecution(
    @CurrentUser() user: User,
    @Param('id') executionId: string,
  ): Promise<LLMExecutionEntity | null> {
    // Implementation
    return null;
  }

  @Post('executions/:id/abort')
  @Roles('admin', 'llm_admin', 'llm_user')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Abort a running execution' })
  @ApiResponse({ status: 204 })
  async abortExecution(
    @CurrentUser() user: User,
    @Param('id') executionId: string,
  ): Promise<void> {
    return this.service.abortExecution(executionId);
  }

  // ==================== RAG KNOWLEDGE BASE ====================

  @Post('knowledge-bases')
  @Roles('admin', 'llm_admin')
  @ApiOperation({ summary: 'Create a RAG knowledge base' })
  @ApiResponse({ status: 201, type: RAGKnowledgeBaseEntity })
  async createKnowledgeBase(
    @CurrentUser() user: User,
    @Body() data: {
      name: string;
      description?: string;
      embeddingModelId: string;
      vectorDimension?: number;
      chunkSize?: number;
      chunkOverlap?: number;
      similarityThreshold?: number;
      maxResults?: number;
      rerankModelId?: string;
      metadataSchema?: Record<string, any>;
    },
  ): Promise<RAGKnowledgeBaseEntity> {
    return this.service.createKnowledgeBase(user.organization_id, user.id, data);
  }

  @Get('knowledge-bases')
  @Roles('admin', 'llm_admin', 'llm_user', 'viewer')
  @ApiOperation({ summary: 'List knowledge bases' })
  @ApiResponse({ status: 200, type: [RAGKnowledgeBaseEntity] })
  async getKnowledgeBases(@CurrentUser() user: User): Promise<RAGKnowledgeBaseEntity[]> {
    // Implementation
    return [];
  }

  @Post('knowledge-bases/:id/documents')
  @Roles('admin', 'llm_admin', 'llm_user')
  @ApiOperation({ summary: 'Add document to knowledge base' })
  @ApiResponse({ status: 201, type: RAGDocumentEntity })
  async addDocument(
    @CurrentUser() user: User,
    @Param('id') kbId: string,
    @Body() data: {
      title: string;
      content: string;
      sourceType: string;
      sourceId?: string;
      sourceUrl?: string;
      metadata?: Record<string, any>;
    },
  ): Promise<RAGDocumentEntity> {
    return this.service.addDocumentToKnowledgeBase(user.organization_id, kbId, data);
  }

  @Post('knowledge-bases/:id/query')
  @Roles('admin', 'llm_admin', 'llm_user')
  @ApiOperation({ summary: 'Query knowledge base' })
  @ApiResponse({ status: 200 })
  async queryKnowledgeBase(
    @CurrentUser() user: User,
    @Param('id') kbId: string,
    @Body() data: {
      query: string;
      maxResults?: number;
      similarityThreshold?: number;
      filter?: Record<string, any>;
      rerank?: boolean;
    },
  ): Promise<Array<{ content: string; score: number; metadata: Record<string, any> }>> {
    return this.service.queryKnowledgeBase(user.organization_id, kbId, data.query, data);
  }

  // ==================== ANALYTICS ====================

  @Get('analytics/usage')
  @Roles('admin', 'llm_admin', 'llm_user', 'viewer')
  @ApiOperation({ summary: 'Get usage analytics' })
  @ApiResponse({ status: 200 })
  @ApiQuery({ name: 'modelId', required: false })
  @ApiQuery({ name: 'purpose', required: false, enum: ModelPurpose })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  async getUsageAnalytics(
    @CurrentUser() user: User,
    @Query('modelId') modelId?: string,
    @Query('purpose') purpose?: ModelPurpose,
    @Query('startDate') startDate?: Date,
    @Query('endDate') endDate?: Date,
  ): Promise<any[]> {
    return this.service.getUsageAnalytics(user.organization_id, { modelId, purpose, startDate, endDate });
  }

  @Get('analytics/cost-summary')
  @Roles('admin', 'llm_admin', 'llm_user', 'viewer')
  @ApiOperation({ summary: 'Get cost summary' })
  @ApiResponse({ status: 200 })
  @ApiQuery({ name: 'startDate', required: true })
  @ApiQuery({ name: 'endDate', required: true })
  async getCostSummary(
    @CurrentUser() user: User,
    @Query('startDate') startDate: Date,
    @Query('endDate') endDate: Date,
  ): Promise<{
    totalCost: number;
    totalTokens: number;
    byModel: any[];
    byPurpose: any[];
    dailyCosts: any[];
  }> {
    return this.service.getCostSummary(user.organization_id, startDate, endDate);
  }

  // ==================== BENCHMARKING ====================

  @Post('benchmarks')
  @Roles('admin', 'llm_admin')
  @ApiOperation({ summary: 'Run a model benchmark' })
  @ApiResponse({ status: 201 })
  async runBenchmark(
    @CurrentUser() user: User,
    @Body() data: {
      modelId: string;
      benchmarkName: string;
      benchmarkVersion?: string;
      category: string;
      testCases: Array<{ input: any; expectedOutput: any }>;
    },
  ): Promise<any> {
    return this.service.runBenchmark(user.organization_id, user.id, data);
  }
}
